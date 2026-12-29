import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  FolderKanban,
  Globe,
  Lock,
  Pencil,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { Project, ProjectVisibility } from '@/types/database';

const PROJECT_COLORS = ['#0f172a', '#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626'];

interface ProjectsHubPageProps {
  onSelectProject: (projectId: string) => void;
}

export function ProjectsHubPage({ onSelectProject }: ProjectsHubPageProps) {
  const { profile } = useAuth();
  const { projects, profiles, createProject, updateProject } = useBoard();
  const canManageProjects = profile?.role === 'owner' || profile?.role === 'developer';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#2563eb');
  const [visibility, setVisibility] = useState<ProjectVisibility>('team');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingProject(null);
    setName('');
    setDescription('');
    setColor('#2563eb');
    setVisibility('team');
    setMemberIds(profile ? [profile.id] : []);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (e: React.MouseEvent, project: Project) => {
    e.stopPropagation();
    setEditingProject(project);
    setName(project.name);
    setDescription(project.description);
    setColor(project.color);
    setVisibility(project.visibility);
    setMemberIds(project.member_ids);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const toggleMember = (id: string) => {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (editingProject) {
        await updateProject(editingProject.id, {
          name,
          description,
          color,
          visibility,
          memberIds: visibility === 'private' ? memberIds : [],
        });
        setModalOpen(false);
      } else {
        const createdId = await createProject({
          name,
          description,
          color,
          visibility,
          memberIds: visibility === 'private' ? memberIds : [],
        });
        setModalOpen(false);
        onSelectProject(createdId);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save project');
    } finally {
      setSubmitting(false);
    }
  };

  const activeProfiles = profiles.filter((p) => p.is_active);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-900 flex items-center justify-center p-1.5">
            <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
              <polygon points="32,6 47,32 17,32" fill="#facc15" />
              <polygon points="17,32 32,58 2,58" fill="#facc15" />
              <polygon points="47,32 62,58 32,58" fill="#facc15" />
            </svg>
          </div>
          <span className="text-base font-semibold text-slate-900">WhiteSpace</span>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>
            Signed in as <strong className="text-slate-800">{profile?.username}</strong> (
            {profile?.role})
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Select a Project</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Choose a workspace to open its Kanban board, issues, and design whiteboards.
            </p>
          </div>

          {canManageProjects && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((proj) => (
            <div
              key={proj.id}
              onClick={() => onSelectProject(proj.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProject(proj.id);
                }
              }}
              className="group bg-white rounded-xl border border-slate-200 hover:border-slate-400 hover:shadow-md transition-all p-5 flex flex-col justify-between cursor-pointer text-left relative overflow-hidden"
            >
              <div
                className="absolute top-0 left-0 right-0 h-1"
                style={{ backgroundColor: proj.color }}
              />

              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: proj.color }}
                    >
                      <FolderKanban className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                        {proj.name}
                      </h2>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {proj.visibility === 'private' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            <Lock className="h-2.5 w-2.5" />
                            Private
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Globe className="h-2.5 w-2.5" />
                            Team
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {canManageProjects && (
                    <button
                      type="button"
                      onClick={(e) => openEditModal(e, proj)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                      title="Edit project settings & visibility"
                      aria-label={`Edit ${proj.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <p className="text-xs text-slate-500 line-clamp-2 min-h-[2rem]">
                  {proj.description || 'No description provided.'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center gap-2.5">
                  <span>
                    <strong className="text-slate-800">{proj.open_issues}</strong> open
                  </span>
                  {proj.critical_issues > 0 && (
                    <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                      <AlertTriangle className="h-3 w-3" />
                      {proj.critical_issues} critical
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-slate-400 group-hover:text-slate-800 font-medium">
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400">
                Updated {formatRelativeTime(proj.updated_at)}
              </div>
            </div>
          ))}

          {canManageProjects && (
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-xl border-2 border-dashed border-slate-300 hover:border-slate-500 hover:bg-white/70 transition-all p-5 flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-slate-800 min-h-[180px]"
            >
              <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center">
                <Plus className="h-5 w-5" />
              </div>
              <span className="text-sm font-medium">Create New Project</span>
              <span className="text-xs text-slate-400 text-center">
                Start a dedicated board &amp; whiteboard
              </span>
            </button>
          )}
        </div>
      </main>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingProject ? 'Edit Project' : 'Create New Project'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Mobile App v2"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this project for?"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Theme Color
                </label>
                <div className="flex items-center gap-2">
                  {PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={cn(
                        'h-6 w-6 rounded-full border transition-transform',
                        color === c ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : 'border-slate-300'
                      )}
                      style={{ backgroundColor: c }}
                      aria-label={`Select color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Visibility
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('team')}
                    className={cn(
                      'p-2.5 rounded-lg border text-left transition-colors',
                      visibility === 'team'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Globe className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Team</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Visible to all team members
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVisibility('private')}
                    className={cn(
                      'p-2.5 rounded-lg border text-left transition-colors',
                      visibility === 'private'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                      <span>Private</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Only invited members &amp; owners
                    </p>
                  </button>
                </div>
              </div>

              {visibility === 'private' && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                    <Users className="h-3.5 w-3.5" />
                    <span>Project Members</span>
                  </label>
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {activeProfiles.map((m) => {
                      const isOwner = m.role === 'owner' || m.id === profile?.id;
                      const checked = isOwner || memberIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isOwner}
                              onChange={() => toggleMember(m.id)}
                              className="rounded border-slate-300 accent-slate-900"
                            />
                            <span className="font-medium text-slate-800 truncate">{m.username}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 capitalize">{m.role}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium"
                >
                  {submitting
                    ? 'Saving...'
                    : editingProject
                    ? 'Save Changes'
                    : 'Create & Open Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
