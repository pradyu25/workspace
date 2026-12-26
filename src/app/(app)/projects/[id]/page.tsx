"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Archive, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  ScheduleHealthBadge,
  Select,
  SkeletonGrid,
} from "@/components/ui/primitives";
import { KanbanBoard, type KanbanTask } from "@/components/kanban/kanban-board";
import { GanttTimeline } from "@/components/timeline/gantt-timeline";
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
  tasks: KanbanTask[];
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
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [taskStart, setTaskStart] = useState("");
  const [taskDue, setTaskDue] = useState("");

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
    return () => { active = false; };
  }, [params.id]);

  async function createTask(event: FormEvent) {
    event.preventDefault();
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: params.id,
        title: taskTitle,
        priority: taskPriority,
        startDate: taskStart || null,
        dueDate: taskDue ? new Date(taskDue).toISOString() : null,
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

  async function toggleArchive() {
    if (!detail) return;
    const res = await fetch(`/api/projects/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: !detail.project.archived_at }),
    });
    if (res.ok) {
      notify(detail.project.archived_at ? "Project restored" : "Project archived", undefined, "success");
      void load();
    }
  }

  if (loading) return <SkeletonGrid count={4} />;
  if (error || !detail) return <ErrorBanner message={error || "Project not found"} onRetry={load} />;

  const timelineItems = [
    ...detail.tasks
      .filter((t) => t.due_date)
      .map((t) => {
        const end = String(t.due_date).slice(0, 10);
        return { id: t.id, title: t.title, startDate: end, endDate: end };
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
            <Button size="sm" variant="secondary" onClick={toggleArchive}>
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
                ? "border-[var(--primary)] text-[var(--primary)]"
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
            <p className="text-xs text-[var(--text-subtle)]">Calculated Progress ({detail.project.progress_method})</p>
            <p className="mt-2 text-3xl font-semibold">{detail.progress.percent.toFixed(0)}%</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {detail.progress.completedCount} / {detail.progress.applicableCount} items complete
            </p>
            {detail.progress.blockers.map((b) => (
              <p key={b} className="mt-2 text-xs text-[var(--warning)]">{b}</p>
            ))}
          </Card>
          <Card className="p-5">
            <p className="text-xs text-[var(--text-subtle)]">Schedule</p>
            <p className="mt-2 text-lg font-semibold">{detail.project.due_date ? String(detail.project.due_date).slice(0, 10) : "No deadline set"}</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Original: {detail.project.original_due_date ? String(detail.project.original_due_date).slice(0, 10) : "—"}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs text-[var(--text-subtle)]">Members & Risks</p>
            <p className="mt-2 text-lg font-semibold">{detail.members.length} members · {detail.risks.length} risks</p>
          </Card>
        </div>
      )}

      {tab === "Board" && <KanbanBoard tasks={detail.tasks} onTaskMove={moveTask} />}

      {tab === "Tasks" && (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
              </tr>
            </thead>
            <tbody>
              {detail.tasks.map((t) => (
                <tr key={t.id} className="border-b border-[var(--border-default)] last:border-0">
                  <td className="px-4 py-3 font-medium">{t.title}</td>
                  <td className="px-4 py-3 text-[var(--text-muted)]">{t.stage_key}</td>
                  <td className="px-4 py-3"><Badge tone="neutral">{t.status}</Badge></td>
                  <td className="px-4 py-3 capitalize text-[var(--text-muted)]">{t.priority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "Timeline" && <GanttTimeline items={timelineItems} />}

      {tab === "Members" && (
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-3">Project Members</h2>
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

      {(tab === "Calendar" || tab === "Chat" || tab === "Files" || tab === "Documents" || tab === "Approvals" || tab === "Activity" || tab === "Settings") && (
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[var(--text-main)]">{tab}</h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Open the dedicated workspace module filtered to this project:
          </p>
          <div className="mt-4">
            <Link
              href={
                tab === "Chat"
                  ? "/messages"
                  : tab === "Activity"
                  ? "/admin"
                  : tab === "Settings"
                  ? "/settings"
                  : `/${tab.toLowerCase()}`
              }
            >
              <Button variant="secondary">Go to {tab}</Button>
            </Link>
          </div>
        </Card>
      )}

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Create task">
        <form onSubmit={createTask} className="space-y-4">
          <div>
            <label htmlFor="t-title" className="block text-sm font-medium">Title</label>
            <Input id="t-title" required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="t-priority" className="block text-sm font-medium">Priority</label>
              <Select id="t-priority" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)} className="mt-1">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label htmlFor="t-start" className="block text-sm font-medium">Start date</label>
              <Input id="t-start" type="date" value={taskStart} onChange={(e) => setTaskStart(e.target.value)} className="mt-1" />
            </div>
          </div>
          <div>
            <label htmlFor="t-due" className="block text-sm font-medium">Due date</label>
            <Input id="t-due" type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="mt-1" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTaskModal(false)}>Cancel</Button>
            <Button type="submit">Create task</Button>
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
