import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Info,
  Menu,
  Plus,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useBoard } from '@/contexts/BoardContext';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { Issue } from '@/types/database';

interface HeaderProps {
  onOpenMobileNav: () => void;
  onOpenCreateIssue: () => void;
  onSelectUrgentFilter: (priority: 'critical' | 'high') => void;
  onSelectIssue: (issue: Issue) => void;
}

export function Header({
  onOpenMobileNav,
  onOpenCreateIssue,
  onSelectUrgentFilter,
  onSelectIssue,
}: HeaderProps) {
  const {
    issues,
    notifications,
    realtimeStatus,
    markNotificationRead,
    markAllNotificationsRead,
    activeProjectId,
    selectProject,
  } = useBoard();
  const [notifOpen, setNotifOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const SHORTCUTS = [
    { keys: ['C'], description: 'Create new issue' },
    { keys: ['/'], description: 'Focus issue search' },
    { keys: ['Esc'], description: 'Close modal or detail drawer' },
    { keys: ['Ctrl', 'Z'], description: 'Undo last drawing (Whiteboard)' },
    { keys: ['Ctrl', 'C / V'], description: 'Copy / paste text or image (Whiteboard)' },
    { keys: ['Ctrl', 'Scroll'], description: 'Zoom in / out (Whiteboard)' },
  ];

  const unreadCount = notifications.filter((n) => !n.is_read).length;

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

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShortcutsOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts"
          >
            <Info className="h-4 w-4" />
          </button>

          {shortcutsOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShortcutsOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-100">
                  <span className="text-xs font-semibold text-slate-900">
                    Keyboard Shortcuts
                  </span>
                </div>
                <div className="p-3 space-y-2.5">
                  {SHORTCUTS.map((s) => (
                    <div
                      key={s.description}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-600">{s.description}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {s.keys.map((k) => (
                          <kbd
                            key={k}
                            className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono text-[11px] font-medium text-slate-800"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setShortcutsOpen(false);
            }}
            className="relative h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setNotifOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Notifications ({unreadCount} unread)
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markAllNotificationsRead()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                    >
                      <Check className="h-3 w-3" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          if (!n.is_read) await markNotificationRead(n.id);
                          if (n.project_id && n.project_id !== activeProjectId) {
                            selectProject(n.project_id);
                          } else if (n.issue_id) {
                            const target = issues.find((i) => i.id === n.issue_id);
                            if (target) onSelectIssue(target);
                          }
                          setNotifOpen(false);
                        }}
                        className={cn(
                          'w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors',
                          !n.is_read && 'bg-blue-50/50'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {n.project_name && (
                              <span className="text-blue-600 mr-1">[{n.project_name}]</span>
                            )}
                            {n.title}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatRelativeTime(n.created_at)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                          {n.message}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenCreateIssue}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium shadow-sm transition-colors"
          title="Add New Issue (Shortcut: C)"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Issue</span>
        </button>
      </div>
    </header>
  );
}
