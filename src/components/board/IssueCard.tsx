import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, MessageSquare, Paperclip, User } from 'lucide-react';
import { PRIORITY_META } from '@/lib/constants';
import { cn, formatRelativeTime } from '@/lib/utils';
import { CategoryBadge, PriorityBadge } from '@/components/ui/Badges';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useBoard } from '@/contexts/BoardContext';
import type { Issue } from '@/types/database';

interface IssueCardProps {
  issue: Issue;
  onSelect: (issue: Issue) => void;
  isOverlay?: boolean;
}

export function IssueCard({ issue, onSelect, isOverlay = false }: IssueCardProps) {
  const { getProfileById } = useBoard();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: issue.id,
    data: {
      type: 'issue',
      status: issue.status,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const creator = getProfileById(issue.created_by);
  const assignee = getProfileById(issue.assigned_to);
  const priorityMeta = PRIORITY_META[issue.priority];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group bg-white rounded-xl border border-slate-200 p-3 shadow-sm hover:shadow-md hover:border-slate-300 transition-all cursor-pointer select-none',
        priorityMeta.borderAccent,
        isDragging && 'opacity-40',
        isOverlay && 'shadow-xl ring-2 ring-slate-900/10 rotate-[1deg]'
      )}
      onClick={() => onSelect(issue)}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center flex-wrap gap-1.5">
          <PriorityBadge priority={issue.priority} compact />
          <CategoryBadge category={issue.category} />
        </div>

        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="p-1 rounded text-slate-300 hover:text-slate-600 hover:bg-slate-100 cursor-grab active:cursor-grabbing opacity-70 group-hover:opacity-100"
          aria-label={`Drag ${issue.title}`}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      </div>

      <h4 className="text-sm font-medium text-slate-900 leading-snug mb-1.5 line-clamp-2">
        {issue.title}
      </h4>

      {issue.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mb-2.5">
          {issue.description}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5 min-w-0">
          {assignee ? (
            <span className="inline-flex items-center gap-1 text-slate-700 font-medium truncate">
              <UserAvatar
                username={assignee.username}
                avatarUrl={assignee.avatar_url}
                size="xs"
              />
              <span className="truncate">{assignee.username}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-400">
              <User className="h-3 w-3" />
              <span>Unassigned</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(issue.comment_count ?? 0) > 0 && (
            <span className="inline-flex items-center gap-0.5 text-slate-500" title="Comments">
              <MessageSquare className="h-3 w-3" />
              <span>{issue.comment_count}</span>
            </span>
          )}
          {(issue.attachment_count ?? 0) > 0 && (
            <span className="inline-flex items-center gap-0.5 text-slate-500" title="Attachments">
              <Paperclip className="h-3 w-3" />
              <span>{issue.attachment_count}</span>
            </span>
          )}
          <span className="hidden sm:inline text-slate-400">
            by {creator?.username ?? 'Unknown'}
          </span>
          <span>{formatRelativeTime(issue.updated_at)}</span>
        </div>
      </div>
    </div>
  );
}
