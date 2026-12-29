import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { paperTypeValidator } from './schema';
import { requireSessionProfile } from './auth';
import { notifyMentions } from './board';
import { canAccessProject, getDefaultProject } from './projects';

async function resolveBoardKey(
  ctx: QueryCtx | MutationCtx,
  boardId?: Id<'whiteboardBoards'>,
  projectId?: Id<'projects'>
): Promise<string> {
  if (boardId) return String(boardId);
  if (!projectId) return 'team';
  const defaultProj = await getDefaultProject(ctx);
  if (defaultProj && defaultProj._id === projectId) return 'team';
  return `team:${projectId}`;
}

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
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
  },
  handler: async (ctx, { sessionToken, projectId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const defaultProj = await getDefaultProject(ctx);
    if (projectId) {
      const proj = await ctx.db.get(projectId);
      if (!proj || !canAccessProject(proj, caller)) {
        throw new Error('Project not found or access denied.');
      }
    }
    const isDefault = !projectId || defaultProj?._id === projectId;
    const boards = await ctx.db.query('whiteboardBoards').collect();
    return boards
      .filter((b) =>
        isDefault
          ? !projectId || b.projectId === projectId || b.projectId === undefined
          : b.projectId === projectId
      )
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
    projectId: v.optional(v.id('projects')),
    title: v.string(),
    kind: v.optional(v.union(v.literal('team'), v.literal('personal'))),
    allowOthersEdit: v.optional(v.boolean()),
  },
  handler: async (ctx, { sessionToken, projectId, title, kind, allowOthersEdit }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (projectId) {
      const proj = await ctx.db.get(projectId);
      if (!proj || !canAccessProject(proj, caller)) {
        throw new Error('Project not found or access denied.');
      }
    }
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
      ...(projectId ? { projectId } : {}),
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

    const pages = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', String(boardId)))
      .collect();
    for (const p of pages) {
      await ctx.db.delete(p._id);
    }

    await ctx.db.delete(boardId);
  },
});

export const addPage = mutation({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
    boardId: v.optional(v.id('whiteboardBoards')),
    paperType: paperTypeValidator,
    title: v.optional(v.string()),
  },
  handler: async (ctx, { sessionToken, projectId, boardId, paperType, title }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    await assertBoardDrawPermission(ctx, caller, boardId);

    const boardKey = await resolveBoardKey(ctx, boardId, projectId);
    const existingPages = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
      .collect();

    const now = Date.now();
    // If no Page 1 record exists yet, materialize Page 1 so existing drawings stay on Page 1
    if (existingPages.length === 0) {
      await ctx.db.insert('whiteboardPages', {
        boardKey,
        pageNumber: 1,
        title: 'Page 1',
        paperType: 'dot',
        createdBy: caller._id,
        createdAt: now - 1,
      });
    }

    const nextNumber =
      existingPages.length === 0
        ? 2
        : Math.max(...existingPages.map((p) => p.pageNumber)) + 1;

    const pageId = await ctx.db.insert('whiteboardPages', {
      boardKey,
      pageNumber: nextNumber,
      title: title?.trim() || `Page ${nextNumber}`,
      paperType,
      createdBy: caller._id,
      createdAt: now,
    });

    if (boardId) {
      await ctx.db.patch(boardId, { updatedAt: now });
    }
    return pageId;
  },
});

export const updatePagePaperType = mutation({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
    boardId: v.optional(v.id('whiteboardBoards')),
    pageId: v.optional(v.id('whiteboardPages')),
    paperType: paperTypeValidator,
  },
  handler: async (ctx, { sessionToken, projectId, boardId, pageId, paperType }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    await assertBoardDrawPermission(ctx, caller, boardId);

    if (pageId) {
      await ctx.db.patch(pageId, { paperType });
      return pageId;
    }

    const boardKey = await resolveBoardKey(ctx, boardId, projectId);
    const existingFirst = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
      .first();

    if (existingFirst) {
      await ctx.db.patch(existingFirst._id, { paperType });
      return existingFirst._id;
    }

    return await ctx.db.insert('whiteboardPages', {
      boardKey,
      pageNumber: 1,
      title: 'Page 1',
      paperType,
      createdBy: caller._id,
      createdAt: Date.now(),
    });
  },
});

