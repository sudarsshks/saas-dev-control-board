import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import {
  categoryValidator,
  priorityValidator,
  roleValidator,
  statusValidator,
} from './schema';
import { requireSessionProfile } from './auth';
import { canAccessProject, getDefaultProject } from './projects';

function mapIssue(
  i: Doc<'issues'>,
  commentCount = 0,
  attachmentCount = 0
) {
  return {
    id: i._id,
    title: i.title,
    description: i.description,
    category: i.category,
    status: i.status,
    priority: i.priority,
    position: i.position,
    created_by: i.createdBy,
    assigned_to: i.assignedTo ?? null,
    created_at: new Date(i.createdAt).toISOString(),
    updated_at: new Date(i.updatedAt).toISOString(),
    deleted_at: i.deletedAt ? new Date(i.deletedAt).toISOString() : null,
    comment_count: commentCount,
    attachment_count: attachmentCount,
  };
}

async function mapProfile(ctx: QueryCtx, p: Doc<'profiles'>, caller: Doc<'profiles'>) {
  const canSeeEmail = caller.role === 'owner' || caller._id === p._id;
  return {
    id: p._id,
    username: p.username,
    email: canSeeEmail ? p.email ?? null : null,
    avatar_url: p.avatarStorageId ? await ctx.storage.getUrl(p.avatarStorageId) : null,
    role: p.role,
    is_verified: p.isVerified,
    is_active: p.isActive,
    created_at: new Date(p.createdAt).toISOString(),
    updated_at: new Date(p.updatedAt).toISOString(),
  };
}

function mapActivityLog(l: Doc<'activityLogs'>) {
  return {
    id: l._id,
    issue_id: l.issueId ?? null,
    user_id: l.userId ?? null,
    username_snapshot: l.usernameSnapshot,
    issue_title_snapshot: l.issueTitleSnapshot ?? null,
    action_type: l.actionType,
    old_value: l.oldValue ?? null,
    new_value: l.newValue ?? null,
    created_at: new Date(l.createdAt).toISOString(),
  };
}

export async function notifyMentions(
  ctx: MutationCtx,
  caller: Doc<'profiles'>,
  text: string,
  notifTitle: string,
  contextLabel: string,
  issueId?: Id<'issues'>
) {
  if (!text.includes('@')) return;
  const lower = text.toLowerCase();
  const tokenMatches = Array.from(lower.matchAll(/@([a-z0-9_-]+)/g)).map((m) => m[1]);
  const allProfiles = await ctx.db.query('profiles').collect();
  const now = Date.now();
  const notified = new Set<string>();

  for (const p of allProfiles) {
    if (!p.isActive || p._id === caller._id || notified.has(p._id)) continue;
    const fullNameLower = p.username.trim().toLowerCase();
    const compactHandle = fullNameLower.replace(/\s+/g, '');
    const firstName = fullNameLower.split(/\s+/)[0] ?? '';

    const matched =
      lower.includes(`@${fullNameLower}`) ||
      (compactHandle.length >= 2 && tokenMatches.includes(compactHandle)) ||
      (firstName.length >= 2 && tokenMatches.includes(firstName));

    if (matched) {
      notified.add(p._id);
      await ctx.db.insert('notifications', {
        userId: p._id,
        title: notifTitle,
        message: `${caller.username} mentioned you in ${contextLabel}`,
        ...(issueId ? { issueId } : {}),
        isRead: false,
        createdAt: now,
      });
    }
  }
}

