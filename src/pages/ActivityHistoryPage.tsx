import { useMemo, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import {
  ACTION_LABELS,
  ALL_CATEGORIES,
  ALL_PRIORITIES,
  CATEGORY_META,
  PRIORITY_META,
} from '@/lib/constants';
import { formatDateTime } from '@/lib/utils';
import { useBoard } from '@/contexts/BoardContext';
import type { ActivityActionType, Issue, IssueCategory, IssuePriority } from '@/types/database';

interface ActivityHistoryPageProps {
  onSelectIssue: (issue: Issue) => void;
}

export function ActivityHistoryPage({ onSelectIssue }: ActivityHistoryPageProps) {
  const { activityLogs, issues } = useBoard();
  const [usernameFilter, setUsernameFilter] = useState('');
  const [actionFilter, setActionFilter] = useState<ActivityActionType | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<IssuePriority | ''>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const issueMap = useMemo(() => {
    const map = new Map<string, Issue>();
    for (const issue of issues) {
      map.set(issue.id, issue);
    }
    return map;
  }, [issues]);

  const uniqueUsernames = useMemo(() => {
    return Array.from(new Set(activityLogs.map((l) => l.username_snapshot))).sort();
  }, [activityLogs]);

  const filteredLogs = useMemo(() => {
    return activityLogs.filter((log) => {
      if (usernameFilter && log.username_snapshot !== usernameFilter) return false;
      if (actionFilter && log.action_type !== actionFilter) return false;

      const linkedIssue = log.issue_id ? issueMap.get(log.issue_id) : undefined;
      if (categoryFilter && linkedIssue?.category !== categoryFilter) return false;
      if (priorityFilter && linkedIssue?.priority !== priorityFilter) return false;

      if (fromDate) {
        const fromTs = new Date(`${fromDate}T00:00:00`).getTime();
        if (new Date(log.created_at).getTime() < fromTs) return false;
      }
      if (toDate) {
        const toTs = new Date(`${toDate}T23:59:59`).getTime();
        if (new Date(log.created_at).getTime() > toTs) return false;
      }

      return true;
    });
  }, [
    activityLogs,
    usernameFilter,
    actionFilter,
    categoryFilter,
    priorityFilter,
    fromDate,
    toDate,
    issueMap,
  ]);

  const resetAll = () => {
    setUsernameFilter('');
    setActionFilter('');
    setCategoryFilter('');
    setPriorityFilter('');
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Activity History</h1>
        <p className="text-sm text-slate-500">
          Permanent, tamper-proof audit log of all issue updates, escalations, comments, and files.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center gap-2.5 shadow-sm">
        <select
          aria-label="Filter by username"
          value={usernameFilter}
          onChange={(e) => setUsernameFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg"
        >
          <option value="">All Users</option>
          {uniqueUsernames.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by activity type"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value as ActivityActionType | '')}
          className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg"
        >
          <option value="">All Activity Types</option>
          {Object.entries(ACTION_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as IssueCategory | '')}
          className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg"
        >
          <option value="">All Categories</option>
          {ALL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_META[c].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as IssuePriority | '')}
          className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg"
        >
          <option value="">All Priorities</option>
          {ALL_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <span>From</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          />
          <span>To</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          />
        </div>

        <button
          type="button"
          onClick={resetAll}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>

        <span className="ml-auto text-xs text-slate-500 font-medium">
          {filteredLogs.length} events
        </span>
      </div>

      {/* Timeline list */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
        {filteredLogs.map((log) => {
          const linkedIssue = log.issue_id ? issueMap.get(log.issue_id) : undefined;
          const title = linkedIssue?.title ?? log.issue_title_snapshot ?? 'Issue';

          return (
            <div
              key={log.id}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
            >
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[11px] font-semibold shrink-0 mt-0.5">
                  {log.username_snapshot.slice(0, 2).toUpperCase()}
                </div>
                <div className="text-sm text-slate-700">
                  <span className="font-semibold text-slate-900">{log.username_snapshot}</span>{' '}
                  <span>{ACTION_LABELS[log.action_type]}</span>{' '}
                  {linkedIssue ? (
                    <button
                      type="button"
                      onClick={() => onSelectIssue(linkedIssue)}
                      className="font-medium text-slate-900 underline decoration-slate-300 hover:decoration-slate-900"
                    >
                      "{title}"
                    </button>
                  ) : (
                    <span className="font-medium text-slate-700">"{title}"</span>
                  )}
                  {log.old_value && log.new_value && (
                    <span className="ml-1.5 text-xs text-slate-500">
                      (<span className="line-through">{log.old_value}</span> →{' '}
                      <strong className="text-slate-800">{log.new_value}</strong>)
                    </span>
                  )}
                  {!log.old_value && log.new_value && log.action_type !== 'issue_created' && (
                    <span className="ml-1.5 text-xs text-slate-500">
                      → <strong className="text-slate-800">{log.new_value}</strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-400 shrink-0 pl-10 sm:pl-0">
                {formatDateTime(log.created_at)}
              </div>
            </div>
          );
        })}

        {filteredLogs.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
            <History className="h-6 w-6 text-slate-300" />
            <span>No activity events match these filters.</span>
          </div>
        )}
      </div>
    </div>
  );
}