export const renamePage = mutation({
  args: {
    sessionToken: v.string(),
    boardId: v.optional(v.id('whiteboardBoards')),
    pageId: v.optional(v.id('whiteboardPages')),
    title: v.string(),
  },
  handler: async (ctx, { sessionToken, boardId, pageId, title }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    await assertBoardDrawPermission(ctx, caller, boardId);

    const trimmed = title.trim();
    if (!trimmed || trimmed.length > 60) {
      throw new Error('Page title must be between 1 and 60 characters.');
    }

    if (pageId) {
      await ctx.db.patch(pageId, { title: trimmed });
      return pageId;
    }

    const boardKey = boardId ? String(boardId) : 'team';
    const existingFirst = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
      .first();

    if (existingFirst) {
      await ctx.db.patch(existingFirst._id, { title: trimmed });
      return existingFirst._id;
    }

    return await ctx.db.insert('whiteboardPages', {
      boardKey,
      pageNumber: 1,
      title: trimmed,
      paperType: 'dot',
      createdBy: caller._id,
      createdAt: Date.now(),
    });
  },
});

export const deletePage = mutation({
  args: {
    sessionToken: v.string(),
    pageId: v.id('whiteboardPages'),
  },
  handler: async (ctx, { sessionToken, pageId }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const page = await ctx.db.get(pageId);
    if (!page) return;

    const boardId =
      page.boardKey === 'team' ? undefined : (page.boardKey as Id<'whiteboardBoards'>);
    await assertBoardDrawPermission(ctx, caller, boardId);

    const siblingPages = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', page.boardKey))
      .collect();
    if (siblingPages.length <= 1) {
      throw new Error('Cannot delete the only remaining page.');
    }

    const elements = await ctx.db
      .query('whiteboardElements')
      .withIndex('by_pageId', (q) => q.eq('pageId', pageId))
      .collect();
    for (const el of elements) {
      if (el.storageId) {
        await ctx.storage.delete(el.storageId);
      }
      await ctx.db.delete(el._id);
    }

    const pins = await ctx.db
      .query('whiteboardPins')
      .withIndex('by_pageId', (q) => q.eq('pageId', pageId))
      .collect();
    for (const p of pins) {
      await ctx.db.delete(p._id);
    }

    await ctx.db.delete(pageId);
  },
});