export const getBoardData = query({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
  },
  handler: async (ctx, { sessionToken, projectId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const defaultProject = await getDefaultProject(ctx);

    if (projectId) {
      const project = await ctx.db.get(projectId);
      if (!project || !canAccessProject(project, caller)) {
        throw new Error('Project not found or access denied.');
      }
    }

    const isDefaultSelected = !projectId || defaultProject?._id === projectId;

    const allIssues = await ctx.db
      .query('issues')
      .withIndex('by_updatedAt')
      .order('desc')
      .collect();

    const projectIssues = allIssues.filter((i) =>
      isDefaultSelected
        ? !projectId || i.projectId === projectId || i.projectId === undefined
        : i.projectId === projectId
    );

    const visibleIssues =
      caller.role === 'owner'
        ? projectIssues
        : projectIssues.filter((i) => i.deletedAt === undefined);

    const projectIssueIds = new Set(projectIssues.map((i) => i._id));

    const allProfiles = await ctx.db.query('profiles').collect();
    const sortedProfiles = [...allProfiles].sort((a, b) =>
      a.username.localeCompare(b.username)
    );

    const rawLogs = await ctx.db
      .query('activityLogs')
      .withIndex('by_createdAt')
      .order('desc')
      .take(400);

    const logs = rawLogs
      .filter((l) => {
        if (!projectId) return true;
        if (l.projectId === projectId) return true;
        if (isDefaultSelected && l.projectId === undefined) return true;
        if (l.issueId && projectIssueIds.has(l.issueId)) return true;
        return false;
      })
      .slice(0, 250);

    const invitations =
      caller.role === 'owner' ? await ctx.db.query('teamInvitations').collect() : [];

    const allComments = await ctx.db.query('comments').collect();
    const commentCounts = new Map<string, number>();
    for (const c of allComments) {
      commentCounts.set(c.issueId, (commentCounts.get(c.issueId) ?? 0) + 1);
    }

    const allAttachments = await ctx.db.query('attachments').collect();
    const attachmentCounts = new Map<string, number>();
    for (const a of allAttachments) {
      attachmentCounts.set(a.issueId, (attachmentCounts.get(a.issueId) ?? 0) + 1);
    }

    const allProjects = await ctx.db.query('projects').collect();
    const projectMap = new Map(allProjects.map((p) => [p._id, p]));
    const issueMap = new Map(allIssues.map((i) => [i._id, i]));

    const notifications = await ctx.db
      .query('notifications')
      .withIndex('by_userId', (q) => q.eq('userId', caller._id))
      .order('desc')
      .take(30);

    return {
      issues: visibleIssues.map((i) =>
        mapIssue(i, commentCounts.get(i._id) ?? 0, attachmentCounts.get(i._id) ?? 0)
      ),
      profiles: await Promise.all(sortedProfiles.map((p) => mapProfile(ctx, p, caller))),
      activityLogs: logs.map(mapActivityLog),
      invitations: invitations.map((inv) => ({
        id: inv._id,
        email: inv.email,
        role: inv.role,
        invited_by: inv.invitedBy,
        accepted_at: inv.acceptedAt ? new Date(inv.acceptedAt).toISOString() : null,
        created_at: new Date(inv.createdAt).toISOString(),
      })),
      notifications: notifications.map((n) => {
        const linkedIssue = n.issueId ? issueMap.get(n.issueId) : undefined;
        const resolvedProjId = linkedIssue
          ? linkedIssue.projectId ?? defaultProject?._id ?? null
          : null;
        const resolvedProjName = resolvedProjId
          ? projectMap.get(resolvedProjId)?.name ?? null
          : null;
        return {
          id: n._id,
          title: n.title,
          message: n.message,
          issue_id: n.issueId ?? null,
          project_id: resolvedProjId,
          project_name: resolvedProjName,
          is_read: n.isRead,
          created_at: new Date(n.createdAt).toISOString(),
        };
      }),
    };
  },
});

