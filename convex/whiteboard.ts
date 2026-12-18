import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { requireSessionProfile } from './auth';

async function assertBoardDrawPermission(
  ctx: QueryCtx | MutationCtx,
  caller: Doc<'profiles'>,
  boardId?: Id<'whiteboardBoards'>
) {
  if (!boardId) return; // Centralized team whiteboard allows all active members
  const board = await ctx.db.get(boardId);
  if (!board) throw new Error('Whiteboard not found.');
  if (board.kind === 'team') return;

  const isOwnerOrAdmin = board.ownerId === caller._id || caller.role === 'owner';
  if (!isOwnerOrAdmin && !board.allowOthersEdit) {
    throw new Error(
      'This personal board is View-Only. You can still drop feedback pins!'
    );
  }
}

export const listBoards = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    await requireSessionProfile(ctx, sessionToken);
    const boards = await ctx.db.query('whiteboardBoards').collect();
    return boards
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((b) => ({
        id: b._id,
        title: b.title,
        kind: b.kind,
        ownerId: b.ownerId,
        ownerName: b.ownerName,
        allowOthersEdit: b.allowOthersEdit,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      }));
  },
});

export const createPersonalBoard = mutation({
  args: {
    sessionToken: v.string(),
    title: v.string(),
    kind: v.optional(v.union(v.literal('team'), v.literal('personal'))),
    allowOthersEdit: v.optional(v.boolean()),
  },
  handler: async (ctx, { sessionToken, title, kind, allowOthersEdit }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const trimmed = title.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      throw new Error('Board title must be between 2 and 80 characters.');
    }
    const boardKind = kind ?? 'personal';
    if (boardKind === 'team' && caller.role === 'collaborator') {
      throw new Error('Only owners and developers can create team whiteboards.');
    }
    const now = Date.now();
    return await ctx.db.insert('whiteboardBoards', {
      title: trimmed,
      kind: boardKind,
      ownerId: caller._id,
      ownerName: caller.username,
      allowOthersEdit: boardKind === 'team' ? true : allowOthersEdit ?? false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const toggleBoardEditAccess = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.id('whiteboardBoards'),
    allowOthersEdit: v.boolean(),
  },
  handler: async (ctx, { sessionToken, boardId, allowOthersEdit }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const board = await ctx.db.get(boardId);
    if (!board) throw new Error('Board not found.');
    if (board.ownerId !== caller._id && caller.role !== 'owner') {
      throw new Error('Only the board owner can change edit permissions.');
    }
    await ctx.db.patch(boardId, { allowOthersEdit, updatedAt: Date.now() });
  },
});

export const deletePersonalBoard = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.id('whiteboardBoards'),
  },
  handler: async (ctx, { sessionToken, boardId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const board = await ctx.db.get(boardId);
    if (!board) return;
    if (board.ownerId !== caller._id && caller.role !== 'owner') {
      throw new Error('Only the board owner can delete this board.');
    }

    const elements = await ctx.db
      .query('whiteboardElements')
      .withIndex('by_boardId', (q) => q.eq('boardId', boardId))
      .collect();
    for (const el of elements) {
      if (el.storageId) {
        await ctx.storage.delete(el.storageId);
      }
      await ctx.db.delete(el._id);
    }

    const pins = await ctx.db
      .query('whiteboardPins')
      .withIndex('by_boardId', (q) => q.eq('boardId', boardId))
      .collect();
    for (const pin of pins) {
      await ctx.db.delete(pin._id);
    }

    await ctx.db.delete(boardId);
  },
});

