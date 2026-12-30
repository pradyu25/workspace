"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  ScheduleHealthBadge,
  Select,
  SkeletonGrid,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { CheckmarkDraw } from "@/components/ui/motion-primitives";
import type { ScheduleHealth } from "@/lib/domain/deadlines";

interface TaskAssignee {
  user_id: string;
  display_name: string | null;
  email: string | null;
}

interface TaskRow {
  id: string;
  project_id: string | null;
  project_name: string | null;
  team_id: string | null;
  team_name: string | null;
  is_daily: boolean;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  blocked_reason: string | null;
  version: number;
  assignees: TaskAssignee[];
  schedule: { health: ScheduleHealth; isOverdue: boolean };
}

interface NotificationRow {
  id: string;
  title: string;
  body: string | null;
  category: string;
  read_at: string | null;
  created_at: string;
}

interface ProjectOption {
  id: string;
  name: string;
}

interface TeamOption {
  id: string;
  name: string;
  members: TaskAssignee[];
}

interface MemberOption {
  user_id: string;
  display_name: string | null;
  email: string | null;
  status: string;
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function MyWorkContent() {
  const searchParams = useSearchParams();
  const initialTeamId = searchParams.get("teamId") ?? "all";
  const { notify } = useToast();

  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [scheduleFilter, setScheduleFilter] = useState<"all" | "overdue" | "due_today" | "blocked">(
    "all"
  );
  const [scopeFilter, setScopeFilter] = useState<"all" | "daily" | "project" | "independent">(
    "all"
  );
  const [teamFilter, setTeamFilter] = useState<string>(initialTeamId);

  // Create Task Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskScope, setTaskScope] = useState<"independent" | "project">("independent");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskTeamId, setTaskTeamId] = useState("");
  const [taskPriority, setTaskPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [taskDueDate, setTaskDueDate] = useState(todayIsoDate());
  const [taskIsDaily, setTaskIsDaily] = useState(true);
  const [taskAssigneeIds, setTaskAssigneeIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");
  const [addingQuick, setAddingQuick] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [tasksRes, notifRes, projectsRes, meRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/notifications"),
        fetch("/api/projects"),
        fetch("/api/auth/me"),
      ]);
      const tasksBody = await tasksRes.json();
      if (!tasksRes.ok) throw new Error(tasksBody.error ?? "Unable to load tasks");
      setTasks(tasksBody.data ?? []);

      if (notifRes.ok) {
        const notifBody = await notifRes.json();
        setNotifications(notifBody.data?.notifications ?? []);
      }
      if (projectsRes.ok) {
        const projectsBody = await projectsRes.json();
        setProjects(projectsBody.data ?? []);
      }
      if (meRes.ok) {
        const meBody = await meRes.json();
        const orgId = meBody.data?.activeOrganisationId as string | null;
        if (orgId) {
          const [teamsRes, membersRes] = await Promise.all([
            fetch(`/api/organisations/${orgId}/teams`),
            fetch(`/api/organisations/${orgId}/members`),
          ]);
          if (teamsRes.ok) {
            const teamsBody = await teamsRes.json();
            setTeams(teamsBody.data ?? []);
          }
          if (membersRes.ok) {
            const membersBody = await membersRes.json();
            setMembers(
              (membersBody.data?.members ?? []).filter((m: MemberOption) => m.status === "active")
            );
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load personal work");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [tasksRes, notifRes, projectsRes, meRes] = await Promise.all([
          fetch("/api/tasks"),
          fetch("/api/notifications"),
          fetch("/api/projects"),
          fetch("/api/auth/me"),
        ]);
        const tasksBody = await tasksRes.json();
        if (!active) return;
        if (!tasksRes.ok) throw new Error(tasksBody.error ?? "Unable to load tasks");
        setTasks(tasksBody.data ?? []);

        if (notifRes.ok) {
          const notifBody = await notifRes.json();
          if (active) setNotifications(notifBody.data?.notifications ?? []);
        }
        if (projectsRes.ok) {
          const projectsBody = await projectsRes.json();
          if (active) setProjects(projectsBody.data ?? []);
        }
        if (meRes.ok) {
          const meBody = await meRes.json();
          const orgId = meBody.data?.activeOrganisationId as string | null;
          if (orgId && active) {
            const [teamsRes, membersRes] = await Promise.all([
              fetch(`/api/organisations/${orgId}/teams`),
              fetch(`/api/organisations/${orgId}/members`),
            ]);
            if (teamsRes.ok && active) {
              const teamsBody = await teamsRes.json();
              setTeams(teamsBody.data ?? []);
            }
            if (membersRes.ok && active) {
              const membersBody = await membersRes.json();
              setMembers(
                (membersBody.data?.members ?? []).filter(
                  (m: MemberOption) => m.status === "active"
                )
              );
            }
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load personal work");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function toggleAssignee(userId: string) {
    setTaskAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function handleSelectTeam(nextTeamId: string) {
    setTaskTeamId(nextTeamId);
    if (nextTeamId) {
      const selected = teams.find((t) => t.id === nextTeamId);
      if (selected && selected.members?.length) {
        setTaskAssigneeIds(selected.members.map((m) => m.user_id));
      }
    }
  }

  async function createTask(e: FormEvent) {
    e.preventDefault();
    if (taskScope === "project" && !taskProjectId) {
      notify("Select a project", "Choose a project or switch to Independent task.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          description: taskDescription || undefined,
          projectId: taskScope === "project" ? taskProjectId : null,
          teamId: taskTeamId || null,
          isDaily: taskIsDaily,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          assigneeIds: taskAssigneeIds,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Could not create task", body.error ?? "Permission denied or invalid input", "error");
        return;
      }
      notify(taskIsDaily ? "Daily task created" : "Task created", taskTitle, "success");
      setTaskTitle("");
      setTaskDescription("");
      setTaskScope("independent");
      setTaskProjectId("");
      setTaskTeamId("");
      setTaskPriority("medium");
      setTaskDueDate(todayIsoDate());
      setTaskIsDaily(true);
      setTaskAssigneeIds([]);
      setCreateOpen(false);
      void load();
    } finally {
      setSubmitting(false);
    }
  }

  async function quickAddTask(e: FormEvent) {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || addingQuick) return;
    setAddingQuick(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          projectId: null,
          teamId: teamFilter !== "all" ? teamFilter : null,
          isDaily: true,
          priority: "medium",
          dueDate: todayIsoDate(),
          assigneeIds: [],
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Could not add task", body.error ?? "Permission denied or invalid input", "error");
        return;
      }
      setQuickTitle("");
      notify("Daily task added", title, "success");
      void load();
    } finally {
      setAddingQuick(false);
    }
  }

  async function toggleComplete(task: TaskRow) {
    if (togglingId === task.id) return;
    const prevStatus = task.status;
    const nextStatus = task.status === "done" ? "todo" : "done";
    setTogglingId(task.id);
    setTasks((prev) =>
      prev.map((row) => (row.id === task.id ? { ...row, status: nextStatus } : row))
    );
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, version: task.version }),
      });
      const body = await res.json();
      if (!res.ok) {
        setTasks((prev) =>
          prev.map((row) => (row.id === task.id ? { ...row, status: prevStatus } : row))
        );
        notify("Could not update task", body.error ?? "Conflict or permission denied", "error");
        return;
      }
      if (body.data?.version !== undefined) {
        setTasks((prev) =>
          prev.map((row) =>
            row.id === task.id
              ? { ...row, status: body.data.status ?? nextStatus, version: body.data.version }
              : row
          )
        );
      } else {
        void load();
      }
    } catch {
      setTasks((prev) =>
        prev.map((row) => (row.id === task.id ? { ...row, status: prevStatus } : row))
      );
      notify("Could not update task", "Network error", "error");
    } finally {
      setTogglingId(null);
    }
  }

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    void load();
  }

  const filteredTasks = tasks.filter((t) => {
    if (scheduleFilter === "overdue" && t.schedule?.health !== "overdue") return false;
    if (scheduleFilter === "due_today" && t.schedule?.health !== "due_today") return false;
    if (scheduleFilter === "blocked" && t.schedule?.health !== "blocked") return false;

    if (scopeFilter === "daily" && !t.is_daily) return false;
    if (scopeFilter === "project" && !t.project_id) return false;
    if (scopeFilter === "independent" && t.project_id) return false;

    if (teamFilter !== "all" && t.team_id !== teamFilter) return false;

    return true;
  });

  return (
    <div>
      <PageHeader
        eyebrow="Personal & Team Workspace"
        title="My Work & Daily Tasks"
        description="Track and assign daily tasks across projects or as standalone independent work items."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New daily task
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-5">
            <div className="mb-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-main)]">
                  Tasks ({filteredTasks.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "All"],
                      ["due_today", "Due today"],
                      ["overdue", "Overdue"],
                      ["blocked", "Blocked"],
                    ] as const
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      size="sm"
                      variant={scheduleFilter === key ? "primary" : "secondary"}
                      onClick={() => setScheduleFilter(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <form onSubmit={quickAddTask} className="flex items-center gap-2">
                <Input
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Quick-add a daily task due today..."
                  aria-label="Quick-add daily task"
                  className="h-9 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={addingQuick || !quickTitle.trim()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {addingQuick ? "Adding..." : "Add"}
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-3">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["all", "All scopes"],
                      ["daily", "Daily"],
                      ["project", "Project"],
                      ["independent", "Independent"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setScopeFilter(key)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                        scopeFilter === key
                          ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                          : "bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {teams.length > 0 && (
                  <div className="ml-auto w-44">
                    <Select
                      aria-label="Filter by team"
                      value={teamFilter}
                      onChange={(e) => setTeamFilter(e.target.value)}
                      className="h-8 text-xs"
                    >
                      <option value="all">All teams</option>
                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="No matching tasks"
                description="Create a daily project-related task or an independent task assigned to a team or member."
                action={
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    New daily task
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-[var(--border-default)]">
                {filteredTasks.map((t) => {
                  const isDone = t.status === "done";
                  return (
                    <li
                      key={t.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          disabled={togglingId === t.id}
                          onClick={() => void toggleComplete(t)}
                          aria-label={isDone ? `Reopen ${t.title}` : `Mark ${t.title} complete`}
                          className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors disabled:opacity-50 ${
                            isDone
                              ? "border-[var(--success)] bg-[var(--success)] text-white"
                              : "border-[var(--border-strong)] text-transparent hover:border-[var(--primary)]"
                          }`}
                        >
                          <CheckmarkDraw checked={isDone} />
                        </button>
                        <div className="min-w-0">
                          {t.project_id ? (
                            <Link
                              href={`/projects/${t.project_id}`}
                              className={`text-sm font-medium hover:text-[var(--primary-ink)] ${
                                isDone ? "line-through text-[var(--text-subtle)]" : "text-[var(--text-main)]"
                              }`}
                            >
                              {t.title}
                            </Link>
                          ) : (
                            <p
                              className={`text-sm font-medium ${
                                isDone ? "line-through text-[var(--text-subtle)]" : "text-[var(--text-main)]"
                              }`}
                            >
                              {t.title}
                            </p>
                          )}

                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-subtle)]">
                            {t.is_daily && <Badge tone="primary">Daily</Badge>}
                            {t.project_name ? (
                              <span>{t.project_name}</span>
                            ) : (
                              <Badge tone="review">Independent</Badge>
                            )}
                            {t.team_name && <Badge tone="neutral">{t.team_name}</Badge>}
                            {(t.assignees ?? []).length > 0 && (
                              <span>
                                · {(t.assignees ?? []).map((a) => a.display_name || a.email).join(", ")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="neutral">{t.priority}</Badge>
                        {t.schedule?.health && <ScheduleHealthBadge health={t.schedule.health} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Inbox</h2>
              {notifications.some((n) => !n.read_at) && (
                <Button size="sm" variant="ghost" onClick={markAllRead}>
                  Mark all read
                </Button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">
                No notifications yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={`rounded-lg border p-3 text-sm ${
                      n.read_at
                        ? "border-[var(--border-default)] bg-[var(--bg-surface)]"
                        : "border-[var(--primary)]/40 bg-[var(--primary-soft)]/50"
                    }`}
                  >
                    <p className="font-medium text-[var(--text-main)]">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{n.body}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New daily task"
        description="Create a project-related task or an independent task and assign it to a team or members."
      >
        <form onSubmit={createTask} className="space-y-4">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={taskScope === "independent" ? "primary" : "secondary"}
              onClick={() => setTaskScope("independent")}
            >
              Independent task
            </Button>
            <Button
              size="sm"
              variant={taskScope === "project" ? "primary" : "secondary"}
              onClick={() => setTaskScope("project")}
            >
              Project-related task
            </Button>
          </div>

          {taskScope === "project" && (
            <div>
              <label htmlFor="mw-project" className="block text-sm font-medium">
                Project
              </label>
              <Select
                id="mw-project"
                required
                value={taskProjectId}
                onChange={(e) => setTaskProjectId(e.target.value)}
                className="mt-1"
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label htmlFor="mw-title" className="block text-sm font-medium">
              Task title
            </label>
            <Input
              id="mw-title"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Send client follow-up emails"
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="mw-desc" className="block text-sm font-medium">
              Details (optional)
            </label>
            <Textarea
              id="mw-desc"
              rows={2}
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="mw-team" className="block text-sm font-medium">
                Team
              </label>
              <Select
                id="mw-team"
                value={taskTeamId}
                onChange={(e) => handleSelectTeam(e.target.value)}
                className="mt-1"
              >
                <option value="">No team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="mw-priority" className="block text-sm font-medium">
                Priority
              </label>
              <Select
                id="mw-priority"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}
                className="mt-1"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label htmlFor="mw-due" className="block text-sm font-medium">
                Due date
              </label>
              <Input
                id="mw-due"
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={taskIsDaily}
              onChange={(e) => setTaskIsDaily(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <span>Mark as daily task</span>
          </label>

          {members.length > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-medium">Assign to members</p>
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-default)] p-2.5">
                {members.map((m) => (
                  <label key={m.user_id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={taskAssigneeIds.includes(m.user_id)}
                      onChange={() => toggleAssignee(m.user_id)}
                      className="h-4 w-4 rounded"
                    />
                    <span className="truncate">{m.display_name || m.email}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Create task"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function MyWorkPage() {
  return (
    <Suspense fallback={<SkeletonGrid count={4} />}>
      <MyWorkContent />
    </Suspense>
  );
}
