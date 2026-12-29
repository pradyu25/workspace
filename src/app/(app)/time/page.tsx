"use client";

import { FormEvent, useEffect, useState } from "react";
import { Clock, Download, Play, Plus, Square, Trash2 } from "lucide-react";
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
} from "@/components/ui/primitives";
import { buildCsv } from "@/lib/utils";
import { useToast } from "@/components/providers";

interface TimeEntry {
  id: string;
  project_id: string;
  project_name: string;
  task_id: string | null;
  task_title: string | null;
  user_name: string | null;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  note: string | null;
  is_manual: boolean;
  is_billable: boolean;
}

interface TimePayload {
  entries: TimeEntry[];
  activeTimer: TimeEntry | null;
  summary: { totalMinutes: number; billableMinutes: number; nonBillableMinutes: number };
}

function fmtHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export default function TimeTrackingPage() {
  const { notify } = useToast();
  const [data, setData] = useState<TimePayload | null>(null);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);

  const [timerProjectId, setTimerProjectId] = useState("");
  const [timerNote, setTimerNote] = useState("");
  const [timerBillable, setTimerBillable] = useState(true);

  const [manualOpen, setManualOpen] = useState(false);
  const [mProjectId, setMProjectId] = useState("");
  const [mMinutes, setMMinutes] = useState("60");
  const [mNote, setMNote] = useState("");
  const [mBillable, setMBillable] = useState(true);

  async function refresh() {
    setError("");
    try {
      const [tRes, pRes] = await Promise.all([fetch("/api/time-entries"), fetch("/api/projects")]);
      const tBody = await tRes.json();
      if (!tRes.ok) setError(tBody.error ?? "Unable to load time entries");
      else setData(tBody.data);
      if (pRes.ok) {
        const pList = (await pRes.json()).data ?? [];
        setProjects(pList);
        if (pList[0]) {
          setTimerProjectId((prev) => prev || pList[0].id);
          setMProjectId((prev) => prev || pList[0].id);
        }
      }
    } catch {
      setError("Unable to load time entries");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/time-entries"), fetch("/api/projects")])
      .then(async ([tRes, pRes]) => {
        const tBody = await tRes.json();
        if (!active) return;
        if (!tRes.ok) setError(tBody.error ?? "Unable to load time entries");
        else setData(tBody.data);
        if (pRes.ok && active) {
          const pList = (await pRes.json()).data ?? [];
          setProjects(pList);
          if (pList[0]) {
            setTimerProjectId(pList[0].id);
            setMProjectId(pList[0].id);
          }
        }
      })
      .catch(() => {
        if (active) setError("Unable to load time entries");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const started = data?.activeTimer?.started_at;
    if (!started) return;
    const startMs = new Date(started).getTime();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [data?.activeTimer?.started_at]);

  async function startTimer() {
    if (!timerProjectId) return notify("Select a project first", undefined, "error");
    const res = await fetch("/api/time-entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: timerProjectId,
        note: timerNote.trim() || undefined,
        isManual: false,
        isBillable: timerBillable,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not start timer", body.error, "error");
    setTimerNote("");
    notify("Timer running", undefined, "success");
    void refresh();
  }

  async function stopTimer(id: string) {
    const res = await fetch(`/api/time-entries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stop: true }),
    });
    if (!res.ok) return notify("Could not stop timer", undefined, "error");
    setElapsedSec(0);
    notify("Time logged", undefined, "success");
    void refresh();
  }

  async function logManual(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/time-entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: mProjectId,
        durationMinutes: Number(mMinutes),
        note: mNote.trim() || undefined,
        isManual: true,
        isBillable: mBillable,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not save entry", body.error, "error");
    setManualOpen(false);
    setMNote("");
    notify("Manual entry saved", undefined, "success");
    void refresh();
  }

  async function deleteEntry(id: string) {
    const res = await fetch(`/api/time-entries/${id}`, { method: "DELETE" });
    if (!res.ok) return notify("Delete failed", undefined, "error");
    void refresh();
  }

  function exportCsv() {
    if (!data) return;
    const csv = buildCsv(
      ["Date", "Project", "Task", "Minutes", "Billable", "Note"],
      data.entries.map((e) => [
        String(e.started_at).slice(0, 10),
        e.project_name,
        e.task_title ?? "",
        e.duration_minutes,
        e.is_billable ? "Yes" : "No",
        e.note ?? "",
      ])
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "peerup-timesheet.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const h = Math.floor(elapsedSec / 3600);
  const m = Math.floor((elapsedSec % 3600) / 60);
  const s = elapsedSec % 60;

  return (
    <div>
      <PageHeader
        eyebrow="Time & Billing"
        title="Time Tracking"
        description="Run live timers, log manual hours, track billable utilization, and export clean timesheets."
        actions={
          <>
            {data && data.entries.length > 0 && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            )}
            <Button size="sm" onClick={() => setManualOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Log hours
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      <Card className="mb-6 p-5">
        {data?.activeTimer ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="live-dot" />
              <div>
                <p className="text-sm font-semibold text-[var(--text-main)]">
                  {data.activeTimer.project_name}
                  {data.activeTimer.task_title ? ` · ${data.activeTimer.task_title}` : ""}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {data.activeTimer.note || "Active session running"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-main)]">
                {String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
              </span>
              <Button variant="danger" size="sm" onClick={() => void stopTimer(data.activeTimer!.id)}>
                <Square className="h-3.5 w-3.5" />
                Stop
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-56">
              <Select aria-label="Project" value={timerProjectId} onChange={(e) => setTimerProjectId(e.target.value)}>
                {projects.length === 0 && <option value="">No projects yet</option>}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </div>
            <Input
              value={timerNote}
              onChange={(e) => setTimerNote(e.target.value)}
              placeholder="What are you working on?"
              className="flex-1 min-w-[200px]"
            />
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={timerBillable}
                onChange={(e) => setTimerBillable(e.target.checked)}
                className="accent-[var(--primary)]"
              />
              Billable
            </label>
            <Button onClick={() => void startTimer()} disabled={!timerProjectId}>
              <Play className="h-3.5 w-3.5" />
              Start timer
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 tabular-nums">
            <Card className="p-5">
              <p className="text-xs text-[var(--text-subtle)]">Total Logged</p>
              <p className="mt-2 font-mono text-2xl font-semibold">{fmtHours(data?.summary.totalMinutes ?? 0)}</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs text-[var(--text-subtle)]">Billable Hours</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-[var(--success)]">
                {fmtHours(data?.summary.billableMinutes ?? 0)}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs text-[var(--text-subtle)]">Non-Billable Hours</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-muted)]">
                {fmtHours(data?.summary.nonBillableMinutes ?? 0)}
              </p>
            </Card>
          </div>

          <Card className="overflow-x-auto">
            {!data || data.entries.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No time logged yet"
                description="Start the live timer above or add a manual timesheet entry."
              />
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Project / Task</th>
                    <th className="px-4 py-3">Note</th>
                    <th className="px-4 py-3">Billing</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {data.entries.map((e) => (
                    <tr key={e.id} className="border-b border-[var(--border-default)] last:border-0">
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-subtle)]">
                        {String(e.started_at).slice(0, 10)}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {e.project_name}
                        {e.task_title && <span className="block text-xs font-normal text-[var(--text-muted)]">{e.task_title}</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{e.note || "—"}</td>
                      <td className="px-4 py-3">
                        <Badge tone={e.is_billable ? "success" : "neutral"}>
                          {e.is_billable ? "Billable" : "Internal"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-medium">
                        {e.ended_at ? fmtHours(e.duration_minutes) : "Running"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          aria-label="Delete time entry"
                          onClick={() => void deleteEntry(e.id)}
                          className="rounded p-1.5 text-[var(--text-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      <Modal open={manualOpen} onClose={() => setManualOpen(false)} title="Log manual hours">
        <form onSubmit={logManual} className="space-y-4">
          <div>
            <label htmlFor="tm-proj" className="block text-xs font-medium">Project</label>
            <Select id="tm-proj" required value={mProjectId} onChange={(e) => setMProjectId(e.target.value)} className="mt-1.5">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="tm-min" className="block text-xs font-medium">Duration (minutes)</label>
            <Input id="tm-min" type="number" min={1} max={1440} required value={mMinutes} onChange={(e) => setMMinutes(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="tm-note" className="block text-xs font-medium">Note</label>
            <Input id="tm-note" value={mNote} onChange={(e) => setMNote(e.target.value)} className="mt-1.5" />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={mBillable} onChange={(e) => setMBillable(e.target.checked)} className="accent-[var(--primary)]" />
            Mark as billable
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setManualOpen(false)}>Cancel</Button>
            <Button type="submit">Save entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
