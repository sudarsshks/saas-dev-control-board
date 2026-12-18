import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { useBoard } from '@/contexts/BoardContext';
import { cn, formatRelativeTime, getUrgentIssues } from '@/lib/utils';
import { CategoryBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import type { Issue } from '@/types/database';

interface UrgentIssuesPanelProps {
  onSelectIssue: (issue: Issue) => void;
}

export function UrgentIssuesPanel({ onSelectIssue }: UrgentIssuesPanelProps) {
  const { issues, getProfileById } = useBoard();
  const [expanded, setExpanded] = useState(true);

  // Independent of any category/status filters on the main board
  const urgentIssues = getUrgentIssues(issues);
  const criticalCount = urgentIssues.filter((i) => i.priority === 'critical').length;
  const highCount = urgentIssues.filter((i) => i.priority === 'high').length;

  if (urgentIssues.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Global Urgent Issues"
      className="bg-white rounded-xl border border-red-200/80 shadow-sm overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-2.5 bg-red-50/60 hover:bg-red-50/90 flex items-center justify-between gap-3 transition-colors text-left"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Global Urgent Issues (All Categories)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
            {criticalCount} Critical
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
            {highCount} High
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0">
          <span>{expanded ? 'Collapse' : 'Expand'}</span>
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {expanded && (
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto bg-slate-50/40">
          {urgentIssues.map((issue) => {
            const assignee = getProfileById(issue.assigned_to);
            const isCritical = issue.priority === 'critical';

            return (
              <button
                key={issue.id}
                type="button"
                onClick={() => onSelectIssue(issue)}
                className={cn(
                  'text-left bg-white rounded-lg border p-3 hover:shadow-sm transition-all flex flex-col gap-2',
                  isCritical
                    ? 'border-red-200 border-l-4 border-l-red-500 hover:border-red-300'
                    : 'border-orange-200 border-l-4 border-l-orange-500 hover:border-orange-300'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {isCritical ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                    )}
                    <span className="text-sm font-medium text-slate-900 line-clamp-1">
                      {issue.title}
                    </span>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-1.5">
                  <PriorityBadge priority={issue.priority} compact />
                  <CategoryBadge category={issue.category} />
                  <StatusBadge status={issue.status} />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                  <span>{assignee ? `Assigned: ${assignee.username}` : 'Unassigned'}</span>
                  <span>{formatRelativeTime(issue.updated_at)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
