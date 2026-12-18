import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { ALL_STATUSES, STATUS_META } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { useBoard } from '@/contexts/BoardContext';
import { IssueCard } from '@/components/board/IssueCard';
import type { Issue, IssueStatus } from '@/types/database';

interface KanbanBoardProps {
  issues: Issue[];
  onSelectIssue: (issue: Issue) => void;
  onQuickAdd: (status: IssueStatus) => void;
}

function KanbanColumn({
  status,
  issues,
  onSelectIssue,
  onQuickAdd,
}: {
  status: IssueStatus;
  issues: Issue[];
  onSelectIssue: (issue: Issue) => void;
  onQuickAdd: (status: IssueStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
  });

  const meta = STATUS_META[status];

  return (
    <div
      ref={setNodeRef}
      data-testid={`kanban-column-${status}`}
      className={cn(
        'flex flex-col rounded-xl border border-slate-200/90 min-w-[290px] w-full lg:w-1/3 min-h-[420px] transition-colors',
        meta.columnBg,
        isOver && 'ring-2 ring-slate-900/20 bg-slate-100'
      )}
    >
      <div className="px-3.5 py-3 flex items-center justify-between border-b border-slate-200/70 bg-white/70 rounded-t-xl">
        <div className="flex items-center gap-2">
          <span className={cn('h-2.5 w-2.5 rounded-full', meta.dotClass)} />
          <h3 className="text-sm font-semibold text-slate-900">{meta.label}</h3>
          <span className="px-1.5 py-0.5 rounded-md bg-slate-200/70 text-slate-700 text-xs font-medium">
            {issues.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onQuickAdd(status)}
          className="h-7 w-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
          title={`Quick add to ${meta.label}`}
          aria-label={`Quick add to ${meta.label}`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 p-2.5 space-y-2.5 overflow-y-auto">
        <SortableContext items={issues.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {issues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} onSelect={onSelectIssue} />
          ))}
        </SortableContext>

        {issues.length === 0 && (
          <div className="h-28 rounded-lg border border-dashed border-slate-300/80 flex flex-col items-center justify-center text-xs text-slate-400 px-4 text-center">
            <span>No issues in {meta.label}</span>
            <button
              type="button"
              onClick={() => onQuickAdd(status)}
              className="mt-1.5 text-slate-600 font-medium hover:underline"
            >
              + Add issue here
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function KanbanBoard({ issues, onSelectIssue, onQuickAdd }: KanbanBoardProps) {
  const { updateIssue } = useBoard();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor)
  );

  const activeIssue = activeId ? issues.find((i) => i.id === activeId) ?? null : null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
    setMoveError(null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const draggedIssue = issues.find((i) => i.id === String(active.id));
    if (!draggedIssue) return;

    let targetStatus: IssueStatus | null = null;
    const overId = String(over.id);

    if (ALL_STATUSES.includes(overId as IssueStatus)) {
      targetStatus = overId as IssueStatus;
    } else {
      const overIssue = issues.find((i) => i.id === overId);
      if (overIssue) targetStatus = overIssue.status;
    }

    if (!targetStatus || targetStatus === draggedIssue.status) return;

    try {
      await updateIssue(draggedIssue.id, { status: targetStatus });
    } catch (err) {
      setMoveError(
        err instanceof Error
          ? err.message
          : 'You do not have permission to move this issue.'
      );
    }
  };

  return (
    <div className="space-y-2">
      {moveError && (
        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
          <span>{moveError}</span>
          <button
            type="button"
            onClick={() => setMoveError(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex flex-nowrap gap-4 overflow-x-auto pb-2">
          {ALL_STATUSES.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              issues={issues.filter((i) => i.status === status)}
              onSelectIssue={onSelectIssue}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>

        <DragOverlay>
          {activeIssue ? (
            <IssueCard issue={activeIssue} onSelect={() => {}} isOverlay />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
