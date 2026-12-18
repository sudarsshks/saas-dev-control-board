import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { canDeleteOrRestoreIssue } from '@/lib/permissions';
import { filterAndSortIssues, formatRelativeTime } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { FilterBar } from '@/components/board/FilterBar';
import { CategoryBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import type { Issue } from '@/types/database';

interface AllIssuesPageProps {
  onSelectIssue: (issue: Issue) => void;
}

export function AllIssuesPage({ onSelectIssue }: AllIssuesPageProps) {
  const { profile } = useAuth();
  const { issues, filters, getProfileById, restoreIssue } = useBoard();
  const [showDeleted, setShowDeleted] = useState(false);

  const isOwner = canDeleteOrRestoreIssue(profile);

  const filteredIssues = useMemo(
    () =>
      filterAndSortIssues(issues, {
        ...filters,
        includeDeleted: isOwner && showDeleted,
      }),
    [issues, filters, isOwner, showDeleted]
  );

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
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={showDeleted}
              onChange={(e) => setShowDeleted(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Include Soft-Deleted Issues</span>
          </label>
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
                {isOwner && showDeleted && <th className="py-3 px-3 text-right">Actions</th>}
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
                    {isOwner && showDeleted && (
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
