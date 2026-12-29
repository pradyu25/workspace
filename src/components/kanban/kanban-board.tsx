"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, ArrowRight, GripVertical, LayoutList, Rows3, X } from "lucide-react";
import { Badge, Button, Input, Select } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface KanbanTask {
  id: string;
  title: string;
  status: "todo" | "in_progress" | "in_review" | "done" | "cancelled";
  stage_key: string;
  priority: "low" | "medium" | "high" | "urgent";
  position: number;
  due_date?: string | null;
  blocked_reason?: string | null;
  requires_approval?: boolean;
  version?: number;
}

export interface KanbanStage {
  key: string;
  label: string;
  wipLimit?: number | null;
  status: KanbanTask["status"];
}

export const DEFAULT_STAGES: KanbanStage[] = [
  { key: "backlog", label: "Backlog", wipLimit: null, status: "todo" },
  { key: "todo", label: "To do", wipLimit: null, status: "todo" },
  { key: "in_progress", label: "In progress", wipLimit: 5, status: "in_progress" },
  { key: "in_review", label: "In review", wipLimit: 5, status: "in_review" },
  { key: "done", label: "Completed", wipLimit: null, status: "done" },
];

const PRIORITY_TONE: Record<KanbanTask["priority"], "neutral" | "primary" | "warning" | "danger"> = {
  low: "neutral",
  medium: "primary",
  high: "warning",
  urgent: "danger",
};

function formatDueDateSafe(raw: string): string {
  const datePart = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const [y, m, d] = datePart.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }
  return new Date(raw).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function KanbanCardBody({
  task,
  compact,
  stageIndex,
  totalStages,
  onMoveStage,
  onTaskClick,
  dragHandleProps,
  isOverlay = false,
}: {
  task: KanbanTask;
  compact: boolean;
  stageIndex: number;
  totalStages: number;
  onMoveStage: (task: KanbanTask, direction: -1 | 1) => void;
  onTaskClick?: (task: KanbanTask) => void;
  dragHandleProps?: Record<string, unknown>;
  isOverlay?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-sm)] transition-all",
        isOverlay
          ? "rotate-[1.5deg] border-[var(--border-chrome)] shadow-[var(--shadow-lg)]"
          : "hover:border-[var(--border-chrome)]"
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...dragHandleProps}
          aria-label={`Drag task ${task.title}`}
          className="mt-0.5 cursor-grab rounded p-0.5 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0 flex-1">
          {onTaskClick ? (
            <button
              type="button"
              onClick={() => onTaskClick(task)}
              className="w-full text-left text-sm font-medium leading-snug text-[var(--text-main)] hover:text-[var(--primary-ink)]"
            >
              {task.title}
            </button>
          ) : (
            <h4 className="text-sm font-medium leading-snug text-[var(--text-main)]">{task.title}</h4>
          )}
          {!compact && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
              {task.requires_approval && <Badge tone="review">Approval</Badge>}
              {task.blocked_reason && <Badge tone="danger">Blocked</Badge>}
              {task.due_date && (
                <span className="font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                  {formatDueDateSafe(task.due_date)}
                </span>
              )}
            </div>
          )}
          {!isOverlay && (
            <div className="mt-2 flex items-center justify-end gap-1">
              <button
                type="button"
                disabled={stageIndex === 0}
                onClick={() => onMoveStage(task, -1)}
                aria-label={`Move ${task.title} to previous stage`}
                className="rounded p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={stageIndex === totalStages - 1}
                onClick={() => onMoveStage(task, 1)}
                aria-label={`Move ${task.title} to next stage`}
                className="rounded p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-25"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KanbanCard({
  task,
  compact,
  stageIndex,
  totalStages,
  onMoveStage,
  onTaskClick,
}: {
  task: KanbanTask;
  compact: boolean;
  stageIndex: number;
  totalStages: number;
  onMoveStage: (task: KanbanTask, direction: -1 | 1) => void;
  onTaskClick?: (task: KanbanTask) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <article ref={setNodeRef} style={style}>
      <KanbanCardBody
        task={task}
        compact={compact}
        stageIndex={stageIndex}
        totalStages={totalStages}
        onMoveStage={onMoveStage}
        onTaskClick={onTaskClick}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </article>
  );
}

function KanbanColumn({
  stage,
  stageIndex,
  totalStages,
  stageTasks,
  compact,
  onMoveStage,
  onTaskClick,
}: {
  stage: KanbanStage;
  stageIndex: number;
  totalStages: number;
  stageTasks: KanbanTask[];
  compact: boolean;
  onMoveStage: (task: KanbanTask, direction: -1 | 1) => void;
  onTaskClick?: (task: KanbanTask) => void;
}) {
  // useDroppable ensures empty columns accept dragged cards cleanly.
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });
  const overWip = stage.wipLimit != null && stageTasks.length > stage.wipLimit;

  return (
    <section
      ref={setNodeRef}
      aria-label={`${stage.label} column`}
      className={cn(
        "flex w-[264px] shrink-0 flex-col rounded-xl border p-3 transition-colors xl:w-auto xl:min-w-[220px] xl:flex-1",
        isOver
          ? "border-[var(--accent-bar)] bg-[var(--primary-soft)]/50"
          : "border-[var(--border-default)] bg-[var(--bg-subtle)]/55"
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              background:
                stage.status === "done"
                  ? "var(--success)"
                  : stage.status === "in_progress"
                  ? "var(--accent-bar)"
                  : stage.status === "in_review"
                  ? "var(--review)"
                  : "var(--text-subtle)",
            }}
          />
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-main)]">
            {stage.label}
          </h3>
        </div>
        <Badge tone={overWip ? "danger" : "neutral"}>
          {stageTasks.length}
          {stage.wipLimit != null ? ` / ${stage.wipLimit}` : ""}
        </Badge>
      </div>
      <SortableContext
        id={stage.key}
        items={stageTasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex min-h-[140px] flex-1 flex-col gap-2.5">
          {stageTasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              compact={compact}
              stageIndex={stageIndex}
              totalStages={totalStages}
              onMoveStage={onMoveStage}
              onTaskClick={onTaskClick}
            />
          ))}
          {stageTasks.length === 0 && (
            <div className="grid flex-1 place-items-center rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-subtle)]">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  );
}

