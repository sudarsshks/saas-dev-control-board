import { mutation, query, type QueryCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { requireSessionProfile } from './auth';

export function canAccessProject(project: Doc<'projects'>, caller: Doc<'profiles'>): boolean {
  if (project.visibility === 'team') return true;
  if (caller.role === 'owner' || project.ownerId === caller._id) return true;
  return (project.memberIds ?? []).includes(caller._id);
}

export async function getDefaultProject(ctx: QueryCtx): Promise<Doc<'projects'> | null> {
  const all = await ctx.db.query('projects').collect();
  if (all.length === 0) return null;
  all.sort((a, b) => a.createdAt - b.createdAt);
  return all[0];
}

export const listProjects = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const allProjects = await ctx.db.query('projects').collect();
    if (allProjects.length === 0) return [];

    const sortedByCreated = [...allProjects].sort((a, b) => a.createdAt - b.createdAt);
    const defaultId = sortedByCreated[0]._id;

    const allIssues = await ctx.db.query('issues').collect();
    const activeIssues = allIssues.filter((i) => i.deletedAt === undefined);

    return allProjects
      .filter((p) => canAccessProject(p, caller))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => {
        const isDefault = p._id === defaultId;
        const projIssues = activeIssues.filter((i) =>
          isDefault ? i.projectId === p._id || i.projectId === undefined : i.projectId === p._id
        );
        const openIssues = projIssues.filter((i) => i.status !== 'done').length;
        const criticalIssues = projIssues.filter(
          (i) => i.status !== 'done' && i.priority === 'critical'
        ).length;
        return {
          id: p._id,
          name: p.name,
          description: p.description ?? '',
          color: p.color,
          visibility: p.visibility,
          member_ids: (p.memberIds ?? []) as string[],
          owner_id: p.ownerId as string,
          created_at: new Date(p.createdAt).toISOString(),
          updated_at: new Date(p.updatedAt).toISOString(),
          total_issues: projIssues.length,
          open_issues: openIssues,
          critical_issues: criticalIssues,
          is_default: isDefault,
        };
      });
  },
});

export const ensureDefaultProject = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    const existing = await ctx.db.query('projects').first();
    if (existing) return existing._id;

    const now = Date.now();
    return await ctx.db.insert('projects', {
      name: 'Main SaaS Project',
      description: 'Default collaborative development board & whiteboard',
      color: '#0f172a',
      visibility: 'team',
      ownerId: caller._id,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const createProject = mutation({
  args: {
    sessionToken: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    color: v.optional(v.string()),
    visibility: v.union(v.literal('team'), v.literal('private')),
    memberIds: v.optional(v.array(v.id('profiles'))),
  },
  handler: async (ctx, { sessionToken, name, description, color, visibility, memberIds }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner' && caller.role !== 'developer') {
      throw new Error('Only owners and developers can create projects.');
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      throw new Error('Project name must be between 2 and 80 characters.');
    }

    const now = Date.now();
    const normalizedMembers: Id<'profiles'>[] =
      visibility === 'private'
        ? Array.from(new Set<Id<'profiles'>>([caller._id, ...(memberIds ?? [])]))
        : [];

    return await ctx.db.insert('projects', {
      name: trimmedName,
      description: description?.trim() ?? '',
      color: color ?? '#2563eb',
      visibility,
      ...(visibility === 'private' ? { memberIds: normalizedMembers } : {}),
      ownerId: caller._id,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateProject = mutation({
  args: {
    sessionToken: v.string(),
    projectId: v.id('projects'),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    color: v.optional(v.string()),
    visibility: v.optional(v.union(v.literal('team'), v.literal('private'))),
    memberIds: v.optional(v.array(v.id('profiles'))),
  },
  handler: async (ctx, { sessionToken, projectId, name, description, color, visibility, memberIds }) => {
    const caller = await requireSessionProfile(ctx, sessionToken);
    if (caller.role !== 'owner' && caller.role !== 'developer') {
      throw new Error('Only owners and developers can edit projects.');
    }

    const project = await ctx.db.get(projectId);
    if (!project) throw new Error('Project not found.');
    if (!canAccessProject(project, caller)) {
      throw new Error('You do not have access to this project.');
    }

    const patch: Partial<Doc<'projects'>> = { updatedAt: Date.now() };
    if (name !== undefined) {
      const trimmed = name.trim();
      if (trimmed.length < 2 || trimmed.length > 80) {
        throw new Error('Project name must be between 2 and 80 characters.');
      }
      patch.name = trimmed;
    }
    if (description !== undefined) patch.description = description.trim();
    if (color !== undefined) patch.color = color;

    const nextVisibility = visibility ?? project.visibility;
    patch.visibility = nextVisibility;

    if (nextVisibility === 'private') {
      const baseMembers = memberIds ?? project.memberIds ?? [];
      patch.memberIds = Array.from(
        new Set<Id<'profiles'>>([project.ownerId, caller._id, ...baseMembers])
      );
    } else if (visibility === 'team') {
      patch.memberIds = [];
    }

    await ctx.db.patch(projectId, patch);
  },
});
