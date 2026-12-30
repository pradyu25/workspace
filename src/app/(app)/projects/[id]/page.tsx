"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Archive, Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  ScheduleHealthBadge,
  Select,
  SkeletonGrid,
  SlideOverDrawer,
} from "@/components/ui/primitives";
import { KanbanBoard, type KanbanTask } from "@/components/kanban/kanban-board";
import { TaskInspectorExtras } from "@/components/kanban/task-inspector";
import { GanttTimeline } from "@/components/timeline/gantt-timeline";
import { ProjectFileExplorer } from "@/components/files/project-file-explorer";
import {
  ProjectActivityTab,
  ProjectApprovalsTab,
  ProjectCalendarTab,
  ProjectChatTab,
  ProjectDocumentsTab,
  ProjectSettingsTab,
} from "@/components/projects/project-workspace-tabs";
import { AvatarFanOut, NumberOdometer, TextDecode } from "@/components/ui/motion-primitives";
import { useToast } from "@/components/providers";
import type { ScheduleHealth } from "@/lib/domain/deadlines";

const TABS = [
  "Overview",
  "Board",
  "Tasks",
  "Timeline",
  "Calendar",
  "Chat",
  "Files",
  "Documents",
  "Approvals",
  "Members",
  "Activity",
  "Settings",
] as const;

type ProjectTab = (typeof TABS)[number];

interface ProjectTask extends KanbanTask {
  start_date?: string | null;
}

interface ProjectDetailPayload {
  project: {
    id: string;
    name: string;
    project_code: string | null;
    description: string | null;
    status: string;
    priority: string;
    due_date: string | null;
    original_due_date: string | null;
    progress_method: string;
    archived_at: string | null;
  };
  progress: { percent: number; completedCount: number; applicableCount: number; blockers: string[] };
  schedule: { health: ScheduleHealth; daysRemaining: number | null };
  tasks: ProjectTask[];
  milestones: Array<{ id: string; title: string; due_date: string; original_due_date: string }>;
  members: Array<{ user_id: string; project_role: string; display_name: string | null; email: string | null }>;
  risks: Array<{ id: string; title: string; severity: string; status: string }>;
}

