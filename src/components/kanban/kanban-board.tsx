"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, ArrowRight, GripVertical, LayoutList, Rows3 } from "lucide-react";
import { Badge, Button, Input, Select } from "@/components/ui/primitives";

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

function KanbanCard({
  task,
  compact,
  stageIndex,
  totalStages,
  onMoveStage,
}: {
  task: KanbanTask;
  compact: boolean;
  stageIndex: number;
  totalStages: number;
  onMoveStage: (task: KanbanTask, direction: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-sm)]"
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag task ${task.title}`}
          className="mt-0.5 cursor-grab rounded p-0.5 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)]"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-medium text-[var(--text-main)]">{task.title}</h4>
          {!compact && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
              {task.requires_approval && <Badge tone="review">Approval</Badge>}
              {task.blocked_reason && <Badge tone="danger">Blocked</Badge>}
              {task.due_date && (
                <span className="text-[11px] text-[var(--text-subtle)]">
                  Due {new Date(task.due_date).toLocaleDateString()}
                </span>
              )}
            </div>
          )}
          <div className="mt-2 flex items-center justify-end gap-1">
            <button
              type="button"
              disabled={stageIndex === 0}
              onClick={() => onMoveStage(task, -1)}
              aria-label={`Move ${task.title} to previous stage`}
              className="rounded p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={stageIndex === totalStages - 1}
              onClick={() => onMoveStage(task, 1)}
              aria-label={`Move ${task.title} to next stage`}
              className="rounded p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function KanbanBoard({
  tasks,
  stages = DEFAULT_STAGES,
  onTaskMove,
}: {
  tasks: KanbanTask[];
  stages?: KanbanStage[];
  onTaskMove: (taskId: string, targetStageKey: string, targetStatus: KanbanTask["status"], version?: number) => Promise<void> | void;
}) {
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [compact, setCompact] = useState(false);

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

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const draggedTask = tasks.find((t) => t.id === active.id);
    if (!draggedTask) return;

    const overStage = stages.find((s) => s.key === over.id);
    if (overStage) {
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
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto"
          onClick={() => setCompact((v) => !v)}
        >
          {compact ? <Rows3 className="h-3.5 w-3.5" /> : <LayoutList className="h-3.5 w-3.5" />}
          {compact ? "Detailed" : "Compact"}
        </Button>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 gap-4 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-5">
          {stages.map((stage, stageIndex) => {
            const stageTasks = filtered.filter((t) => (t.stage_key || "todo") === stage.key);
            const overWip = stage.wipLimit != null && stageTasks.length > stage.wipLimit;
            return (
              <section
                key={stage.key}
                aria-label={`${stage.label} column`}
                className="flex min-w-[230px] flex-col rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/70 p-3"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-main)]">
                    {stage.label}
                  </h3>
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
                  <div className="flex flex-1 flex-col gap-2.5 min-h-[120px]">
                    {stageTasks.map((task) => (
                      <KanbanCard
                        key={task.id}
                        task={task}
                        compact={compact}
                        stageIndex={stageIndex}
                        totalStages={stages.length}
                        onMoveStage={handleStepMove}
                      />
                    ))}
                    {stageTasks.length === 0 && (
                      <div className="grid flex-1 place-items-center rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-subtle)]">
                        No tasks in {stage.label.toLowerCase()}
                      </div>
                    )}
                  </div>
                </SortableContext>
              </section>
            );
          })}
        </div>
      </DndContext>
    </div>
  );
}