export function KanbanBoard({
  tasks,
  stages = DEFAULT_STAGES,
  onTaskMove,
  onTaskClick,
}: {
  tasks: KanbanTask[];
  stages?: KanbanStage[];
  onTaskMove: (taskId: string, targetStageKey: string, targetStatus: KanbanTask["status"], version?: number) => Promise<void> | void;
  onTaskClick?: (task: KanbanTask) => void;
}) {
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [compact, setCompact] = useState(false);
  const [activeTask, setActiveTask] = useState<KanbanTask | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      const matchSearch = !search || t.title.toLowerCase().includes(search.toLowerCase());
      const matchPriority = priorityFilter === "all" || t.priority === priorityFilter;
      return matchSearch && matchPriority;
    });
  }, [tasks, search, priorityFilter]);

  function handleDragStart(event: DragStartEvent) {
    const task = tasks.find((t) => t.id === event.active.id) ?? null;
    setActiveTask(task);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveTask(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const draggedTask = tasks.find((t) => t.id === active.id);
    if (!draggedTask) return;

    const overStage = stages.find((s) => s.key === over.id);
    if (overStage && overStage.key !== draggedTask.stage_key) {
      void onTaskMove(draggedTask.id, overStage.key, overStage.status, draggedTask.version);
      return;
    }

    const overTask = tasks.find((t) => t.id === over.id);
    if (overTask && overTask.stage_key !== draggedTask.stage_key) {
      const stage = stages.find((s) => s.key === overTask.stage_key);
      if (stage) {
        void onTaskMove(draggedTask.id, stage.key, stage.status, draggedTask.version);
      }
    }
  }

  function handleStepMove(task: KanbanTask, direction: -1 | 1) {
    const idx = stages.findIndex((s) => s.key === task.stage_key);
    const target = stages[idx + direction];
    if (!target) return;
    void onTaskMove(task.id, target.key, target.status, task.version);
  }

  const hasFilters = Boolean(search) || priorityFilter !== "all";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-full max-w-xs">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter board tasks..."
            aria-label="Filter board tasks"
          />
        </div>
        <div className="w-40">
          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="all">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              setPriorityFilter("all");
            }}
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto"
          aria-pressed={compact}
          onClick={() => setCompact((v) => !v)}
        >
          {compact ? <Rows3 className="h-3.5 w-3.5" /> : <LayoutList className="h-3.5 w-3.5" />}
          {compact ? "Detailed" : "Compact"}
        </Button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-3 xl:grid xl:grid-cols-5">
          {stages.map((stage, stageIndex) => {
            const stageTasks = filtered.filter((t) => (t.stage_key || "todo") === stage.key);
            return (
              <KanbanColumn
                key={stage.key}
                stage={stage}
                stageIndex={stageIndex}
                totalStages={stages.length}
                stageTasks={stageTasks}
                compact={compact}
                onMoveStage={handleStepMove}
                onTaskClick={onTaskClick}
              />
            );
          })}
        </div>
        <DragOverlay>
          {activeTask ? (
            <div className="w-[248px]">
              <KanbanCardBody
                task={activeTask}
                compact={compact}
                stageIndex={0}
                totalStages={stages.length}
                onMoveStage={() => {}}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
