import { NavLink } from 'react-router-dom';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Kanban,
  LayoutDashboard,
  ListTodo,
  PenTool,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { RoleBadge } from '@/components/ui/Badges';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/board', label: 'Development Board', icon: Kanban },
  { to: '/whiteboard', label: 'Design Whiteboard', icon: PenTool },
  { to: '/issues', label: 'All Issues', icon: ListTodo },
  { to: '/activity', label: 'Activity History', icon: Activity },
  { to: '/team', label: 'Team Members', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { profile } = useAuth();

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-14 px-3 flex items-center justify-between border-b border-slate-100 shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="h-8 w-8 rounded-lg bg-slate-900 flex items-center justify-center shrink-0 p-1.5">
            <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
              <polygon points="32,6 47,32 17,32" fill="#facc15" />
              <polygon points="17,32 32,58 2,58" fill="#facc15" />
              <polygon points="47,32 62,58 32,58" fill="#facc15" />
            </svg>
          </div>
          {!collapsed && (
            <div className="truncate">
              <div className="text-sm font-semibold text-slate-900 truncate">
                Whitespace
              </div>
              <div className="text-[11px] text-slate-400 truncate">SaaS Dev Workspace</div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden h-7 w-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  collapsed && 'justify-center px-2'
                )
              }
              title={collapsed ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {profile && (
        <div className="p-3 border-t border-slate-100 shrink-0">
          {collapsed ? (
            <div
              className="h-8 w-8 mx-auto rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold"
              title={`${profile.username} (${profile.role})`}
            >
              {profile.username.slice(0, 2).toUpperCase()}
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                {profile.username.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-900 truncate">
                  {profile.username}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <RoleBadge role={profile.role} />
                  {!profile.is_verified && (
                    <span className="text-[10px] text-slate-400">Guest</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-all duration-200',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{content}</aside>
        </div>
      )}
    </>
  );
}
