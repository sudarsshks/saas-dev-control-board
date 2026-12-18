import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { CATEGORY_META, PRIORITY_META, ROLE_META, STATUS_META } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { IssueCategory, IssuePriority, IssueStatus, UserRole } from '@/types/database';

export function PriorityBadge({
  priority,
  compact = false,
}: {
  priority: IssuePriority;
  compact?: boolean;
}) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border font-medium',
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs',
        meta.badgeClass
      )}
    >
      {priority === 'critical' ? (
        <AlertTriangle className="h-3 w-3 shrink-0" />
      ) : priority === 'high' ? (
        <ShieldAlert className="h-3 w-3 shrink-0" />
      ) : (
        <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dotClass)} />
      )}
      <span>{meta.label}</span>
    </span>
  );
}

export function CategoryBadge({ category }: { category: IssueCategory }) {
  const meta = CATEGORY_META[category];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
        meta.badgeClass
      )}
    >
      {meta.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: IssueStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
      <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} />
      <span>{meta.label}</span>
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const meta = ROLE_META[role];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
        meta.badgeClass
      )}
    >
      {meta.label}
    </span>
  );
}