export const createIssue = mutation({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
    title: v.string(),
    description: v.optional(v.string()),
    category: categoryValidator,
    status: v.optional(statusValidator),
    priority: v.optional(priorityValidator),
    assignedTo: v.optional(v.id('profiles')),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    if (args.projectId) {
      const project = await ctx.db.get(args.projectId);
      if (!project || !canAccessProject(project, caller)) {
        throw new Error('Project not found or access denied.');
      }
    }
    const title = args.title.trim();
    if (title.length < 2 || title.length > 200) {
      throw new Error('Issue title must be between 2 and 200 characters.');
    }

    const now = Date.now();
    const status = args.status ?? 'not_started';
    const priority = args.priority ?? 'medium';

    const issueId = await ctx.db.insert('issues', {
      ...(args.projectId ? { projectId: args.projectId } : {}),
      title,
      description: args.description?.trim() ?? '',
      category: args.category,
      status,
      priority,
      position: 0,
      createdBy: caller._id,
      assignedTo: args.assignedTo,
      createdAt: now,
      updatedAt: now,
    });

    if (args.projectId) {
      await ctx.db.patch(args.projectId, { updatedAt: now });
    }

    await ctx.db.insert('activityLogs', {
      ...(args.projectId ? { projectId: args.projectId } : {}),
      issueId,
      userId: caller._id,
      usernameSnapshot: caller.username,
      issueTitleSnapshot: title,
      actionType: 'issue_created',
      newValue: status,
      createdAt: now,
    });

    // Notify assignee
    if (args.assignedTo && args.assignedTo !== caller._id) {
      await ctx.db.insert('notifications', {
        userId: args.assignedTo,
        title: 'Assigned to issue',
        message: `${caller.username} assigned you to "${title}"`,
        issueId,
        isRead: false,
        createdAt: now,
      });
    }

    // Notify owners & developers if Critical
    if (priority === 'critical') {
      const allProfiles = await ctx.db.query('profiles').collect();
      for (const p of allProfiles) {
        if (
          p.isActive &&
          p._id !== caller._id &&
          p._id !== args.assignedTo &&
          (p.role === 'owner' || p.role === 'developer')
        ) {
          await ctx.db.insert('notifications', {
            userId: p._id,
            title: 'Critical Issue Reported',
            message: `${caller.username} reported critical issue "${title}"`,
            issueId,
            isRead: false,
            createdAt: now,
          });
        }
      }
    }

    // Notify @mentions in issue description
    if (args.description?.trim()) {
      await notifyMentions(ctx, caller, args.description, 'Mentioned in issue', `"${title}"`, issueId);
    }

    const created = await ctx.db.get(issueId);
    return mapIssue(created!);
  },
});