function ProjectWorkspaceContent() {
  const params = useParams<{ id: string }>();
  const { notify } = useToast();
  const [tab, setTab] = useState<ProjectTab>("Overview");
  const [detail, setDetail] = useState<ProjectDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [taskModal, setTaskModal] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [taskStart, setTaskStart] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${params.id}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to load project");
      setDetail(body.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load project");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    let active = true;
    fetch(`/api/projects/${params.id}`)
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(body.error ?? "Unable to load project");
        setDetail(body.data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load project");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  async function createTask(event: FormEvent) {
    event.preventDefault();
    if (creatingTask) return;
    setCreatingTask(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: params.id,
          title: taskTitle.trim(),
          priority: taskPriority,
          startDate: taskStart || null,
          dueDate: taskDue ? `${taskDue}T23:59:59.000Z` : null,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Task creation failed", body.error ?? "Error", "error");
        return;
      }
      notify("Task created", taskTitle, "success");
      setTaskTitle("");
      setTaskStart("");
      setTaskDue("");
      setTaskModal(false);
      void load();
    } finally {
      setCreatingTask(false);
    }
  }

  async function moveTask(
    taskId: string,
    targetStageKey: string,
    targetStatus: KanbanTask["status"],
    version?: number
  ) {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stageKey: targetStageKey, status: targetStatus, version }),
    });
    const body = await res.json();
    if (!res.ok) {
      notify("Could not move task", body.error ?? "Conflict or permission denied", "error");
      return;
    }
    void load();
  }

  async function deleteTask(taskId: string) {
    setDeletingTask(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      const body = await res.json();
      if (!res.ok) {
        notify("Delete failed", body.error ?? "Permission denied", "error");
        return;
      }
      notify("Task deleted", undefined, "success");
      setSelectedTask(null);
      void load();
    } finally {
      setDeletingTask(false);
    }
  }

  async function confirmArchiveToggle() {
    if (!detail) return;
    setArchiveConfirm(false);
    try {
      const res = await fetch(`/api/projects/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: !detail.project.archived_at }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Action blocked", body.error ?? "Insufficient permissions.", "error");
        return;
      }
      notify(detail.project.archived_at ? "Project restored" : "Project archived", undefined, "success");
      void load();
    } catch {
      notify("Action failed", "Network error.", "error");
    }
  }

  if (loading) return <SkeletonGrid count={4} />;
  if (error || !detail) return <ErrorBanner message={error || "Project not found"} onRetry={load} />;

  const timelineItems = [
    ...detail.tasks
      .filter((t) => t.due_date)
      .map((t) => {
        const end = String(t.due_date).slice(0, 10);
        const start = t.start_date ? String(t.start_date).slice(0, 10) : end;
        return {
          id: t.id,
          title: t.title,
          startDate: start <= end ? start : end,
          endDate: end,
          progressPercent: t.status === "done" ? 100 : t.status === "in_review" ? 75 : t.status === "in_progress" ? 45 : 0,
        };
      }),
    ...detail.milestones.map((m) => ({
      id: m.id,
      title: `Milestone: ${m.title}`,
      startDate: String(m.due_date).slice(0, 10),
      endDate: String(m.due_date).slice(0, 10),
      baselineEndDate: String(m.original_due_date).slice(0, 10),
      isMilestone: true,
    })),
  ];

  return (
    <div>
      <PageHeader
        eyebrow={detail.project.project_code ?? "Project Workspace"}
        title={detail.project.name}
        description={detail.project.description ?? undefined}
        actions={
          <>
            <ScheduleHealthBadge health={detail.schedule.health} />
            <Button size="sm" variant="secondary" onClick={() => setArchiveConfirm(true)}>
              <Archive className="h-3.5 w-3.5" />
              {detail.project.archived_at ? "Restore" : "Archive"}
            </Button>
            {!detail.project.archived_at && (
              <Button size="sm" onClick={() => setTaskModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add task
              </Button>
            )}
          </>
        }
      />

      <div
        role="tablist"
        aria-label="Project workspace tabs"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-[var(--border-default)] pb-px"
      >
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              tab === item
                ? "border-[var(--accent-bar)] text-[var(--text-main)]"
                : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === "Overview" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs text-[var(--text-subtle)]">
              <TextDecode text={`PROGRESS · ${detail.project.progress_method.toUpperCase()}`} />
            </p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">
              <NumberOdometer value={detail.progress.percent} suffix="%" />
            </p>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                style={{ width: `${detail.progress.percent}%`, background: "var(--primary)" }}
                className="h-full rounded-full transition-[width] duration-500 ease-out"
              />
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
              <NumberOdometer value={detail.progress.completedCount} /> / {detail.progress.applicableCount} items complete
            </p>
            {detail.progress.blockers.map((b) => (
              <p key={b} className="mt-2 text-xs text-[var(--warning)]">{b}</p>
            ))}
          </Card>
          <Card className="p-5">
            <p className="text-xs text-[var(--text-subtle)]">Schedule</p>
            <p className="mt-2 font-mono text-lg font-semibold tabular-nums">
              {detail.project.due_date ? String(detail.project.due_date).slice(0, 10) : "No deadline set"}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              Original: {detail.project.original_due_date ? String(detail.project.original_due_date).slice(0, 10) : "—"}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs text-[var(--text-subtle)]">Team & Risks</p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <AvatarFanOut
                members={detail.members.map((m) => ({
                  id: m.user_id,
                  name: m.display_name || m.email || "Member",
                  subtitle: m.project_role,
                }))}
              />
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                <NumberOdometer value={detail.risks.length} /> risk{detail.risks.length === 1 ? "" : "s"}
              </span>
            </div>
          </Card>
        </div>
      )}

      {tab === "Board" && (
        <KanbanBoard
          tasks={detail.tasks}
          onTaskMove={moveTask}
          onTaskClick={(task) => setSelectedTask(task)}
        />
      )}

      {tab === "Tasks" && (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
              </tr>
            </thead>
            <tbody>
              {detail.tasks.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => setSelectedTask(t)}
                  className="cursor-pointer border-b border-[var(--border-default)] last:border-0 hover:bg-[var(--bg-subtle)]/50"
                >
                  <td className="px-4 py-3 font-medium">{t.title}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{t.stage_key}</td>
                  <td className="px-4 py-3"><Badge tone="neutral">{t.status.replace(/_/g, " ")}</Badge></td>
                  <td className="px-4 py-3 text-xs capitalize text-[var(--text-muted)]">{t.priority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "Timeline" && <GanttTimeline items={timelineItems} />}

      {tab === "Calendar" && <ProjectCalendarTab projectId={detail.project.id} />}

      {tab === "Chat" && (
        <ProjectChatTab projectId={detail.project.id} projectName={detail.project.name} />
      )}

      {tab === "Files" && (
        <ProjectFileExplorer
          projectId={detail.project.id}
          projectName={detail.project.name}
          compact
        />
      )}

      {tab === "Documents" && <ProjectDocumentsTab projectId={detail.project.id} />}

      {tab === "Approvals" && <ProjectApprovalsTab projectId={detail.project.id} />}

      {tab === "Members" && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Project Members</h2>
            <AvatarFanOut
              members={detail.members.map((m) => ({
                id: m.user_id,
                name: m.display_name || m.email || "Member",
                subtitle: m.project_role,
              }))}
            />
          </div>
          <ul className="divide-y divide-[var(--border-default)] text-sm">
            {detail.members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between py-2.5">
                <span>{m.display_name || m.email || m.user_id}</span>
                <Badge tone="primary">{m.project_role}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === "Activity" && <ProjectActivityTab projectId={detail.project.id} />}

      {tab === "Settings" && (
        <ProjectSettingsTab project={detail.project} onUpdated={() => void load()} />
      )}

      <SlideOverDrawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask?.title ?? "Task details"}
        subtitle={`Stage: ${selectedTask?.stage_key ?? ""} · Version v${selectedTask?.version ?? 1}`}
      >
        {selectedTask && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-[var(--text-subtle)]">Status</p>
                <div className="mt-1">
                  <Badge tone="primary">{selectedTask.status.replace(/_/g, " ")}</Badge>
                </div>
              </div>
              <div>
                <p className="text-xs text-[var(--text-subtle)]">Priority</p>
                <p className="mt-1 font-medium capitalize">{selectedTask.priority}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-subtle)]">Start date</p>
                <p className="mt-1 font-mono text-xs tabular-nums">
                  {selectedTask.start_date ? String(selectedTask.start_date).slice(0, 10) : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-subtle)]">Due date</p>
                <p className="mt-1 font-mono text-xs tabular-nums">
                  {selectedTask.due_date ? String(selectedTask.due_date).slice(0, 10) : "—"}
                </p>
              </div>
            </div>
            <div className="border-t border-[var(--border-default)] pt-4">
              <p className="mb-2 text-xs font-medium text-[var(--text-subtle)]">Move stage</p>
              <div className="flex flex-wrap gap-1.5">
                {(["todo", "in_progress", "in_review", "done"] as const).map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant={selectedTask.status === status ? "primary" : "secondary"}
                    onClick={() => {
                      void moveTask(selectedTask.id, status, status, selectedTask.version);
                      setSelectedTask(null);
                    }}
                  >
                    {status.replace(/_/g, " ")}
                  </Button>
                ))}
              </div>
            </div>
            <TaskInspectorExtras taskId={selectedTask.id} />
            <div className="border-t border-[var(--border-default)] pt-4">
              <Button
                variant="danger"
                size="sm"
                disabled={deletingTask}
                onClick={() => void deleteTask(selectedTask.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingTask ? "Deleting..." : "Delete task"}
              </Button>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <ConfirmDialog
        open={archiveConfirm}
        title={detail.project.archived_at ? "Restore project?" : "Archive project?"}
        description={
          detail.project.archived_at
            ? "Restoring makes tasks and schedules editable again."
            : "Archived projects become read-only until restored by an authorised manager."
        }
        confirmLabel={detail.project.archived_at ? "Restore" : "Archive project"}
        danger={!detail.project.archived_at}
        onConfirm={() => void confirmArchiveToggle()}
        onCancel={() => setArchiveConfirm(false)}
      />

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Create task">
        <form onSubmit={createTask} className="space-y-4">
          <div>
            <label htmlFor="t-title" className="block text-xs font-medium">Title</label>
            <Input id="t-title" required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} className="mt-1.5" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="t-priority" className="block text-xs font-medium">Priority</label>
              <Select id="t-priority" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)} className="mt-1.5">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label htmlFor="t-start" className="block text-xs font-medium">Start date</label>
              <Input id="t-start" type="date" value={taskStart} onChange={(e) => setTaskStart(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <div>
            <label htmlFor="t-due" className="block text-xs font-medium">Due date</label>
            <Input id="t-due" type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="mt-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTaskModal(false)}>Cancel</Button>
            <Button type="submit" disabled={creatingTask}>{creatingTask ? "Creating..." : "Create task"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function ProjectWorkspacePage() {
  return (
    <Suspense fallback={<SkeletonGrid count={4} />}>
      <ProjectWorkspaceContent />
    </Suspense>
  );
}
