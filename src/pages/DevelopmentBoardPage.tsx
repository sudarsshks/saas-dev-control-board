import { useMemo } from 'react';
import { filterAndSortIssues } from '@/lib/utils';
import { useBoard } from '@/contexts/BoardContext';
import { FilterBar } from '@/components/board/FilterBar';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import { UrgentIssuesPanel } from '@/components/board/UrgentIssuesPanel';
import type { Issue, IssueStatus } from '@/types/database';

interface DevelopmentBoardPageProps {
  onSelectIssue: (issue: Issue) => void;
  onQuickAdd: (status: IssueStatus) => void;
}

export function DevelopmentBoardPage({
  onSelectIssue,
  onQuickAdd,
}: DevelopmentBoardPageProps) {
  const { issues, filters, loading, error } = useBoard();

  const filteredIssues = useMemo(
    () => filterAndSortIssues(issues, { ...filters, includeDeleted: false }),
    [issues, filters]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Development Board</h1>
          <p className="text-sm text-slate-500">
            Drag and drop issues across stages. Changes sync in real time for your team.
          </p>
        </div>
      </div>

      {/* Global Critical & High Priority Panel — always independent of category filters */}
      <UrgentIssuesPanel onSelectIssue={onSelectIssue} />

      <FilterBar matchingCount={filteredIssues.length} showStatusFilter={false} />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-96 rounded-xl bg-slate-200/60 animate-pulse border border-slate-200"
            />
          ))}
        </div>
      ) : (
        <KanbanBoard
          issues={filteredIssues}
          onSelectIssue={onSelectIssue}
          onQuickAdd={onQuickAdd}
        />
      )}
    </div>
  );
}