export const updateIssue = mutation({
  args: {
    sessionToken: v.string(),
    issueId: v.id('issues'),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    category: v.optional(categoryValidator),
    status: v.optional(statusValidator),
    priority: v.optional(priorityValidator),
    assignedTo: v.optional(v.union(v.id('profiles'), v.null())),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    const existing = await ctx.db.get(args.issueId);
    if (!existing) throw new Error('Issue not found.');

    const canEdit =
      caller.role === 'owner' ||
      caller.role === 'developer' ||
      existing.createdBy === caller._id;

    if (!canEdit) {
      throw new Error('You do not have permission to modify this issue.');
    }

    const now = Date.now();
    const patch: Partial<Doc<'issues'>> = { updatedAt: now };

    const nextTitle = args.title !== undefined ? args.title.trim() : existing.title;
    if (args.title !== undefined) {
      if (nextTitle.length < 2 || nextTitle.length > 200) {
        throw new Error('Issue title must be between 2 and 200 characters.');
      }
      patch.title = nextTitle;
    }

    if (args.description !== undefined) {
      patch.description = args.description.trim();
    }
    if (args.category !== undefined) {
      patch.category = args.category;
    }
    if (args.status !== undefined) {
      patch.status = args.status;
    }
    if (args.priority !== undefined) {
      patch.priority = args.priority;
    }
    if (args.assignedTo !== undefined) {
      patch.assignedTo = args.assignedTo === null ? undefined : args.assignedTo;
    }

    await ctx.db.patch(existing._id, patch);

    // Atomic permanent activity logs
    if (args.status !== undefined && args.status !== existing.status) {
      await ctx.db.insert('activityLogs', {
        issueId: existing._id,
        userId: caller._id,
        usernameSnapshot: caller.username,
        issueTitleSnapshot: nextTitle,
        actionType: 'status_changed',
        oldValue: existing.status,
        newValue: args.status,
        createdAt: now,
      });
    }

    if (args.priority !== undefined && args.priority !== existing.priority) {
      await ctx.db.insert('activityLogs', {
        issueId: existing._id,
        userId: caller._id,
        usernameSnapshot: caller.username,
        issueTitleSnapshot: nextTitle,
        actionType: 'priority_changed',
        oldValue: existing.priority,
        newValue: args.priority,
        createdAt: now,
      });
    }

    if (args.category !== undefined && args.category !== existing.category) {
      await ctx.db.insert('activityLogs', {
        issueId: existing._id,
        userId: caller._id,
        usernameSnapshot: caller.username,
        issueTitleSnapshot: nextTitle,
        actionType: 'category_changed',
        oldValue: existing.category,
        newValue: args.category,
        createdAt: now,
      });
    }

    if (args.assignedTo !== undefined) {
      const nextAssignee = args.assignedTo === null ? undefined : args.assignedTo;
      if (nextAssignee !== existing.assignedTo) {
        const oldProfile = existing.assignedTo ? await ctx.db.get(existing.assignedTo) : null;
        const newProfile = nextAssignee ? await ctx.db.get(nextAssignee) : null;
        await ctx.db.insert('activityLogs', {
          issueId: existing._id,
          userId: caller._id,
          usernameSnapshot: caller.username,
          issueTitleSnapshot: nextTitle,
          actionType: 'assignment_changed',
          oldValue: oldProfile?.username ?? 'Unassigned',
          newValue: newProfile?.username ?? 'Unassigned',
          createdAt: now,
        });

        if (nextAssignee && nextAssignee !== caller._id) {
          await ctx.db.insert('notifications', {
            userId: nextAssignee,
            title: 'Issue Assigned',
            message: `${caller.username} assigned you to "${nextTitle}"`,
            issueId: existing._id,
            isRead: false,
            createdAt: now,
          });
        }
      }
    }

    if (
      (args.title !== undefined && nextTitle !== existing.title) ||
      (args.description !== undefined && args.description.trim() !== existing.description)
    ) {
      await ctx.db.insert('activityLogs', {
        issueId: existing._id,
        userId: caller._id,
        usernameSnapshot: caller.username,
        issueTitleSnapshot: nextTitle,
        actionType: 'issue_updated',
        oldValue: existing.title,
        newValue: nextTitle,
        createdAt: now,
      });

      if (args.description !== undefined && args.description.trim() !== existing.description) {
        await notifyMentions(
          ctx,
          caller,
          args.description,
          'Mentioned in issue notes',
          `"${nextTitle}"`,
          existing._id
        );
      }
    }

    const updated = await ctx.db.get(existing._id);
    return mapIssue(updated!);
  },
});

export const softDeleteIssue = mutation({
  args: { sessionToken: v.string(), issueId: v.id('issues') },
  handler: async (ctx, { sessionToken, issueId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can delete issues.');
    }
    const existing = await ctx.db.get(issueId);
    if (!existing) throw new Error('Issue not found.');

    const now = Date.now();
    await ctx.db.patch(issueId, { deletedAt: now, updatedAt: now });
    await ctx.db.insert('activityLogs', {
      issueId,
      userId: caller._id,
      usernameSnapshot: caller.username,
      issueTitleSnapshot: existing.title,
      actionType: 'issue_deleted',
      oldValue: 'active',
      newValue: 'deleted',
      createdAt: now,
    });
  },
});

export const restoreIssue = mutation({
  args: { sessionToken: v.string(), issueId: v.id('issues') },
  handler: async (ctx, { sessionToken, issueId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can restore deleted issues.');
    }
    const existing = await ctx.db.get(issueId);
    if (!existing) throw new Error('Issue not found.');

    const now = Date.now();
    await ctx.db.patch(issueId, { deletedAt: undefined, updatedAt: now });
    await ctx.db.insert('activityLogs', {
      issueId,
      userId: caller._id,
      usernameSnapshot: caller.username,
      issueTitleSnapshot: existing.title,
      actionType: 'issue_restored',
      oldValue: 'deleted',
      newValue: 'active',
      createdAt: now,
    });
  },
});