export const getWhiteboard = query({
  args: {
    sessionToken: v.string(),
    boardId: v.optional(v.id('whiteboardBoards')),
  },
  handler: async (ctx, { sessionToken, boardId }) => {
    await requireSessionProfile(ctx, sessionToken);

    const elements = boardId
      ? await ctx.db
          .query('whiteboardElements')
          .withIndex('by_boardId', (q) => q.eq('boardId', boardId))
          .collect()
      : (
          await ctx.db
            .query('whiteboardElements')
            .withIndex('by_createdAt')
            .order('asc')
            .collect()
        ).filter((el) => el.boardId === undefined);

    const pins = boardId
      ? await ctx.db
          .query('whiteboardPins')
          .withIndex('by_boardId', (q) => q.eq('boardId', boardId))
          .collect()
      : (
          await ctx.db
            .query('whiteboardPins')
            .withIndex('by_createdAt')
            .order('asc')
            .collect()
        ).filter((p) => p.boardId === undefined);

    const boardKey = boardId ? String(boardId) : 'team';
    const now = Date.now();
    const cursors = (
      await ctx.db
        .query('whiteboardCursors')
        .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
        .collect()
    ).filter((c) => now - c.updatedAt < 8000);

    const resolvedElements = await Promise.all(
      elements
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(async (el) => ({
          id: el._id,
          boardId: el.boardId ?? null,
          type: el.type,
          points: el.points ?? [],
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
          color: el.color,
          strokeWidth: el.strokeWidth,
          text: el.text ?? '',
          imageUrl: el.storageId ? await ctx.storage.getUrl(el.storageId) : null,
          createdBy: el.createdBy,
          createdByName: el.createdByName,
          createdAt: el.createdAt,
        }))
    );

    return {
      elements: resolvedElements,
      pins: pins
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((pin) => ({
          id: pin._id,
          boardId: pin.boardId ?? null,
          x: pin.x,
          y: pin.y,
          title: pin.title,
          note: pin.note,
          color: pin.color,
          createdBy: pin.createdBy,
          createdByName: pin.createdByName,
          createdAt: pin.createdAt,
          updatedAt: pin.updatedAt,
        })),
      cursors: cursors.map((c) => ({
        userId: c.userId,
        username: c.username,
        x: c.x,
        y: c.y,
      })),
    };
  },
});

export const updateCursor = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.optional(v.id('whiteboardBoards')),
    x: v.number(),
    y: v.number(),
  },
  handler: async (ctx, { sessionToken, boardId, x, y }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const boardKey = boardId ? String(boardId) : 'team';
    const existing = await ctx.db
      .query('whiteboardCursors')
      .withIndex('by_userId', (q) => q.eq('userId', caller._id))
      .first();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        boardKey,
        username: caller.username,
        x,
        y,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('whiteboardCursors', {
        boardKey,
        userId: caller._id,
        username: caller.username,
        x,
        y,
        updatedAt: now,
      });
    }
  },
});

export const addElement = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.optional(v.id('whiteboardBoards')),
    type: v.union(
      v.literal('pen'),
      v.literal('rect'),
      v.literal('circle'),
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
    storageId: v.optional(v.id('_storage')),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    await assertBoardDrawPermission(ctx, caller, args.boardId);

    const now = Date.now();
    if (args.boardId) {
      await ctx.db.patch(args.boardId, { updatedAt: now });
    }

    return await ctx.db.insert('whiteboardElements', {
      boardId: args.boardId,
      type: args.type,
      points: args.points,
      x: args.x,
      y: args.y,
      width: args.width,
      height: args.height,
      color: args.color,
      strokeWidth: args.strokeWidth,
      text: args.text,
      storageId: args.storageId,
      createdBy: caller._id,
      createdByName: caller.username,
      createdAt: now,
    });
  },
});

