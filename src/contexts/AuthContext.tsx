import React, { createContext, useCallback, useContext, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { anyApi } from 'convex/server';
import { isConvexConfigured } from '@/lib/convex';
import type { Profile } from '@/types/database';

const SESSION_STORAGE_KEY = 'sdcb_convex_session_token';

interface AuthContextValue {
  sessionToken: string | null;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  isConfigured: boolean;
  requirePasscode: boolean;
  continueAsGuest: (username: string, passcode?: string) => Promise<void>;
  updateWorkspacePasscode: (requirePasscode: boolean, passcode?: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, username: string) => Promise<void>;
  resetPasswordWithCode: (email: string, code: string, newPassword: string) => Promise<void>;
  requestPasswordResetFromAdmin: (email: string) => Promise<{ ok: boolean; message: string }>;
  generatePasswordResetCode: (
    memberId: string
  ) => Promise<{ code: string; email: string; expiresAt: string }>;
  upgradeToVerifiedAccount: (email: string, password: string) => Promise<void>;
  updateDisplayName: (username: string) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  removeAvatar: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function ConfiguredAuthProvider({ children }: { children: React.ReactNode }) {
  const [sessionToken, setSessionToken] = useState<string | null>(() =>
    localStorage.getItem(SESSION_STORAGE_KEY)
  );
  const [error, setError] = useState<string | null>(null);

  const queriedProfile = useQuery(
    anyApi.auth.getSessionProfile,
    sessionToken ? { sessionToken } : 'skip'
  ) as Profile | null | undefined;

  const accessInfo = useQuery(anyApi.auth.getWorkspaceAccessInfo, {}) as
    | { requirePasscode: boolean }
    | undefined;
  const requirePasscode = accessInfo?.requirePasscode ?? false;

  const loading = Boolean(sessionToken) && queriedProfile === undefined;
  const profile = sessionToken ? queriedProfile ?? null : null;

  const mContinueAsGuest = useMutation(anyApi.auth.continueAsGuest);
  const mUpdateWorkspacePasscode = useMutation(anyApi.auth.updateWorkspacePasscode);
  const mSignIn = useMutation(anyApi.auth.signInWithEmail);
  const mSignUp = useMutation(anyApi.auth.signUpWithEmail);
  const mResetWithCode = useMutation(anyApi.auth.resetPasswordWithCode);
  const mRequestResetFromAdmin = useMutation(anyApi.auth.requestPasswordResetFromAdmin);
  const mGenerateResetCode = useMutation(anyApi.auth.generatePasswordResetCode);
  const mUpgrade = useMutation(anyApi.auth.upgradeToVerifiedAccount);
  const mUpdateName = useMutation(anyApi.auth.updateDisplayName);
  const mUpdateAvatar = useMutation(anyApi.auth.updateProfileAvatar);
  const mRemoveAvatar = useMutation(anyApi.auth.removeProfileAvatar);
  const mGenerateUploadUrl = useMutation(anyApi.board.generateUploadUrl);
  const mSignOut = useMutation(anyApi.auth.signOut);

  const persistToken = (token: string) => {
    localStorage.setItem(SESSION_STORAGE_KEY, token);
    setSessionToken(token);
  };

  const continueAsGuest = useCallback(
    async (username: string, passcode?: string) => {
      setError(null);
      const res = await mContinueAsGuest({
        username,
        ...(passcode ? { passcode } : {}),
        existingSessionToken: sessionToken ?? undefined,
      });
      persistToken(res.sessionToken);
    },
    [mContinueAsGuest, sessionToken]
  );

  const updateWorkspacePasscode = useCallback(
    async (nextRequire: boolean, passcode?: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mUpdateWorkspacePasscode({
        sessionToken,
        requirePasscode: nextRequire,
        ...(passcode !== undefined ? { passcode } : {}),
      });
    },
    [mUpdateWorkspacePasscode, sessionToken]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setError(null);
      const res = await mSignIn({ email, password });
      persistToken(res.sessionToken);
    },
    [mSignIn]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, username: string) => {
      setError(null);
      const res = await mSignUp({ email, password, username });
      persistToken(res.sessionToken);
    },
    [mSignUp]
  );

  const resetPasswordWithCode = useCallback(
    async (email: string, code: string, newPassword: string) => {
      setError(null);
      const res = await mResetWithCode({ email, code, newPassword });
      persistToken(res.sessionToken);
    },
    [mResetWithCode]
  );

  const requestPasswordResetFromAdmin = useCallback(
    async (email: string) => {
      setError(null);
      return (await mRequestResetFromAdmin({ email })) as { ok: boolean; message: string };
    },
    [mRequestResetFromAdmin]
  );

  const generatePasswordResetCode = useCallback(
    async (memberId: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      return (await mGenerateResetCode({ sessionToken, memberId })) as {
        code: string;
        email: string;
        expiresAt: string;
      };
    },
    [mGenerateResetCode, sessionToken]
  );

  const upgradeToVerifiedAccount = useCallback(
    async (email: string, password: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      setError(null);
      await mUpgrade({ sessionToken, email, password });
    },
    [mUpgrade, sessionToken]
  );

  const updateDisplayName = useCallback(
    async (username: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      setError(null);
      await mUpdateName({ sessionToken, username });
    },
    [mUpdateName, sessionToken]
  );

  const uploadAvatar = useCallback(
    async (file: File) => {
      if (!sessionToken) throw new Error('Not authenticated');
      if (!file.type.startsWith('image/')) {
        throw new Error('Please choose a PNG, JPG, or WEBP image.');
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('Profile image must be under 5 MB.');
      }
      const postUrl = (await mGenerateUploadUrl({ sessionToken })) as string;
      const res = await fetch(postUrl, {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!res.ok) throw new Error('Failed to upload profile image.');
      const { storageId } = (await res.json()) as { storageId: string };
      await mUpdateAvatar({ sessionToken, storageId });
    },
    [mGenerateUploadUrl, mUpdateAvatar, sessionToken]
  );

  const removeAvatar = useCallback(async () => {
    if (!sessionToken) throw new Error('Not authenticated');
    await mRemoveAvatar({ sessionToken });
  }, [mRemoveAvatar, sessionToken]);

  const signOut = useCallback(async () => {
    if (sessionToken) {
      try {
        await mSignOut({ sessionToken });
      } catch {
        // Ignore network errors on sign out
      }
    }
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setSessionToken(null);
  }, [mSignOut, sessionToken]);

  return (
    <AuthContext.Provider
      value={{
        sessionToken,
        profile,
        loading,
        error,
        isConfigured: true,
        requirePasscode,
        continueAsGuest,
        updateWorkspacePasscode,
        signInWithEmail,
        signUpWithEmail,
        resetPasswordWithCode,
        requestPasswordResetFromAdmin,
        generatePasswordResetCode,
        upgradeToVerifiedAccount,
        updateDisplayName,
        uploadAvatar,
        removeAvatar,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (!isConvexConfigured) {
    return (
      <AuthContext.Provider
        value={{
          sessionToken: null,
          profile: null,
          loading: false,
          error: null,
          isConfigured: false,
          requirePasscode: false,
          continueAsGuest: async () => {
            throw new Error('Convex is not configured');
          },
          updateWorkspacePasscode: async () => {
            throw new Error('Convex is not configured');
          },
          signInWithEmail: async () => {
            throw new Error('Convex is not configured');
          },
          signUpWithEmail: async () => {
            throw new Error('Convex is not configured');
          },
          resetPasswordWithCode: async () => {
            throw new Error('Convex is not configured');
          },
          requestPasswordResetFromAdmin: async () => {
            throw new Error('Convex is not configured');
          },
          generatePasswordResetCode: async () => {
            throw new Error('Convex is not configured');
          },
          upgradeToVerifiedAccount: async () => {
            throw new Error('Convex is not configured');
          },
          updateDisplayName: async () => {
            throw new Error('Convex is not configured');
          },
          uploadAvatar: async () => {
            throw new Error('Convex is not configured');
          },
          removeAvatar: async () => {},
          signOut: async () => {},
        }}
      >
        {children}
      </AuthContext.Provider>
    );
  }

  return <ConfiguredAuthProvider>{children}</ConfiguredAuthProvider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