export const getIssueDetails = query({
  args: { sessionToken: v.string(), issueId: v.id('issues') },
  handler: async (ctx, { sessionToken, issueId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const issue = await ctx.db.get(issueId);
    if (!issue || (issue.deletedAt !== undefined && caller.role !== 'owner')) {
      throw new Error('Issue not found.');
    }

    const comments = await ctx.db
      .query('comments')
      .withIndex('by_issueId', (q) => q.eq('issueId', issueId))
      .collect();

    const attachments = await ctx.db
      .query('attachments')
      .withIndex('by_issueId', (q) => q.eq('issueId', issueId))
      .collect();

    const mappedAttachments = await Promise.all(
      attachments.map(async (att) => ({
        id: att._id,
        issue_id: att.issueId,
        uploaded_by: att.uploadedBy,
        file_name: att.fileName,
        file_path: att.storageId,
        file_type: att.fileType,
        file_size: att.fileSize,
        url: await ctx.storage.getUrl(att.storageId),
        created_at: new Date(att.createdAt).toISOString(),
      }))
    );

    return {
      comments: comments.map((c) => ({
        id: c._id,
        issue_id: c.issueId,
        user_id: c.userId,
        parent_id: c.parentId ?? null,
        comment: c.comment,
        created_at: new Date(c.createdAt).toISOString(),
      })),
      attachments: mappedAttachments.reverse(),
    };
  },
});

export const addComment = mutation({
  args: {
    sessionToken: v.string(),
    issueId: v.id('issues'),
    comment: v.string(),
    parentId: v.optional(v.id('comments')),
  },
  handler: async (ctx, { sessionToken, issueId, comment, parentId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const trimmed = comment.trim();
    if (!trimmed) throw new Error('Comment cannot be empty.');

    const issue = await ctx.db.get(issueId);
    if (!issue) throw new Error('Issue not found.');

    const now = Date.now();
    const id = await ctx.db.insert('comments', {
      issueId,
      userId: caller._id,
      ...(parentId ? { parentId } : {}),
      comment: trimmed,
      createdAt: now,
    });

    await ctx.db.insert('activityLogs', {
      issueId,
      userId: caller._id,
      usernameSnapshot: caller.username,
      issueTitleSnapshot: issue.title,
      actionType: 'comment_added',
      newValue: trimmed.slice(0, 120),
      createdAt: now,
    });

    // Notify parent comment author on reply
    if (parentId) {
      const parentComment = await ctx.db.get(parentId);
      if (parentComment && parentComment.userId !== caller._id) {
        await ctx.db.insert('notifications', {
          userId: parentComment.userId,
          title: 'Reply to your comment',
          message: `${caller.username} replied to your comment on "${issue.title}"`,
          issueId,
          isRead: false,
          createdAt: now,
        });
      }
    }

    // Notify @mentioned team members
    await notifyMentions(ctx, caller, trimmed, 'Mentioned in comment', `"${issue.title}"`, issueId);

    return {
      id,
      issue_id: issueId,
      user_id: caller._id,
      parent_id: parentId ?? null,
      comment: trimmed,
      created_at: new Date(now).toISOString(),
    };
  },
});

export const generateUploadUrl = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    await requireSessionProfile(ctx, sessionToken);
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveAttachment = mutation({
  args: {
    sessionToken: v.string(),
    issueId: v.id('issues'),
    storageId: v.id('_storage'),
    fileName: v.string(),
    fileType: v.string(),
    fileSize: v.number(),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    const issue = await ctx.db.get(args.issueId);
    if (!issue || issue.deletedAt !== undefined) throw new Error('Issue not found.');

    const storageMeta = await ctx.db.system.get(args.storageId);
    if (!storageMeta) throw new Error('Uploaded file not found.');
    const serverSize = storageMeta.size;
    const serverType = storageMeta.contentType ?? args.fileType;
    const allowedMime = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
    ];
    if (serverSize <= 0 || serverSize > 10 * 1024 * 1024 || !allowedMime.includes(serverType)) {
      await ctx.storage.delete(args.storageId);
      throw new Error('Invalid attachment type or file exceeds 10 MB.');
    }

    const now = Date.now();
    const id = await ctx.db.insert('attachments', {
      issueId: args.issueId,
      uploadedBy: caller._id,
      storageId: args.storageId,
      fileName: args.fileName,
      fileType: serverType,
      fileSize: serverSize,
      createdAt: now,
    });

    await ctx.db.insert('activityLogs', {
      issueId: args.issueId,
      userId: caller._id,
      usernameSnapshot: caller.username,
      issueTitleSnapshot: issue.title,
      actionType: 'attachment_uploaded',
      newValue: args.fileName,
      createdAt: now,
    });

    const url = await ctx.storage.getUrl(args.storageId);
    return {
      id,
      issue_id: args.issueId,
      uploaded_by: caller._id,
      file_name: args.fileName,
      file_path: args.storageId,
      file_type: args.fileType,
      file_size: args.fileSize,
      url,
      created_at: new Date(now).toISOString(),
    };
  },
});

export const removeAttachment = mutation({
  args: {
    sessionToken: v.string(),
    attachmentId: v.id('attachments'),
  },
  handler: async (ctx, { sessionToken, attachmentId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const att = await ctx.db.get(attachmentId);
    if (!att) throw new Error('Attachment not found.');

    const canRemove =
      caller.role === 'owner' ||
      caller.role === 'developer' ||
      att.uploadedBy === caller._id;

    if (!canRemove) {
      throw new Error('You do not have permission to remove this attachment.');
    }

    const issue = await ctx.db.get(att.issueId);
    await ctx.storage.delete(att.storageId);
    await ctx.db.delete(attachmentId);

    await ctx.db.insert('activityLogs', {
      issueId: att.issueId,
      userId: caller._id,
      usernameSnapshot: caller.username,
      issueTitleSnapshot: issue?.title,
      actionType: 'attachment_removed',
      oldValue: att.fileName,
      createdAt: Date.now(),
    });
  },
});

export const updateMemberRole = mutation({
  args: {
    sessionToken: v.string(),
    memberId: v.id('profiles'),
    role: roleValidator,
  },
  handler: async (ctx, { sessionToken, memberId, role }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can change member roles.');
    }
    if (memberId === caller._id) {
      throw new Error('You cannot change your own role.');
    }
    await ctx.db.patch(memberId, { role, updatedAt: Date.now() });
  },
});

export const toggleMemberActive = mutation({
  args: {
    sessionToken: v.string(),
    memberId: v.id('profiles'),
    isActive: v.boolean(),
  },
  handler: async (ctx, { sessionToken, memberId, isActive }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can activate or deactivate members.');
    }
    if (memberId === caller._id) {
      throw new Error('You cannot deactivate your own account.');
    }
    await ctx.db.patch(memberId, { isActive, updatedAt: Date.now() });
  },
});

