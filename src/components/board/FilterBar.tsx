import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import {
  ALL_CATEGORIES,
  ALL_PRIORITIES,
  ALL_STATUSES,
  CATEGORY_META,
  PRIORITY_META,
  SORT_OPTIONS,
  STATUS_META,
} from '@/lib/constants';
import { useBoard } from '@/contexts/BoardContext';
import { cn } from '@/lib/utils';
import type { IssueCategory, IssuePriority, IssueStatus, SortOption } from '@/types/database';

interface FilterBarProps {
  matchingCount: number;
  showStatusFilter?: boolean;
}

export function FilterBar({ matchingCount, showStatusFilter = true }: FilterBarProps) {
  const { filters, setFilters, resetFilters, profiles } = useBoard();

  const toggleCategory = (cat: IssueCategory) => {
    setFilters((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
  };

  const togglePriority = (prio: IssuePriority) => {
    setFilters((prev) => ({
      ...prev,
      priorities: prev.priorities.includes(prio)
        ? prev.priorities.filter((p) => p !== prio)
        : [...prev.priorities, prio],
    }));
  };

  const toggleStatus = (status: IssueStatus) => {
    setFilters((prev) => ({
      ...prev,
      statuses: prev.statuses.includes(status)
        ? prev.statuses.filter((s) => s !== status)
        : [...prev.statuses, status],
    }));
  };

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.categories.length > 0 ||
    filters.priorities.length > 0 ||
    filters.statuses.length > 0 ||
    filters.assignedTo !== null ||
    filters.createdBy !== null;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="global-issue-search"
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Search issues (press / to focus)..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <select
          aria-label="Filter by assignee"
          value={filters.assignedTo ?? ''}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, assignedTo: e.target.value || null }))
          }
          className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
        >
          <option value="">All Assignees</option>
          <option value="unassigned">Unassigned</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              Assigned: {p.username}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by creator"
          value={filters.createdBy ?? ''}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, createdBy: e.target.value || null }))
          }
          className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
        >
          <option value="">All Reporters</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              Reported by: {p.username}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
          <select
            aria-label="Sort issues"
            value={filters.sortBy}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, sortBy: e.target.value as SortOption }))
            }
            className="px-2.5 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        )}

        <span className="ml-auto text-xs font-medium text-slate-500">
          {matchingCount} {matchingCount === 1 ? 'issue' : 'issues'}
        </span>
      </div>

      {/* Category & Priority & Status Chips */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 border-t border-slate-100">
        <div className="flex items-center flex-wrap gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Category:
          </span>
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, categories: [] }))}
            className={cn(
              'px-2 py-0.5 rounded-md text-xs font-medium border transition-colors',
              filters.categories.length === 0
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            )}
          >
            All
          </button>
          {ALL_CATEGORIES.map((cat) => {
            const active = filters.categories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={cn(
                  'px-2 py-0.5 rounded-md text-xs font-medium border transition-colors',
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                )}
              >
                {CATEGORY_META[cat].label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center flex-wrap gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Priority:
          </span>
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, priorities: [] }))}
            className={cn(
              'px-2 py-0.5 rounded-md text-xs font-medium border transition-colors',
              filters.priorities.length === 0
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            )}
          >
            All
          </button>
          {ALL_PRIORITIES.map((prio) => {
            const active = filters.priorities.includes(prio);
            return (
              <button
                key={prio}
                type="button"
                onClick={() => togglePriority(prio)}
                className={cn(
                  'px-2 py-0.5 rounded-md text-xs font-medium border transition-colors',
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                )}
              >
                {PRIORITY_META[prio].label}
              </button>
            );
          })}
        </div>

        {showStatusFilter && (
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Status:
            </span>
            {ALL_STATUSES.map((status) => {
              const active = filters.statuses.includes(status);
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => toggleStatus(status)}
                  className={cn(
                    'px-2 py-0.5 rounded-md text-xs font-medium border transition-colors',
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  )}
                >
                  {STATUS_META[status].label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
