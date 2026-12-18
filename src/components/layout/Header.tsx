import { AlertTriangle, Menu, Plus, ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import { useBoard } from '@/contexts/BoardContext';
import { cn } from '@/lib/utils';

interface HeaderProps {
  onOpenMobileNav: () => void;
  onOpenCreateIssue: () => void;
  onSelectUrgentFilter: (priority: 'critical' | 'high') => void;
}

export function Header({
  onOpenMobileNav,
  onOpenCreateIssue,
  onSelectUrgentFilter,
}: HeaderProps) {
  const { issues, realtimeStatus } = useBoard();

  const activeIssues = issues.filter((i) => i.deleted_at === null && i.status !== 'done');
  const criticalCount = activeIssues.filter((i) => i.priority === 'critical').length;
  const highCount = activeIssues.filter((i) => i.priority === 'high').length;

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="lg:hidden h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Persistent Cross-Category Critical & High Priority Indicators */}
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => onSelectUrgentFilter('critical')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0',
              criticalCount > 0
                ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
            )}
            title="View all outstanding Critical issues across all categories"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Critical: {criticalCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectUrgentFilter('high')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0',
              highCount > 0
                ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
            )}
            title="View all outstanding High priority issues across all categories"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>High: {highCount}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className={cn(
            'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border',
            realtimeStatus === 'connected'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : realtimeStatus === 'connecting'
              ? 'bg-slate-50 text-slate-500 border-slate-200'
              : 'bg-red-50 text-red-700 border-red-200'
          )}
          title={`Realtime status: ${realtimeStatus}`}
        >
          {realtimeStatus === 'connected' ? (
            <Wifi className="h-3 w-3" />
          ) : (
            <WifiOff className="h-3 w-3" />
          )}
          <span>
            {realtimeStatus === 'connected'
              ? 'Live'
              : realtimeStatus === 'connecting'
              ? 'Syncing...'
              : 'Offline'}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCreateIssue}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium shadow-sm transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Issue</span>
        </button>
      </div>
    </header>
  );
}