export const permanentlyDeleteMember = mutation({
  args: {
    sessionToken: v.string(),
    memberId: v.id('profiles'),
  },
  handler: async (ctx, { sessionToken, memberId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can permanently delete members.');
    }
    if (memberId === caller._id) {
      throw new Error('You cannot permanently delete your own account.');
    }

    const target = await ctx.db.get(memberId);
    if (!target) {
      throw new Error('Member not found.');
    }

    // Revoke all active sessions for this user
    const userSessions = await ctx.db
      .query('sessions')
      .withIndex('by_userId', (q) => q.eq('userId', memberId))
      .collect();
    for (const s of userSessions) {
      await ctx.db.delete(s._id);
    }

    // Unassign any issues assigned to this user
    const assignedIssues = await ctx.db
      .query('issues')
      .withIndex('by_assignedTo', (q) => q.eq('assignedTo', memberId))
      .collect();
    for (const issue of assignedIssues) {
      await ctx.db.patch(issue._id, {
        assignedTo: undefined,
        updatedAt: Date.now(),
      });
    }

    await ctx.db.delete(memberId);
  },
});

export const inviteMember = mutation({
  args: {
    sessionToken: v.string(),
    email: v.string(),
    role: roleValidator,
  },
  handler: async (ctx, { sessionToken, email, role }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner') {
      throw new Error('Only board owners can invite team members.');
    }

    const normalized = email.trim().toLowerCase();
    if (!normalized.includes('@')) throw new Error('Enter a valid email address.');

    const now = Date.now();
    const id = await ctx.db.insert('teamInvitations', {
      email: normalized,
      role,
      invitedBy: caller._id,
      createdAt: now,
    });

    return {
      id,
      email: normalized,
      role,
      invited_by: caller._id as Id<'profiles'>,
      accepted_at: null,
      created_at: new Date(now).toISOString(),
    };
  },
});

