import { useMemo, useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import {
  ALL_PRIORITIES,
  ALL_STATUSES,
  CATEGORY_META,
  PRIORITY_META,
  STATUS_META,
} from '@/lib/constants';
import { canDeleteOrRestoreIssue } from '@/lib/permissions';
import { cn, filterAndSortIssues, formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { FilterBar } from '@/components/board/FilterBar';
import { CategoryBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import type { Issue, IssuePriority, IssueStatus } from '@/types/database';

interface AllIssuesPageProps {
  onSelectIssue: (issue: Issue) => void;
}

type DeletedFilterMode = 'active' | 'deleted' | 'all';

export function AllIssuesPage({ onSelectIssue }: AllIssuesPageProps) {
  const { profile } = useAuth();
  const { issues, profiles, filters, getProfileById, restoreIssue, bulkUpdateIssues } = useBoard();
  const [deletedFilter, setDeletedFilter] = useState<DeletedFilterMode>('active');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<string>('');
  const [bulkPriority, setBulkPriority] = useState<string>('');
  const [bulkAssignee, setBulkAssignee] = useState<string>('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const isOwner = canDeleteOrRestoreIssue(profile);
  const canBulkEdit = profile?.role === 'owner' || profile?.role === 'developer';

  const deletedCount = useMemo(
    () => issues.filter((i) => i.deleted_at !== null).length,
    [issues]
  );

  const filteredIssues = useMemo(() => {
    const base = filterAndSortIssues(issues, {
      ...filters,
      includeDeleted: isOwner && deletedFilter !== 'active',
    });

    if (isOwner && deletedFilter === 'deleted') {
      return base.filter((i) => i.deleted_at !== null);
    }
    return base;
  }, [issues, filters, isOwner, deletedFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredIssues.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredIssues.map((i) => i.id));
    }
  };

  const handleApplyBulk = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkUpdateIssues(selectedIds, {
        ...(bulkStatus ? { status: bulkStatus as IssueStatus } : {}),
        ...(bulkPriority ? { priority: bulkPriority as IssuePriority } : {}),
        ...(bulkAssignee === '__unassign__'
          ? { assignedTo: null }
          : bulkAssignee
          ? { assignedTo: bulkAssignee }
          : {}),
      });
      setSelectedIds([]);
      setBulkStatus('');
      setBulkPriority('');
      setBulkAssignee('');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const headers = [
      'Title',
      'Category',
      'Priority',
      'Status',
      'Assignee',
      'Reported By',
      'Created At',
      'Updated At',
    ];
    const rows = filteredIssues.map((issue) => [
      issue.title,
      CATEGORY_META[issue.category].label,
      PRIORITY_META[issue.priority].label,
      STATUS_META[issue.status].label,
      getProfileById(issue.assigned_to)?.username ?? 'Unassigned',
      getProfileById(issue.created_by)?.username ?? 'Unknown',
      issue.created_at,
      issue.updated_at,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => escapeCell(String(cell))).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'whitespace-issues.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">All Issues</h1>
          <p className="text-sm text-slate-500">
            Search, filter, bulk-edit, and export issues across the platform.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>

          {isOwner && (
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
              {(
                [
                  { id: 'active', label: 'Active' },
                  { id: 'deleted', label: `Deleted (${deletedCount})` },
                  { id: 'all', label: 'All' },
                ] as { id: DeletedFilterMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDeletedFilter(opt.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                    deletedFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {opt.id === 'deleted' && <Trash2 className="h-3 w-3 text-red-500" />}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <FilterBar matchingCount={filteredIssues.length} showStatusFilter />

      {/* Bulk Action Bar */}
      {canBulkEdit && selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2.5 shadow-sm">
          <span className="text-xs font-semibold">
            {selectedIds.length} selected
          </span>

          <select
            aria-label="Bulk status"
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white"
          >
            <option value="">Set Status...</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Bulk priority"
            value={bulkPriority}
            onChange={(e) => setBulkPriority(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white"
          >
            <option value="">Set Priority...</option>
            {ALL_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Bulk assignee"
            value={bulkAssignee}
            onChange={(e) => setBulkAssignee(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white"
          >
            <option value="">Assign To...</option>
            <option value="__unassign__">Unassigned</option>
            {profiles
              .filter((p) => p.is_active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.username}
                </option>
              ))}
          </select>

          <button
            type="button"
            disabled={bulkBusy || (!bulkStatus && !bulkPriority && !bulkAssignee)}
            onClick={handleApplyBulk}
            className="px-3 py-1 rounded-lg bg-white text-slate-900 text-xs font-semibold disabled:opacity-50"
          >
            {bulkBusy ? 'Applying...' : 'Apply'}
          </button>

          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="ml-auto text-xs text-slate-300 hover:text-white underline"
          >
            Clear
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {canBulkEdit && (
                  <th className="py-3 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all issues"
                      checked={
                        filteredIssues.length > 0 &&
                        selectedIds.length === filteredIssues.length
                      }
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300"
                    />
                  </th>
                )}
                <th className="py-3 px-4">Issue</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Assignee</th>
                <th className="py-3 px-3">Updated</th>
                {isOwner && deletedFilter !== 'active' && (
                  <th className="py-3 px-3 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredIssues.map((issue) => {
                const assignee = getProfileById(issue.assigned_to);
                const creator = getProfileById(issue.created_by);
                return (
                  <tr
                    key={issue.id}
                    onClick={() => onSelectIssue(issue)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    {canBulkEdit && (
                      <td
                        className="py-3 pl-4 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${issue.title}`}
                          checked={selectedIds.includes(issue.id)}
                          onChange={() => toggleSelect(issue.id)}
                          className="rounded border-slate-300"
                        />
                      </td>
                    )}
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-slate-900 line-clamp-1">
                        {issue.title}
                        {issue.deleted_at && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px]">
                            Deleted
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        Reported by {creator?.username ?? 'Unknown'}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <CategoryBadge category={issue.category} />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <PriorityBadge priority={issue.priority} compact />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusBadge status={issue.status} />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-600">
                      {assignee?.username ?? <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-500">
                      {formatRelativeTime(issue.updated_at)}
                    </td>
                    {isOwner && deletedFilter !== 'active' && (
                      <td
                        className="py-3 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {issue.deleted_at && (
                          <button
                            type="button"
                            onClick={() => restoreIssue(issue.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium hover:bg-emerald-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}

              {filteredIssues.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    No issues match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
