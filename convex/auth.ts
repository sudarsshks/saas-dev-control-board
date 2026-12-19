import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';

function generateRandomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function pbkdf2Hex(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const hashHex = await pbkdf2Hex(password, salt);
  return `pbkdf2:${salt}:${hashHex}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts[0] === 'pbkdf2' && parts.length === 3) {
    const [, salt, expected] = parts;
    if (!salt || !expected) return false;
    const computed = await pbkdf2Hex(password, salt);
    return constantTimeEqual(computed, expected);
  }
  // Backward-compatible verification for legacy SHA-256 hashes
  const [salt, expected] = parts;
  if (!salt || !expected) return false;
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
  return constantTimeEqual(hashHex, expected);
}

export async function requireSessionProfile(
  ctx: QueryCtx | MutationCtx,
  sessionToken: string
): Promise<Doc<'profiles'>> {
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_token', (q) => q.eq('token', sessionToken))
    .unique();

  if (!session) {
    throw new Error('Invalid or expired session. Please sign in again.');
  }

  const profile = await ctx.db.get(session.userId);
  if (!profile) {
    throw new Error('Profile not found.');
  }
  if (!profile.isActive) {
    throw new Error('Your account has been deactivated by an administrator.');
  }
  return profile;
}

async function sanitizeProfile(ctx: QueryCtx | MutationCtx, p: Doc<'profiles'>) {
  return {
    id: p._id,
    username: p.username,
    email: p.email ?? null,
    avatar_url: p.avatarStorageId ? await ctx.storage.getUrl(p.avatarStorageId) : null,
    role: p.role,
    is_verified: p.isVerified,
    is_active: p.isActive,
    created_at: new Date(p.createdAt).toISOString(),
    updated_at: new Date(p.updatedAt).toISOString(),
  };
}

export const getWorkspaceAccessInfo = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db.query('workspaceSettings').first();
    return {
      requirePasscode: Boolean(settings?.requirePasscode && settings?.passcodeHash),
    };
  },
});

export const updateWorkspacePasscode = mutation({
  args: {
    sessionToken: v.string(),
    requirePasscode: v.boolean(),
    passcode: v.optional(v.string()),
  },
  handler: async (ctx, { sessionToken, requirePasscode, passcode }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can configure the team access code.');
    }

    const existing = await ctx.db.query('workspaceSettings').first();
    let nextHash = existing?.passcodeHash;

    if (requirePasscode) {
      const trimmed = passcode?.trim() ?? '';
      if (!trimmed && !nextHash) {
        throw new Error('Please enter a team access code.');
      }
      if (trimmed) {
        const salt = generateRandomToken().slice(0, 16);
        nextHash = await hashPassword(trimmed, salt);
      }
    }

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        requirePasscode,
        passcodeHash: nextHash,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('workspaceSettings', {
        requirePasscode,
        passcodeHash: nextHash,
        updatedAt: now,
      });
    }
  },
});

export const getSessionProfile = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, { sessionToken }) => {
    if (!sessionToken) return null;
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', sessionToken))
      .unique();
    if (!session) return null;
    const profile = await ctx.db.get(session.userId);
    if (!profile) return null;
    return await sanitizeProfile(ctx, profile);
  },
});

export const continueAsGuest = mutation({
  args: {
    username: v.string(),
    passcode: v.optional(v.string()),
    existingSessionToken: v.optional(v.string()),
  },
  handler: async (ctx, { username, passcode, existingSessionToken }) => {
    const trimmed = username.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      throw new Error('Display name must be between 2 and 60 characters.');
    }

    const isSudar = trimmed.toLowerCase() === 'sudar';
    const allProfiles = await ctx.db.query('profiles').collect();
    const hasSudarOwner = allProfiles.some(
      (p) => p.role === 'owner' && p.username.trim().toLowerCase() === 'sudar'
    );

    if (existingSessionToken) {
      const existingSession = await ctx.db
        .query('sessions')
        .withIndex('by_token', (q) => q.eq('token', existingSessionToken))
        .unique();
      if (existingSession) {
        const currentProfile = await ctx.db.get(existingSession.userId);
        if (currentProfile) {
          const nextRole =
            isSudar && !hasSudarOwner ? 'owner' : currentProfile.role;
          await ctx.db.patch(existingSession.userId, {
            username: trimmed,
            role: nextRole,
            updatedAt: Date.now(),
          });
          const updated = await ctx.db.get(existingSession.userId);
          if (updated) {
            return {
              sessionToken: existingSessionToken,
              profile: await sanitizeProfile(ctx, updated),
            };
          }
        }
      }
    }

    const settings = await ctx.db.query('workspaceSettings').first();
    if (settings?.requirePasscode && settings.passcodeHash && !(isSudar && !hasSudarOwner)) {
      const provided = passcode?.trim() ?? '';
      const validPasscode = await verifyPassword(provided, settings.passcodeHash);
      if (!validPasscode) {
        throw new Error('Invalid team access code. Ask your board admin for the passcode.');
      }
    }

    const now = Date.now();

    const userId = await ctx.db.insert('profiles', {
      username: trimmed,
      role: isSudar && !hasSudarOwner ? 'owner' : 'collaborator',
      isVerified: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const token = generateRandomToken();
    await ctx.db.insert('sessions', {
      userId,
      token,
      createdAt: now,
    });

    const created = await ctx.db.get(userId);
    return { sessionToken: token, profile: await sanitizeProfile(ctx, created!) };
  },
});

export const signUpWithEmail = mutation({
  args: {
    email: v.string(),
    password: v.string(),
    username: v.string(),
  },
  handler: async (ctx, { email, password, username }) => {
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = username.trim();

    if (!normalizedEmail.includes('@')) throw new Error('Enter a valid email address.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      throw new Error('Display name must be between 2 and 60 characters.');
    }

    const existing = await ctx.db
      .query('profiles')
      .withIndex('by_email', (q) => q.eq('email', normalizedEmail))
      .unique();
    if (existing) {
      throw new Error('An account with this email already exists. Please sign in.');
    }

    const allProfiles = await ctx.db.query('profiles').collect();
    const hasSudarOwner = allProfiles.some(
      (p) => p.role === 'owner' && p.username.trim().toLowerCase() === 'sudar'
    );
    let assignedRole: 'owner' | 'developer' | 'collaborator' =
      trimmedName.toLowerCase() === 'sudar' && !hasSudarOwner ? 'owner' : 'collaborator';

    const invite = await ctx.db
      .query('teamInvitations')
      .withIndex('by_email', (q) => q.eq('email', normalizedEmail))
      .first();

    const now = Date.now();
    if (invite && !invite.acceptedAt) {
      assignedRole = invite.role;
      await ctx.db.patch(invite._id, { acceptedAt: now });
    }

    const salt = generateRandomToken().slice(0, 16);
    const passwordHash = await hashPassword(password, salt);

    const userId = await ctx.db.insert('profiles', {
      username: trimmedName,
      email: normalizedEmail,
      passwordHash,
      role: assignedRole,
      isVerified: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const token = generateRandomToken();
    await ctx.db.insert('sessions', { userId, token, createdAt: now });
    const created = await ctx.db.get(userId);
    return { sessionToken: token, profile: await sanitizeProfile(ctx, created!) };
  },
});

export const signInWithEmail = mutation({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, { email, password }) => {
    const normalizedEmail = email.trim().toLowerCase();
    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_email', (q) => q.eq('email', normalizedEmail))
      .unique();

    if (!profile || !profile.passwordHash) {
      throw new Error('Invalid email or password.');
    }

    const valid = await verifyPassword(password, profile.passwordHash);
    if (!valid) {
      throw new Error('Invalid email or password.');
    }
    if (!profile.isActive) {
      throw new Error('Your account has been deactivated by an administrator.');
    }

    const token = generateRandomToken();
    await ctx.db.insert('sessions', {
      userId: profile._id,
      token,
      createdAt: Date.now(),
    });

    return { sessionToken: token, profile: await sanitizeProfile(ctx, profile) };
  },
});

export const upgradeToVerifiedAccount = mutation({
  args: {
    sessionToken: v.string(),
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, { sessionToken, email, password }) => {
    const profile = await requireSessionProfile(ctx, sessionToken);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.includes('@')) throw new Error('Enter a valid email address.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');

    const existing = await ctx.db
      .query('profiles')
      .withIndex('by_email', (q) => q.eq('email', normalizedEmail))
      .unique();
    if (existing && existing._id !== profile._id) {
      throw new Error('This email is already associated with another account.');
    }

    const salt = generateRandomToken().slice(0, 16);
    const passwordHash = await hashPassword(password, salt);

    let nextRole = profile.role;
    const invite = await ctx.db
      .query('teamInvitations')
      .withIndex('by_email', (q) => q.eq('email', normalizedEmail))
      .first();
    if (invite && !invite.acceptedAt) {
      nextRole = invite.role;
      await ctx.db.patch(invite._id, { acceptedAt: Date.now() });
    }

    await ctx.db.patch(profile._id, {
      email: normalizedEmail,
      passwordHash,
      isVerified: true,
      role: nextRole,
      updatedAt: Date.now(),
    });

    const updated = await ctx.db.get(profile._id);
    return await sanitizeProfile(ctx, updated!);
  },
});

export const updateDisplayName = mutation({
  args: {
    sessionToken: v.string(),
    username: v.string(),
  },
  handler: async (ctx, { sessionToken, username }) => {
    const profile = await requireSessionProfile(ctx, sessionToken);
    const trimmed = username.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      throw new Error('Display name must be between 2 and 60 characters.');
    }

    await ctx.db.patch(profile._id, {
      username: trimmed,
      updatedAt: Date.now(),
    });

    const updated = await ctx.db.get(profile._id);
    return await sanitizeProfile(ctx, updated!);
  },
});

export const updateProfileAvatar = mutation({
  args: {
    sessionToken: v.string(),
    storageId: v.id('_storage'),
  },
  handler: async (ctx, { sessionToken, storageId }) => {
    const profile = await requireSessionProfile(ctx, sessionToken);
    const meta = await ctx.db.system.get(storageId);
    if (!meta) {
      throw new Error('Uploaded file not found.');
    }
    const contentType = meta.contentType ?? '';
    if (!contentType.startsWith('image/') || meta.size > 5 * 1024 * 1024) {
      await ctx.storage.delete(storageId);
      throw new Error('Profile photo must be an image under 5 MB.');
    }
    if (profile.avatarStorageId) {
      try {
        await ctx.storage.delete(profile.avatarStorageId);
      } catch {
        // Ignore if old file was already deleted
      }
    }
    await ctx.db.patch(profile._id, {
      avatarStorageId: storageId,
      updatedAt: Date.now(),
    });
    const updated = await ctx.db.get(profile._id);
    return await sanitizeProfile(ctx, updated!);
  },
});

export const removeProfileAvatar = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    const profile = await requireSessionProfile(ctx, sessionToken);
    if (profile.avatarStorageId) {
      try {
        await ctx.storage.delete(profile.avatarStorageId);
      } catch {
        // Ignore if old file was already deleted
      }
    }
    await ctx.db.patch(profile._id, {
      avatarStorageId: undefined,
      updatedAt: Date.now(),
    });
    const updated = await ctx.db.get(profile._id);
    return await sanitizeProfile(ctx, updated!);
  },
});

export const signOut = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', sessionToken))
      .unique();
    if (session) {
      await ctx.db.delete(session._id);
    }
  },
});
