import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const categoryValidator = v.union(
  v.literal('general_ui'),
  v.literal('additions'),
  v.literal('teacher_portal'),
  v.literal('admin_portal'),
  v.literal('uni_portal'),
  v.literal('others')
);

export const statusValidator = v.union(
  v.literal('not_started'),
  v.literal('in_progress'),
  v.literal('done')
);

export const priorityValidator = v.union(
  v.literal('critical'),
  v.literal('high'),
  v.literal('medium'),
  v.literal('low')
);

export const roleValidator = v.union(
  v.literal('owner'),
  v.literal('developer'),
  v.literal('collaborator')
);

export const paperTypeValidator = v.union(
  v.literal('dot'),
  v.literal('lined'),
  v.literal('unruled'),
  v.literal('grid'),
  v.literal('graph'),
  v.literal('chequered'),
  v.literal('observation')
);

export const actionTypeValidator = v.union(
  v.literal('issue_created'),
  v.literal('issue_updated'),
  v.literal('status_changed'),
  v.literal('priority_changed'),
  v.literal('category_changed'),
  v.literal('assignment_changed'),
  v.literal('comment_added'),
  v.literal('attachment_uploaded'),
  v.literal('attachment_removed'),
  v.literal('issue_deleted'),
  v.literal('issue_restored')
);

export default defineSchema({
  profiles: defineTable({
    username: v.string(),
    email: v.optional(v.string()),
    passwordHash: v.optional(v.string()),
    avatarStorageId: v.optional(v.id('_storage')),
    role: roleValidator,
    isVerified: v.boolean(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_email', ['email']),

  sessions: defineTable({
    userId: v.id('profiles'),
    token: v.string(),
    createdAt: v.number(),
  })
    .index('by_token', ['token'])
    .index('by_userId', ['userId']),

  passwordResets: defineTable({
    userId: v.id('profiles'),
    codeHash: v.string(),
    attempts: v.number(),
    expiresAt: v.number(),
    usedAt: v.optional(v.number()),
    createdBy: v.id('profiles'),
    createdAt: v.number(),
  }).index('by_userId', ['userId']),

  projects: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    color: v.string(),
    visibility: v.union(v.literal('team'), v.literal('private')),
    memberIds: v.optional(v.array(v.id('profiles'))),
    ownerId: v.id('profiles'),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_updatedAt', ['updatedAt']),

  issues: defineTable({
    projectId: v.optional(v.id('projects')),
    title: v.string(),
    description: v.string(),
    category: categoryValidator,
    status: statusValidator,
    priority: priorityValidator,
    position: v.number(),
    createdBy: v.id('profiles'),
    assignedTo: v.optional(v.id('profiles')),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
    .index('by_projectId', ['projectId'])
    .index('by_status', ['status'])
    .index('by_updatedAt', ['updatedAt'])
    .index('by_assignedTo', ['assignedTo']),

  comments: defineTable({
    issueId: v.id('issues'),
    userId: v.id('profiles'),
    parentId: v.optional(v.id('comments')),
    comment: v.string(),
    createdAt: v.number(),
  }).index('by_issueId', ['issueId']),

  attachments: defineTable({
    issueId: v.id('issues'),
    uploadedBy: v.id('profiles'),
    storageId: v.id('_storage'),
    fileName: v.string(),
    fileType: v.string(),
    fileSize: v.number(),
    createdAt: v.number(),
  }).index('by_issueId', ['issueId']),

  activityLogs: defineTable({
    projectId: v.optional(v.id('projects')),
    issueId: v.optional(v.id('issues')),
    userId: v.optional(v.id('profiles')),
    usernameSnapshot: v.string(),
    issueTitleSnapshot: v.optional(v.string()),
    actionType: actionTypeValidator,
    oldValue: v.optional(v.string()),
    newValue: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_projectId', ['projectId'])
    .index('by_issueId', ['issueId'])
    .index('by_createdAt', ['createdAt']),

  teamInvitations: defineTable({
    email: v.string(),
    role: roleValidator,
    invitedBy: v.id('profiles'),
    acceptedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index('by_email', ['email']),

  whiteboardBoards: defineTable({
    projectId: v.optional(v.id('projects')),
    title: v.string(),
    kind: v.union(v.literal('team'), v.literal('personal')),
    ownerId: v.id('profiles'),
    ownerName: v.string(),
    allowOthersEdit: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_projectId', ['projectId'])
    .index('by_ownerId', ['ownerId']),

  whiteboardPages: defineTable({
    boardKey: v.string(), // 'team' or boardId string
    pageNumber: v.number(),
    title: v.string(),
    paperType: paperTypeValidator,
    createdBy: v.id('profiles'),
    createdAt: v.number(),
  }).index('by_boardKey', ['boardKey', 'pageNumber']),

  whiteboardElements: defineTable({
    boardId: v.optional(v.id('whiteboardBoards')),
    pageId: v.optional(v.id('whiteboardPages')),
    type: v.union(
      v.literal('pen'),
      v.literal('highlighter'),
      v.literal('rect'),
      v.literal('circle'),
      v.literal('line'),
      v.literal('arrow'),
      v.literal('text'),
      v.literal('image'),
      v.literal('eraser')
    ),
    points: v.optional(v.array(v.object({ x: v.number(), y: v.number() }))),
    x: v.number(),
    y: v.number(),
    width: v.number(),
    height: v.number(),
    color: v.string(),
    strokeWidth: v.number(),
    text: v.optional(v.string()),
    fontFamily: v.optional(v.string()),
    fontBold: v.optional(v.boolean()),
    fontItalic: v.optional(v.boolean()),
    fontUnderline: v.optional(v.boolean()),
    storageId: v.optional(v.id('_storage')),
    createdBy: v.id('profiles'),
    createdByName: v.string(),
    createdAt: v.number(),
  })
    .index('by_createdAt', ['createdAt'])
    .index('by_boardId', ['boardId'])
    .index('by_pageId', ['pageId']),

  whiteboardPins: defineTable({
    boardId: v.optional(v.id('whiteboardBoards')),
    pageId: v.optional(v.id('whiteboardPages')),
    x: v.number(),
    y: v.number(),
    title: v.string(),
    note: v.string(),
    color: v.union(
      v.literal('amber'),
      v.literal('red'),
      v.literal('blue'),
      v.literal('emerald')
    ),
    createdBy: v.id('profiles'),
    createdByName: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_createdAt', ['createdAt'])
    .index('by_boardId', ['boardId'])
    .index('by_pageId', ['pageId']),

  whiteboardCursors: defineTable({
    boardKey: v.string(), // 'team' or boardId string
    userId: v.id('profiles'),
    username: v.string(),
    x: v.number(),
    y: v.number(),
    updatedAt: v.number(),
  })
    .index('by_boardKey', ['boardKey'])
    .index('by_userId', ['userId']),

  notifications: defineTable({
    userId: v.id('profiles'),
    title: v.string(),
    message: v.string(),
    issueId: v.optional(v.id('issues')),
    isRead: v.boolean(),
    createdAt: v.number(),
  }).index('by_userId', ['userId', 'createdAt']),

  workspaceSettings: defineTable({
    requirePasscode: v.boolean(),
    passcodeHash: v.optional(v.string()),
    updatedAt: v.number(),
  }),
});