export const getWhiteboard = query({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
    boardId: v.optional(v.id('whiteboardBoards')),
    pageId: v.optional(v.id('whiteboardPages')),
  },
  handler: async (ctx, { sessionToken, projectId, boardId, pageId }) => {
    await requireSessionProfile(ctx, sessionToken);

    const boardKey = await resolveBoardKey(ctx, boardId, projectId);
    const allowLegacyUntagged = boardId !== undefined || boardKey === 'team';
    const rawPages = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
      .collect();
    const sortedPages = rawPages.sort((a, b) => a.pageNumber - b.pageNumber);

    const activePage = pageId
      ? sortedPages.find((p) => p._id === pageId) ?? sortedPages[0]
      : sortedPages[0];
    const isFirstPage =
      !activePage || (sortedPages.length > 0 && activePage._id === sortedPages[0]._id);

    const boardElements = boardId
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

    const elements = boardElements.filter((el) => {
      if (!activePage) return allowLegacyUntagged && el.pageId === undefined;
      if (isFirstPage) {
        return el.pageId === activePage._id || (allowLegacyUntagged && el.pageId === undefined);
      }
      return el.pageId === activePage._id;
    });

    const boardPins = boardId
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

    const pins = boardPins.filter((p) => {
      if (!activePage) return allowLegacyUntagged && p.pageId === undefined;
      if (isFirstPage) {
        return p.pageId === activePage._id || (allowLegacyUntagged && p.pageId === undefined);
      }
      return p.pageId === activePage._id;
    });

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
          pageId: el.pageId ?? null,
          type: el.type,
          points: el.points ?? [],
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
          color: el.color,
          strokeWidth: el.strokeWidth,
          text: el.text ?? '',
          fontFamily: el.fontFamily ?? 'Inter, system-ui, sans-serif',
          fontBold: el.fontBold ?? true,
          fontItalic: el.fontItalic ?? false,
          fontUnderline: el.fontUnderline ?? false,
          imageUrl: el.storageId ? await ctx.storage.getUrl(el.storageId) : null,
          createdBy: el.createdBy,
          createdByName: el.createdByName,
          createdAt: el.createdAt,
        }))
    );

    return {
      pages:
        sortedPages.length > 0
          ? sortedPages.map((pg) => ({
              id: pg._id,
              pageNumber: pg.pageNumber,
              title: pg.title,
              paperType: pg.paperType,
            }))
          : [
              {
                id: null,
                pageNumber: 1,
                title: 'Page 1',
                paperType: 'dot' as const,
              },
            ],
      activePaperType: activePage?.paperType ?? ('dot' as const),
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

export const getAllBoardPagesData = query({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
    boardId: v.optional(v.id('whiteboardBoards')),
  },
  handler: async (ctx, { sessionToken, projectId, boardId }) => {
    await requireSessionProfile(ctx, sessionToken);

    const boardKey = await resolveBoardKey(ctx, boardId, projectId);
    const rawPages = await ctx.db
      .query('whiteboardPages')
      .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
      .collect();
    const sortedPages = rawPages.sort((a, b) => a.pageNumber - b.pageNumber);

    const boardElements = boardId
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

    const pagesList =
      sortedPages.length > 0
        ? sortedPages.map((pg) => ({
            id: pg._id as string | null,
            pageNumber: pg.pageNumber,
            title: pg.title,
            paperType: pg.paperType,
          }))
        : [{ id: null as string | null, pageNumber: 1, title: 'Page 1', paperType: 'dot' as const }];

    const resultPages = await Promise.all(
      pagesList.map(async (pg, idx) => {
        const els = boardElements
          .filter((el) => {
            if (pg.id === null) return el.pageId === undefined;
            if (idx === 0) return el.pageId === pg.id || el.pageId === undefined;
            return el.pageId === pg.id;
          })
          .sort((a, b) => a.createdAt - b.createdAt);

        const resolved = await Promise.all(
          els.map(async (el) => ({
            id: el._id,
            type: el.type,
            points: el.points ?? [],
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            color: el.color,
            strokeWidth: el.strokeWidth,
            text: el.text ?? '',
            fontFamily: el.fontFamily ?? 'Inter, system-ui, sans-serif',
            fontBold: el.fontBold ?? true,
            fontItalic: el.fontItalic ?? false,
            fontUnderline: el.fontUnderline ?? false,
            imageUrl: el.storageId ? await ctx.storage.getUrl(el.storageId) : null,
          }))
        );

        return {
          ...pg,
          elements: resolved,
        };
      })
    );

    return resultPages;
  },
});

