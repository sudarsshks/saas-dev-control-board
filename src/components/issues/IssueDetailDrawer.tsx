import React, { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  FileText,
  History,
  MessageSquare,
  Paperclip,
  Reply,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ACTION_LABELS,
  ALL_CATEGORIES,
  ALL_PRIORITIES,
  ALL_STATUSES,
  CATEGORY_META,
  PRIORITY_META,
  STATUS_META,
} from '@/lib/constants';
import {
  canChangeWorkflowOrPriority,
  canDeleteOrRestoreIssue,
  canEditIssue,
  canRemoveAttachment,
} from '@/lib/permissions';
import {
  cn,
  formatDateTime,
  formatFileSize,
  formatRelativeTime,
  isImageMime,
} from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { CategoryBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { MentionTextarea } from '@/components/ui/MentionTextarea';
import type {
  Issue,
  IssueAttachment,
  IssueCategory,
  IssueComment,
  IssuePriority,
  IssueStatus,
} from '@/types/database';

interface IssueDetailDrawerProps {
  issueId: string | null;
  onClose: () => void;
}

export function IssueDetailDrawer({ issueId, onClose }: IssueDetailDrawerProps) {
  const { profile } = useAuth();
  const {
    issues,
    profiles,
    activityLogs,
    updateIssue,
    softDeleteIssue,
    restoreIssue,
    fetchComments,
    addComment,
    fetchAttachments,
    uploadAttachment,
    removeAttachment,
    getAttachmentUrl,
    getProfileById,
  } = useBoard();

  const issue: Issue | undefined = issueId
    ? issues.find((i) => i.id === issueId)
    : undefined;

  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [comments, setComments] = useState<IssueComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    username: string;
    snippet: string;
  } | null>(null);
  const [attachments, setAttachments] = useState<IssueAttachment[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!issue) return;
    setTitleDraft(issue.title);
    setDescDraft(issue.description);
    setEditing(false);
    setConfirmDelete(false);
    setReplyingTo(null);
    setActionError(null);

    let active = true;
    Promise.all([fetchComments(issue.id), fetchAttachments(issue.id)])
      .then(async ([loadedComments, loadedAttachments]) => {
        if (!active) return;
        const sortedComments = [...loadedComments].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setComments(sortedComments);
        setAttachments(loadedAttachments);

        const urls: Record<string, string> = {};
        for (const att of loadedAttachments) {
          const url = await getAttachmentUrl(att.file_path);
          if (url) urls[att.id] = url;
        }
        if (active) setSignedUrls(urls);
      })
      .catch((err) => {
        if (active) setActionError(err instanceof Error ? err.message : 'Failed to load details');
      });

    return () => {
      active = false;
    };
  }, [issue?.id, fetchComments, fetchAttachments, getAttachmentUrl]);

  if (!issueId || !issue) return null;

  const canEdit = canEditIssue(profile, issue);
  const canWorkflow = canChangeWorkflowOrPriority(profile, issue);
  const canDelete = canDeleteOrRestoreIssue(profile);
  const creator = getProfileById(issue.created_by);
  const issueLogs = activityLogs.filter((log) => log.issue_id === issue.id);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      await updateIssue(issue.id, {
        title: titleDraft.trim(),
        description: descDraft.trim(),
      });
      setEditing(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update issue');
    }
  };

  const handleFieldChange = async (patch: Partial<Issue>) => {
    setActionError(null);
    try {
      await updateIssue(issue.id, patch);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Permission denied or update failed');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setActionError(null);
    try {
      const created = await addComment(issue.id, newComment, replyingTo?.id);
      setComments((prev) => [created, ...prev]);
      setNewComment('');
      setReplyingTo(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to post comment');
    }
  };

  const handleUploadFileList = async (selected: File[]) => {
    if (selected.length === 0) return;
    setUploading(true);
    setActionError(null);
    try {
      for (const file of selected) {
        const uploaded = await uploadAttachment(issue.id, file);
        setAttachments((prev) => [uploaded, ...prev]);
        const url = await getAttachmentUrl(uploaded.file_path);
        if (url) {
          setSignedUrls((prev) => ({ ...prev, [uploaded.id]: url }));
        }
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    await handleUploadFileList(selected);
  };

  const handleRemoveAttachment = async (att: IssueAttachment) => {
    setActionError(null);
    try {
      await removeAttachment(att);
      setAttachments((prev) => prev.filter((a) => a.id !== att.id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove attachment');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <PriorityBadge priority={issue.priority} />
            <CategoryBadge category={issue.category} />
            <StatusBadge status={issue.status} />
            {issue.deleted_at && (
              <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-xs font-medium">
                Deleted
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close detail panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {actionError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {actionError}
            </div>
          )}

          {/* Title & Description */}
          {editing ? (
            <form onSubmit={handleSaveDetails} className="space-y-3">
              <input
                type="text"
                required
                minLength={2}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                className="w-full px-3 py-2 text-base font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <MentionTextarea
                rows={4}
                value={descDraft}
                onChange={setDescDraft}
                profiles={profiles}
                dropdownPosition="bottom"
                placeholder="Add description (type @ to mention a teammate)..."
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setTitleDraft(issue.title);
                    setDescDraft(issue.description);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-900 leading-snug">
                  {issue.title}
                </h2>
                {canEdit && !issue.deleted_at && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 shrink-0"
                  >
                    Edit
                  </button>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">
                {issue.description || 'No description provided.'}
              </p>
            </div>
          )}

          {/* Metadata & Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Workflow Status
              </label>
              <select
                aria-label="Workflow Status"
                disabled={!canWorkflow || Boolean(issue.deleted_at)}
                value={issue.status}
                onChange={(e) => handleFieldChange({ status: e.target.value as IssueStatus })}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg disabled:opacity-60"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Priority Level
              </label>
              <select
                aria-label="Priority Level"
                disabled={!canWorkflow || Boolean(issue.deleted_at)}
                value={issue.priority}
                onChange={(e) => handleFieldChange({ priority: e.target.value as IssuePriority })}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg disabled:opacity-60"
              >
                {ALL_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_META[p].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Category
              </label>
              <select
                aria-label="Category"
                disabled={!canWorkflow || Boolean(issue.deleted_at)}
                value={issue.category}
                onChange={(e) => handleFieldChange({ category: e.target.value as IssueCategory })}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg disabled:opacity-60"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Assigned To
              </label>
              <select
                aria-label="Assigned To"
                disabled={!canWorkflow || Boolean(issue.deleted_at)}
                value={issue.assigned_to ?? ''}
                onChange={(e) => handleFieldChange({ assigned_to: e.target.value || null })}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg disabled:opacity-60"
              >
                <option value="">Unassigned</option>
                {profiles
                  .filter((p) => p.is_active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username} ({p.role})
                    </option>
                  ))}
              </select>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Reported by <strong className="text-slate-700">{creator?.username ?? 'Unknown'}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Created {formatDateTime(issue.created_at)} · Updated {formatRelativeTime(issue.updated_at)}
              </span>
            </div>
          </div>

          {/* Attachments */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Paperclip className="h-4 w-4 text-slate-500" />
                Attachments ({attachments.length})
              </h3>
              {!issue.deleted_at && (
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
                  <input
                    type="file"
                    multiple
                    disabled={uploading}
                    accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.txt"
                    onChange={handleUploadFiles}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {attachments.length === 0 ? (
              <p className="text-xs text-slate-400">No screenshots or documents attached.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {attachments.map((att) => {
                  const uploader = getProfileById(att.uploaded_by);
                  const url = att.url ?? signedUrls[att.id];
                  const isImage = isImageMime(att.file_type, att.file_name);

                  return (
                    <div
                      key={att.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 flex flex-col gap-2"
                    >
                      {isImage && url && (
                        <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md bg-white border border-slate-200">
                          <img
                            src={url}
                            alt={att.file_name}
                            className="w-full h-32 object-cover hover:opacity-90 transition-opacity"
                          />
                        </a>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 truncate">
                            {!isImage && <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                            <span className="truncate">{att.file_name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {formatFileSize(att.file_size)} · {uploader?.username ?? 'Unknown'} ·{' '}
                            {formatRelativeTime(att.created_at)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {url && (
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              download={att.file_name}
                              className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
                              title="Download"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {canRemoveAttachment(profile, att.uploaded_by) && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(att)}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                              title="Remove attachment"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Comments */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-slate-500" />
              Comments ({comments.length})
            </h3>

            {!issue.deleted_at && (
              <div className="space-y-1.5">
                {replyingTo && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600">
                    <span className="truncate">
                      Replying to <strong className="text-slate-900">{replyingTo.username}</strong>:{' '}
                      <span className="italic">"{replyingTo.snippet}"</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="text-slate-400 hover:text-slate-700 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <form onSubmit={handleAddComment} className="flex items-stretch gap-2">
                  <MentionTextarea
                    rows={2}
                    value={newComment}
                    onChange={setNewComment}
                    profiles={profiles}
                    dropdownPosition="bottom"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (newComment.trim()) {
                          handleAddComment(e as unknown as React.FormEvent);
                        }
                      }
                    }}
                    onPaste={async (e) => {
                      const items = Array.from(e.clipboardData?.items ?? []);
                      const imageFiles = items
                        .filter((it) => it.type.startsWith('image/'))
                        .map((it) => it.getAsFile())
                        .filter((f): f is File => Boolean(f));
                      if (imageFiles.length > 0) {
                        e.preventDefault();
                        await handleUploadFileList(imageFiles);
                      }
                    }}
                    placeholder="Write or paste a comment, @mention someone, or paste screenshot (Ctrl+V)..."
                    className="resize-y block"
                  />
                  <button
                    type="submit"
                    disabled={!newComment.trim() || uploading}
                    className="px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{uploading ? 'Uploading...' : 'Post'}</span>
                  </button>
                </form>
              </div>
            )}

            <div className="space-y-2.5">
              {comments.map((c, idx) => {
                const author = getProfileById(c.user_id);
                const parentComment = c.parent_id
                  ? comments.find((p) => p.id === c.parent_id)
                  : undefined;
                const parentAuthor = parentComment
                  ? getProfileById(parentComment.user_id)
                  : undefined;
                const isLatest = idx === 0;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      'p-3 rounded-lg border text-sm transition-colors',
                      isLatest
                        ? 'bg-blue-50/40 border-blue-300/80'
                        : 'bg-slate-50 border-slate-200/80'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-900 text-xs">
                          {author?.username ?? 'Team Member'}
                        </span>
                        {isLatest && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-700 text-[10px] font-medium">
                            Latest
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!issue.deleted_at && (
                          <button
                            type="button"
                            onClick={() =>
                              setReplyingTo({
                                id: c.id,
                                username: author?.username ?? 'Team Member',
                                snippet: c.comment.slice(0, 70),
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                          >
                            <Reply className="h-3 w-3" />
                            <span>Reply</span>
                          </button>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatRelativeTime(c.created_at)}
                        </span>
                      </div>
                    </div>

                    {parentComment && (
                      <div className="mb-1.5 pl-2.5 border-l-2 border-slate-300 text-[11px] text-slate-500 line-clamp-1">
                        <strong className="text-slate-700">
                          {parentAuthor?.username ?? 'Team Member'}:
                        </strong>{' '}
                        {parentComment.comment}
                      </div>
                    )}

                    <p className="text-slate-700 text-xs sm:text-sm whitespace-pre-wrap">
                      {c.comment}
                    </p>
                  </div>
                );
              })}
              {comments.length === 0 && (
                <p className="text-xs text-slate-400">No comments yet. Start the discussion.</p>
              )}
            </div>
          </section>

          {/* Activity Timeline */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <History className="h-4 w-4 text-slate-500" />
              Activity Timeline ({issueLogs.length})
            </h3>
            <div className="space-y-2 border-l-2 border-slate-200 pl-3.5">
              {issueLogs.map((log) => (
                <div key={log.id} className="text-xs text-slate-600">
                  <span className="font-medium text-slate-900">{log.username_snapshot}</span>{' '}
                  <span>{ACTION_LABELS[log.action_type]}</span>
                  {log.old_value && log.new_value && (
                    <span>
                      {' '}
                      (<span className="line-through text-slate-400">{log.old_value}</span> →{' '}
                      <strong className="text-slate-800">{log.new_value}</strong>)
                    </span>
                  )}
                  {!log.old_value && log.new_value && (
                    <span>
                      {' '}
                      <strong className="text-slate-800">{log.new_value}</strong>
                    </span>
                  )}
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {formatDateTime(log.created_at)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer: Delete / Restore (Owner only) */}
        {canDelete && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
            {issue.deleted_at ? (
              <button
                type="button"
                onClick={async () => {
                  await restoreIssue(issue.id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore Issue</span>
              </button>
            ) : confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-red-700 font-medium">Confirm soft delete?</span>
                <button
                  type="button"
                  onClick={async () => {
                    await softDeleteIssue(issue.id);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
                >
                  Yes, Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Issue</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
