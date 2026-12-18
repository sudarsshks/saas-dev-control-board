import { useMemo, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { canDeleteOrRestoreIssue } from '@/lib/permissions';
import { cn, filterAndSortIssues, formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { FilterBar } from '@/components/board/FilterBar';
import { CategoryBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import type { Issue } from '@/types/database';

interface AllIssuesPageProps {
  onSelectIssue: (issue: Issue) => void;
}

type DeletedFilterMode = 'active' | 'deleted' | 'all';

export function AllIssuesPage({ onSelectIssue }: AllIssuesPageProps) {
  const { profile } = useAuth();
  const { issues, filters, getProfileById, restoreIssue } = useBoard();
  const [deletedFilter, setDeletedFilter] = useState<DeletedFilterMode>('active');

  const isOwner = canDeleteOrRestoreIssue(profile);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">All Issues</h1>
          <p className="text-sm text-slate-500">
            Search, filter, and inspect every reported issue across the platform.
          </p>
        </div>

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

      <FilterBar matchingCount={filteredIssues.length} showStatusFilter />

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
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
