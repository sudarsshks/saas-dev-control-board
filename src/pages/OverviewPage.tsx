import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  ALL_PRIORITIES,
  CATEGORY_META,
  PRIORITY_META,
} from '@/lib/constants';
import { cn, formatRelativeTime } from '@/lib/utils';
import { useBoard } from '@/contexts/BoardContext';
import { CategoryBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import type { Issue, IssuePriority } from '@/types/database';

interface OverviewPageProps {
  onSelectIssue: (issue: Issue) => void;
}

export function OverviewPage({ onSelectIssue }: OverviewPageProps) {
  const { issues, profiles, setFilters, resetFilters } = useBoard();
  const navigate = useNavigate();

  const activeIssues = issues.filter((i) => i.deleted_at === null);
  const totalCount = activeIssues.length;
  const notStartedCount = activeIssues.filter((i) => i.status === 'not_started').length;
  const inProgressCount = activeIssues.filter((i) => i.status === 'in_progress').length;
  const doneCount = activeIssues.filter((i) => i.status === 'done').length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const recentlyUpdated = [...activeIssues]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5);

  const recentlyCreated = [...activeIssues]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  const recentlyCompleted = [...activeIssues]
    .filter((i) => i.status === 'done')
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5);

  const handlePriorityCardClick = (priority: IssuePriority) => {
    resetFilters();
    setFilters((prev) => ({ ...prev, priorities: [priority] }));
    navigate('/board');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Overview & Analytics</h1>
        <p className="text-sm text-slate-500">
          Real-time development metrics across all portals and team members.
        </p>
      </div>

      {/* Top Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Issues</span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">{totalCount}</div>
          <div className="mt-1 text-xs text-slate-400">{completionPct}% completed</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Not Started</span>
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">{notStartedCount}</div>
          <div className="mt-1 text-xs text-slate-400">Queued in backlog</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>In Progress</span>
            <Clock className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">{inProgressCount}</div>
          <div className="mt-1 text-xs text-slate-400">Active development</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Done</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">{doneCount}</div>
          <div className="mt-1 text-xs text-slate-400">Completed issues</div>
        </div>
      </div>

      {/* 4 Clickable Priority Summary Cards */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-2.5">
          Priority Breakdown (click to filter board)
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {ALL_PRIORITIES.map((prio) => {
            const meta = PRIORITY_META[prio];
            const prioIssues = activeIssues.filter((i) => i.priority === prio);
            const outstanding = prioIssues.filter((i) => i.status !== 'done').length;
            const completed = prioIssues.filter((i) => i.status === 'done').length;
            const pct =
              prioIssues.length > 0 ? Math.round((completed / prioIssues.length) * 100) : 0;

            return (
              <button
                key={prio}
                type="button"
                onClick={() => handlePriorityCardClick(prio)}
                className={cn(
                  'text-left bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md hover:border-slate-300 transition-all',
                  meta.borderAccent
                )}
              >
                <div className="flex items-center justify-between">
                  <PriorityBadge priority={prio} />
                  {prio === 'critical' && <AlertTriangle className="h-4 w-4 text-red-500" />}
                  {prio === 'high' && <ShieldAlert className="h-4 w-4 text-orange-500" />}
                </div>
                <div className="mt-3 text-2xl font-semibold text-slate-900">
                  {prioIssues.length}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {outstanding} open · {completed} done ({pct}%)
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Category & Developer Workload Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <BarChart3 className="h-4 w-4 text-slate-500" />
            Category Distribution
          </h2>
          <div className="space-y-3">
            {ALL_CATEGORIES.map((cat) => {
              const count = activeIssues.filter((i) => i.category === cat).length;
              const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{CATEGORY_META[cat].label}</span>
                    <span className="text-slate-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-800 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Developer Workload & Completion
          </h2>
          {profiles.length === 0 ? (
            <p className="text-xs text-slate-400">No team members yet.</p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {profiles.map((member) => {
                const assigned = activeIssues.filter((i) => i.assigned_to === member.id);
                const done = assigned.filter((i) => i.status === 'done').length;
                const open = assigned.length - done;
                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-6 w-6 rounded-full bg-slate-900 text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                        {member.username.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-medium text-slate-800 truncate">{member.username}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 text-slate-500">
                      <span>{open} active</span>
                      <span className="text-emerald-700 font-medium">{done} done</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recently Updated / Created / Completed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          { title: 'Recently Updated', items: recentlyUpdated },
          { title: 'Recently Created', items: recentlyCreated },
          { title: 'Recently Completed', items: recentlyCompleted },
        ].map((section) => (
          <div
            key={section.title}
            className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm"
          >
            <h3 className="text-sm font-semibold text-slate-900 mb-3">{section.title}</h3>
            {section.items.length === 0 ? (
              <p className="text-xs text-slate-400">No issues yet.</p>
            ) : (
              <div className="space-y-2">
                {section.items.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => onSelectIssue(issue)}
                    className="w-full text-left p-2.5 rounded-lg border border-slate-100 hover:border-slate-300 hover:bg-slate-50 transition-colors"
                  >
                    <div className="text-xs font-medium text-slate-900 line-clamp-1 mb-1">
                      {issue.title}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <PriorityBadge priority={issue.priority} compact />
                        <CategoryBadge category={issue.category} />
                      </div>
                      <StatusBadge status={issue.status} />
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {formatRelativeTime(issue.updated_at)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