export const updateCursor = mutation({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
    boardId: v.optional(v.id('whiteboardBoards')),
    x: v.number(),
    y: v.number(),
  },
  handler: async (ctx, { sessionToken, projectId, boardId, x, y }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const boardKey = await resolveBoardKey(ctx, boardId, projectId);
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
    projectId: v.optional(v.id('projects')),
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
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    await assertBoardDrawPermission(ctx, caller, args.boardId);

    if (args.type === 'image') {
      if (!args.storageId) throw new Error('Image file is required.');
      const meta = await ctx.db.system.get(args.storageId);
      if (!meta || !(meta.contentType ?? '').startsWith('image/') || meta.size > 10 * 1024 * 1024) {
        if (meta) await ctx.storage.delete(args.storageId);
        throw new Error('Whiteboard images must be valid image files under 10 MB.');
      }
    }

    const now = Date.now();
    if (args.boardId) {
      await ctx.db.patch(args.boardId, { updatedAt: now });
    }

    let resolvedPageId = args.pageId;
    if (!resolvedPageId && !args.boardId && args.projectId) {
      const boardKey = await resolveBoardKey(ctx, undefined, args.projectId);
      if (boardKey !== 'team') {
        const existingPage = await ctx.db
          .query('whiteboardPages')
          .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
          .first();
        resolvedPageId =
          existingPage?._id ??
          (await ctx.db.insert('whiteboardPages', {
            boardKey,
            pageNumber: 1,
            title: 'Page 1',
            paperType: 'dot',
            createdBy: caller._id,
            createdAt: now,
          }));
      }
    }

    return await ctx.db.insert('whiteboardElements', {
      boardId: args.boardId,
      pageId: resolvedPageId,
      type: args.type,
      points: args.points,
      x: args.x,
      y: args.y,
      width: args.width,
      height: args.height,
      color: args.color,
      strokeWidth: args.strokeWidth,
      text: args.text,
      fontFamily: args.fontFamily,
      fontBold: args.fontBold,
      fontItalic: args.fontItalic,
      fontUnderline: args.fontUnderline,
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
    color: v.optional(v.string()),
    text: v.optional(v.string()),
    fontFamily: v.optional(v.string()),
    fontBold: v.optional(v.boolean()),
    fontItalic: v.optional(v.boolean()),
    fontUnderline: v.optional(v.boolean()),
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
      ...(args.color !== undefined ? { color: args.color } : {}),
      ...(args.text !== undefined ? { text: args.text } : {}),
      ...(args.fontFamily !== undefined ? { fontFamily: args.fontFamily } : {}),
      ...(args.fontBold !== undefined ? { fontBold: args.fontBold } : {}),
      ...(args.fontItalic !== undefined ? { fontItalic: args.fontItalic } : {}),
      ...(args.fontUnderline !== undefined ? { fontUnderline: args.fontUnderline } : {}),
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
    projectId: v.optional(v.id('projects')),
    boardId: v.optional(v.id('whiteboardBoards')),
    pageId: v.optional(v.id('whiteboardPages')),
  },
  handler: async (ctx, { sessionToken, projectId, boardId, pageId }) => {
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
        if (!pageId || el.pageId === pageId || el.pageId === undefined) {
          if (el.storageId) {
            await ctx.storage.delete(el.storageId);
          }
          await ctx.db.delete(el._id);
        }
      }
      return;
    }

    if (caller.role !== 'owner' && caller.role !== 'developer') {
      throw new Error('Only owners and developers can clear the team whiteboard.');
    }
    const boardKey = await resolveBoardKey(ctx, undefined, projectId);
    const elements = await ctx.db.query('whiteboardElements').collect();
    for (const el of elements) {
      const matchesPage = pageId
        ? el.pageId === pageId || (boardKey === 'team' && el.pageId === undefined)
        : boardKey === 'team' && el.pageId === undefined;
      if (el.boardId === undefined && matchesPage) {
        if (el.storageId) {
          await ctx.storage.delete(el.storageId);
        }
        await ctx.db.delete(el._id);
      }
    }
  },
});

export const addPin = mutation({
  args: {
    sessionToken: v.string(),
    projectId: v.optional(v.id('projects')),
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
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    const title = args.title.trim();
    if (!title) throw new Error('Pin title is required.');

    const now = Date.now();
    let resolvedPageId = args.pageId;
    if (!resolvedPageId && !args.boardId && args.projectId) {
      const boardKey = await resolveBoardKey(ctx, undefined, args.projectId);
      if (boardKey !== 'team') {
        const existingPage = await ctx.db
          .query('whiteboardPages')
          .withIndex('by_boardKey', (q) => q.eq('boardKey', boardKey))
          .first();
        resolvedPageId =
          existingPage?._id ??
          (await ctx.db.insert('whiteboardPages', {
            boardKey,
            pageNumber: 1,
            title: 'Page 1',
            paperType: 'dot',
            createdBy: caller._id,
            createdAt: now,
          }));
      }
    }

    const pinId = await ctx.db.insert('whiteboardPins', {
      boardId: args.boardId,
      pageId: resolvedPageId,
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

    if (args.note.trim()) {
      await notifyMentions(
        ctx,
        caller,
        args.note,
        'Mentioned in whiteboard pin',
        `whiteboard pin "${title}"`
      );
    }

    return pinId;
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

    if (args.note !== undefined && args.note.trim() !== pin.note) {
      await notifyMentions(
        ctx,
        caller,
        args.note,
        'Mentioned in whiteboard pin',
        `whiteboard pin "${args.title?.trim() ?? pin.title}"`
      );
    }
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