export const updateElement = mutation({
  args: {
    sessionToken: v.string(),
    elementId: v.id('whiteboardElements'),
    x: v.optional(v.number()),
    y: v.optional(v.number()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    text: v.optional(v.string()),
    points: v.optional(v.array(v.object({ x: v.number(), y: v.number() }))),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    const el = await ctx.db.get(args.elementId);
    if (!el) throw new Error('Element not found.');

    await assertBoardDrawPermission(ctx, caller, el.boardId);

    if (el.boardId) {
      await ctx.db.patch(el.boardId, { updatedAt: Date.now() });
    }

    await ctx.db.patch(args.elementId, {
      ...(args.x !== undefined ? { x: args.x } : {}),
      ...(args.y !== undefined ? { y: args.y } : {}),
      ...(args.width !== undefined ? { width: args.width } : {}),
      ...(args.height !== undefined ? { height: args.height } : {}),
      ...(args.text !== undefined ? { text: args.text } : {}),
      ...(args.points !== undefined ? { points: args.points } : {}),
    });
  },
});

export const deleteElement = mutation({
  args: {
    sessionToken: v.string(),
    elementId: v.id('whiteboardElements'),
  },
  handler: async (ctx, { sessionToken, elementId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const el = await ctx.db.get(elementId);
    if (!el) return;

    await assertBoardDrawPermission(ctx, caller, el.boardId);

    const canDelete =
      caller.role === 'owner' ||
      caller.role === 'developer' ||
      el.createdBy === caller._id;

    if (!canDelete) {
      throw new Error('You do not have permission to erase this element.');
    }
    if (el.storageId) {
      await ctx.storage.delete(el.storageId);
    }
    await ctx.db.delete(elementId);
  },
});

export const clearBoard = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.optional(v.id('whiteboardBoards')),
  },
  handler: async (ctx, { sessionToken, boardId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);

    if (boardId) {
      const board = await ctx.db.get(boardId);
      if (!board) return;
      if (board.ownerId !== caller._id && caller.role !== 'owner') {
        throw new Error('Only the board owner or admin can clear this board.');
      }
      const elements = await ctx.db
        .query('whiteboardElements')
        .withIndex('by_boardId', (q) => q.eq('boardId', boardId))
        .collect();
      for (const el of elements) {
        await ctx.db.delete(el._id);
      }
      return;
    }

    if (caller.role !== 'owner' && caller.role !== 'developer') {
      throw new Error('Only owners and developers can clear the team whiteboard.');
    }
    const elements = await ctx.db.query('whiteboardElements').collect();
    for (const el of elements) {
      if (el.boardId === undefined) {
        await ctx.db.delete(el._id);
      }
    }
  },
});

export const addPin = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.optional(v.id('whiteboardBoards')),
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
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    const title = args.title.trim();
    if (!title) throw new Error('Pin title is required.');

    const now = Date.now();
    return await ctx.db.insert('whiteboardPins', {
      boardId: args.boardId,
      x: args.x,
      y: args.y,
      title,
      note: args.note.trim(),
      color: args.color,
      createdBy: caller._id,
      createdByName: caller.username,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updatePin = mutation({
  args: {
    sessionToken: v.string(),
    pinId: v.id('whiteboardPins'),
    x: v.optional(v.number()),
    y: v.optional(v.number()),
    title: v.optional(v.string()),
    note: v.optional(v.string()),
    color: v.optional(
      v.union(
        v.literal('amber'),
        v.literal('red'),
        v.literal('blue'),
        v.literal('emerald')
      )
    ),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    const pin = await ctx.db.get(args.pinId);
    if (!pin) throw new Error('Pin not found.');

    const canEdit =
      caller.role === 'owner' ||
      caller.role === 'developer' ||
      pin.createdBy === caller._id;
    if (!canEdit) {
      throw new Error('You do not have permission to update this pin.');
    }

    await ctx.db.patch(args.pinId, {
      ...(args.x !== undefined ? { x: args.x } : {}),
      ...(args.y !== undefined ? { y: args.y } : {}),
      ...(args.title !== undefined ? { title: args.title.trim() } : {}),
      ...(args.note !== undefined ? { note: args.note.trim() } : {}),
      ...(args.color !== undefined ? { color: args.color } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const deletePin = mutation({
  args: {
    sessionToken: v.string(),
    pinId: v.id('whiteboardPins'),
  },
  handler: async (ctx, { sessionToken, pinId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const pin = await ctx.db.get(pinId);
    if (!pin) return;

    const canDelete =
      caller.role === 'owner' ||
      caller.role === 'developer' ||
      pin.createdBy === caller._id;
    if (!canDelete) {
      throw new Error('You do not have permission to delete this pin.');
    }
    await ctx.db.delete(pinId);
  },
});
