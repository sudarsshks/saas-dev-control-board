import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireSessionProfile } from './auth';

export const getWhiteboard = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    await requireSessionProfile(ctx, sessionToken);

    const elements = await ctx.db
      .query('whiteboardElements')
      .withIndex('by_createdAt')
      .order('asc')
      .collect();

    const pins = await ctx.db
      .query('whiteboardPins')
      .withIndex('by_createdAt')
      .order('asc')
      .collect();

    return {
      elements: elements.map((el) => ({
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
        createdBy: el.createdBy,
        createdByName: el.createdByName,
        createdAt: el.createdAt,
      })),
      pins: pins.map((pin) => ({
        id: pin._id,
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
    };
  },
});

export const addElement = mutation({
  args: {
    sessionToken: v.string(),
    type: v.union(
      v.literal('pen'),
      v.literal('rect'),
      v.literal('circle'),
      v.literal('arrow'),
      v.literal('text')
    ),
    points: v.optional(v.array(v.object({ x: v.number(), y: v.number() }))),
    x: v.number(),
    y: v.number(),
    width: v.number(),
    height: v.number(),
    color: v.string(),
    strokeWidth: v.number(),
    text: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireSessionProfile(ctx, args.sessionToken);
    return await ctx.db.insert('whiteboardElements', {
      type: args.type,
      points: args.points,
      x: args.x,
      y: args.y,
      width: args.width,
      height: args.height,
      color: args.color,
      strokeWidth: args.strokeWidth,
      text: args.text,
      createdBy: caller._id,
      createdByName: caller.username,
      createdAt: Date.now(),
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

    const canDelete =
      caller.role === 'owner' ||
      caller.role === 'developer' ||
      el.createdBy === caller._id;

    if (!canDelete) {
      throw new Error('You do not have permission to erase this element.');
    }
    await ctx.db.delete(elementId);
  },
});

export const clearBoard = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner' && caller.role !== 'developer') {
      throw new Error('Only owners and developers can clear the entire whiteboard.');
    }
    const elements = await ctx.db.query('whiteboardElements').collect();
    for (const el of elements) {
      await ctx.db.delete(el._id);
    }
  },
});

export const addPin = mutation({
  args: {
    sessionToken: v.string(),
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