export const markNotificationRead = mutation({
  args: {
    sessionToken: v.string(),
    notificationId: v.id('notifications'),
  },
  handler: async (ctx, { sessionToken, notificationId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const notif = await ctx.db.get(notificationId);
    if (notif && notif.userId === caller._id) {
      await ctx.db.patch(notificationId, { isRead: true });
    }
  },
});

export const markAllNotificationsRead = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const notifs = await ctx.db
      .query('notifications')
      .withIndex('by_userId', (q) => q.eq('userId', caller._id))
      .collect();
    for (const n of notifs) {
      if (!n.isRead) {
        await ctx.db.patch(n._id, { isRead: true });
      }
    }
  },
});

export const bulkUpdateIssues = mutation({
  args: {
    sessionToken: v.string(),
    issueIds: v.array(v.id('issues')),
    status: v.optional(statusValidator),
    priority: v.optional(priorityValidator),
    assignedTo: v.optional(v.union(v.id('profiles'), v.null())),
  },
  handler: async (ctx, { sessionToken, issueIds, status, priority, assignedTo }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner' && caller.role !== 'developer') {
      throw new Error('Only owners and developers can perform bulk issue updates.');
    }

    const now = Date.now();
    for (const id of issueIds) {
      const existing = await ctx.db.get(id);
      if (!existing || existing.deletedAt !== undefined) continue;

      const patch: Partial<Doc<'issues'>> = { updatedAt: now };
      if (status !== undefined && status !== existing.status) {
        patch.status = status;
        await ctx.db.insert('activityLogs', {
          issueId: id,
          userId: caller._id,
          usernameSnapshot: caller.username,
          issueTitleSnapshot: existing.title,
          actionType: 'status_changed',
          oldValue: existing.status,
          newValue: status,
          createdAt: now,
        });
      }
      if (priority !== undefined && priority !== existing.priority) {
        patch.priority = priority;
        await ctx.db.insert('activityLogs', {
          issueId: id,
          userId: caller._id,
          usernameSnapshot: caller.username,
          issueTitleSnapshot: existing.title,
          actionType: 'priority_changed',
          oldValue: existing.priority,
          newValue: priority,
          createdAt: now,
        });
      }
      if (assignedTo !== undefined) {
        const nextAssignee = assignedTo === null ? undefined : assignedTo;
        if (nextAssignee !== existing.assignedTo) {
          patch.assignedTo = nextAssignee;
          const oldProfile = existing.assignedTo ? await ctx.db.get(existing.assignedTo) : null;
          const newProfile = nextAssignee ? await ctx.db.get(nextAssignee) : null;
          await ctx.db.insert('activityLogs', {
            issueId: id,
            userId: caller._id,
            usernameSnapshot: caller.username,
            issueTitleSnapshot: existing.title,
            actionType: 'assignment_changed',
            oldValue: oldProfile?.username ?? 'Unassigned',
            newValue: newProfile?.username ?? 'Unassigned',
            createdAt: now,
          });
        }
      }

      await ctx.db.patch(id, patch);
    }
  },
});
