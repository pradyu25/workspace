"use client";

import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Play, Plus, Zap } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonGrid,
  Textarea,
} from "@/components/ui/primitives";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useToast } from "@/components/providers";

interface SprintRow {
  id: string;
  project_id: string | null;
  project_name: string | null;
  name: string;
  goal: string | null;
  status: "planned" | "active" | "completed" | "cancelled";
  start_date: string;
  end_date: string;
  capacity_points: number;
  velocity_points: number | null;
  task_count: number;
  committed_points: number;
  completed_points: number;
  completed_task_count: number;
}

interface SprintTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  story_points: number;
}

interface ProjectOption {
  id: string;
  name: string;
}

export default function SprintsPage() {
  const { notify } = useToast();
  const [sprints, setSprints] = useState<SprintRow[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [allTasks, setAllTasks] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [selectedTasks, setSelectedTasks] = useState<SprintTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [projectId, setProjectId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [capacityPoints, setCapacityPoints] = useState("24");

  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [pickTaskId, setPickTaskId] = useState("");
  const [pickPoints, setPickPoints] = useState("3");

  const [completeOpen, setCompleteOpen] = useState(false);
  const [rolloverId, setRolloverId] = useState("");

  async function refresh() {
    setError("");
    try {
      const [spRes, pRes, tRes] = await Promise.all([
        fetch("/api/sprints"),
        fetch("/api/projects"),
        fetch("/api/tasks"),
      ]);
      const spBody = await spRes.json();
      if (!spRes.ok) {
        setError(spBody.error ?? "Unable to load sprints");
        return;
      }
      const list: SprintRow[] = spBody.data ?? [];
      setSprints(list);
      if (pRes.ok) setProjects((await pRes.json()).data ?? []);
      if (tRes.ok) setAllTasks((await tRes.json()).data ?? []);
      if (list[0]) setSelectedId((prev) => prev || list[0].id);
    } catch {
      setError("Unable to load sprints");
    } finally {
      setLoading(false);
    }
  }

  async function loadSprintDetail(id: string) {
    if (!id) return;
    const res = await fetch(`/api/sprints/${id}`);
    if (res.ok) {
      const body = await res.json();
      setSelectedTasks(body.data?.tasks ?? []);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/sprints"), fetch("/api/projects"), fetch("/api/tasks")])
      .then(async ([spRes, pRes, tRes]) => {
        const spBody = await spRes.json();
        if (!active) return;
        if (!spRes.ok) {
          setError(spBody.error ?? "Unable to load sprints");
          return;
        }
        const list: SprintRow[] = spBody.data ?? [];
        setSprints(list);
        if (pRes.ok && active) setProjects((await pRes.json()).data ?? []);
        if (tRes.ok && active) setAllTasks((await tRes.json()).data ?? []);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {
        if (active) setError("Unable to load sprints");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    fetch(`/api/sprints/${selectedId}`)
      .then(async (res) => {
        if (!res.ok || !active) return;
        const body = await res.json();
        if (active) setSelectedTasks(body.data?.tasks ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function createSprint(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/sprints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          goal: goal.trim() || undefined,
          projectId: projectId || null,
          startDate,
          endDate,
          capacityPoints: Number(capacityPoints) || 0,
        }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Could not create sprint", body.error, "error");
      notify("Sprint created", name, "success");
      setCreateOpen(false);
      setName("");
      setGoal("");
      setProjectId("");
      await refresh();
      if (body.data?.id) setSelectedId(body.data.id);
    } finally {
      setCreating(false);
    }
  }

  async function startSprint(id: string) {
    const res = await fetch(`/api/sprints/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not start sprint", body.error, "error");
    notify("Sprint started", undefined, "success");
    void refresh();
  }

  async function addTaskToSprint(e: FormEvent) {
    e.preventDefault();
    if (!selectedId || !pickTaskId) return;
    const res = await fetch(`/api/sprints/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addTaskId: pickTaskId, storyPoints: Number(pickPoints) || 1 }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Failed to add task", body.error, "error");
    setAddTaskOpen(false);
    setPickTaskId("");
    await loadSprintDetail(selectedId);
    void refresh();
  }

  async function completeSprint() {
    if (!selectedId) return;
    const res = await fetch(`/api/sprints/${selectedId}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rolloverToSprintId: rolloverId || null }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not complete sprint", body.error, "error");
    notify(
      "Sprint completed",
      `Velocity: ${body.data?.velocityPoints ?? 0} pts · Rolled over: ${body.data?.rolledOverCount ?? 0} tasks`,
      "success"
    );
    setCompleteOpen(false);
    setRolloverId("");
    void refresh();
  }

  const active = sprints.find((s) => s.id === selectedId);
  const velocityData = sprints
    .slice(0, 8)
    .reverse()
    .map((s) => ({
      name: s.name.length > 14 ? `${s.name.slice(0, 12)}…` : s.name,
      committed: Number(s.committed_points ?? 0),
      completed: Number(s.velocity_points ?? s.completed_points ?? 0),
    }));

  return (
    <div>
      <PageHeader
        eyebrow="Agile Cycles"
        title="Sprints & Velocity"
        description="Plan fixed-length cycles, track story points and velocity, and roll unfinished work forward cleanly."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New sprint
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : sprints.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Zap className="h-5 w-5" />}
            title="No sprints planned yet"
            description="Create your first sprint cycle to track velocity, capacity, and automatic task rollover."
            action={<Button onClick={() => setCreateOpen(true)}>Create first sprint</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
            <Card className="p-3">
              <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                Cycles
              </p>
              <div className="space-y-1.5">
                {sprints.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      s.id === selectedId
                        ? "border-[var(--accent-bar)] bg-[var(--primary-soft)]/50"
                        : "border-[var(--border-default)] hover:border-[var(--border-chrome)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[var(--text-main)]">{s.name}</span>
                      <Badge tone={s.status === "active" ? "primary" : s.status === "completed" ? "success" : "neutral"}>
                        {s.status}
                      </Badge>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                      {String(s.start_date).slice(0, 10)} → {String(s.end_date).slice(0, 10)}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
                      {s.completed_points} / {s.committed_points} pts
                    </p>
                  </button>
                ))}
              </div>
            </Card>

            <div className="space-y-6">
              {active && (
                <Card className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-default)] pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-main)]">{active.name}</h2>
                        <Badge tone={active.status === "active" ? "primary" : active.status === "completed" ? "success" : "neutral"}>
                          {active.status}
                        </Badge>
                      </div>
                      {active.goal && <p className="mt-1 text-sm text-[var(--text-muted)]">{active.goal}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {active.status !== "completed" && (
                        <Button size="sm" variant="secondary" onClick={() => setAddTaskOpen(true)}>
                          <Plus className="h-3.5 w-3.5" />
                          Add task
                        </Button>
                      )}
                      {active.status === "planned" && (
                        <Button size="sm" onClick={() => void startSprint(active.id)}>
                          <Play className="h-3.5 w-3.5" />
                          Start sprint
                        </Button>
                      )}
                      {active.status === "active" && (
                        <Button size="sm" onClick={() => setCompleteOpen(true)}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete & rollover
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 tabular-nums">
                    <div className="rounded-lg bg-[var(--bg-subtle)]/60 p-3">
                      <p className="text-[11px] text-[var(--text-subtle)]">Committed</p>
                      <p className="mt-1 text-xl font-semibold">{active.committed_points} pts</p>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-subtle)]/60 p-3">
                      <p className="text-[11px] text-[var(--text-subtle)]">Completed</p>
                      <p className="mt-1 text-xl font-semibold text-[var(--success)]">{active.completed_points} pts</p>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-subtle)]/60 p-3">
                      <p className="text-[11px] text-[var(--text-subtle)]">Capacity</p>
                      <p className="mt-1 text-xl font-semibold">{active.capacity_points} pts</p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                      Sprint Scope ({selectedTasks.length})
                    </h3>
                    {selectedTasks.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                        No tasks assigned to this sprint yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border-default)] text-sm">
                        {selectedTasks.map((t) => (
                          <li key={t.id} className="flex items-center justify-between gap-2 py-2.5">
                            <span className="truncate font-medium text-[var(--text-main)]">{t.title}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <Badge tone={t.status === "done" ? "success" : "neutral"}>
                                {t.status.replace(/_/g, " ")}
                              </Badge>
                              <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] tabular-nums">
                                {t.story_points} pts
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              )}

              <Card className="p-5">
                <h2 className="mb-4 text-sm font-semibold text-[var(--text-main)]">Velocity Trend (Committed vs Completed)</h2>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={velocityData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-default)" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--text-subtle)", fontSize: 11 }} />
                      <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--text-subtle)", fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--border-chrome)",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="committed" name="Committed" fill="var(--chart-secondary)" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="completed" name="Completed" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create sprint cycle">
        <form onSubmit={createSprint} className="space-y-4">
          <div>
            <label htmlFor="sp-name" className="block text-xs font-medium">Sprint name</label>
            <Input id="sp-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sprint 24 · Q1 Launch" className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="sp-proj" className="block text-xs font-medium">Project (optional)</label>
            <Select id="sp-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="mt-1.5">
              <option value="">Cross-project cycle</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sp-start" className="block text-xs font-medium">Start date</label>
              <Input id="sp-start" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <label htmlFor="sp-end" className="block text-xs font-medium">End date</label>
              <Input id="sp-end" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <div>
            <label htmlFor="sp-cap" className="block text-xs font-medium">Capacity points</label>
            <Input id="sp-cap" type="number" min={0} value={capacityPoints} onChange={(e) => setCapacityPoints(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="sp-goal" className="block text-xs font-medium">Sprint goal</label>
            <Textarea id="sp-goal" rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} className="mt-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create sprint"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={addTaskOpen} onClose={() => setAddTaskOpen(false)} title="Add task to sprint">
        <form onSubmit={addTaskToSprint} className="space-y-4">
          <div>
            <label htmlFor="sp-task" className="block text-xs font-medium">Task</label>
            <Select id="sp-task" required value={pickTaskId} onChange={(e) => setPickTaskId(e.target.value)} className="mt-1.5">
              <option value="">Select task...</option>
              {allTasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="sp-pts" className="block text-xs font-medium">Story points</label>
            <Input id="sp-pts" type="number" min={0} max={100} value={pickPoints} onChange={(e) => setPickPoints(e.target.value)} className="mt-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddTaskOpen(false)}>Cancel</Button>
            <Button type="submit">Add to sprint</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={completeOpen}
        onClose={() => setCompleteOpen(false)}
        title="Complete sprint & roll over tasks"
        description="Unfinished tasks can automatically move into another planned sprint."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="sp-roll" className="block text-xs font-medium">Roll unfinished tasks to</label>
            <Select id="sp-roll" value={rolloverId} onChange={(e) => setRolloverId(e.target.value)} className="mt-1.5">
              <option value="">Return to backlog (no rollover)</option>
              {sprints
                .filter((s) => s.id !== selectedId && s.status !== "completed")
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCompleteOpen(false)}>Cancel</Button>
            <Button onClick={() => void completeSprint()}>Complete sprint</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
