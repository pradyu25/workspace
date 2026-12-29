"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Download, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface CalendarPayload {
  events: Array<{
    id: string;
    title: string;
    event_type: string;
    starts_at: string;
    ends_at: string;
    timezone: string;
    agenda: string | null;
  }>;
  milestones: Array<{ id: string; title: string; due_date: string }>;
  projectDeadlines: Array<{ id: string; title: string; due_date: string; status: string }>;
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export default function CalendarPage() {
  const { notify } = useToast();
  const [data, setData] = useState<CalendarPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<"month" | "list">("month");
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  });
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<{ id: string; title: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState("meeting");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [agenda, setAgenda] = useState("");

  function toLocalInputValue(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const offsetMs = d.getTimezoneOffset() * 60_000;
    return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setEventType("meeting");
    setStartsAt("");
    setEndsAt("");
    setAgenda("");
  }

  function openCreateModal() {
    resetForm();
    setOpen(true);
  }

  function openEditModal(ev: CalendarPayload["events"][number]) {
    setEditingId(ev.id);
    setTitle(ev.title);
    setEventType(ev.event_type);
    setStartsAt(toLocalInputValue(ev.starts_at));
    setEndsAt(toLocalInputValue(ev.ends_at));
    setAgenda(ev.agenda ?? "");
    setOpen(true);
  }

  async function load() {
    setError("");
    try {
      const res = await fetch("/api/calendar");
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Unable to load calendar");
      else setData(body.data);
    } catch {
      setError("Unable to load calendar");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/calendar")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load calendar");
        else setData(body.data);
      })
      .catch(() => {
        if (active) setError("Unable to load calendar");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitEvent(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      notify("Invalid schedule", "End time must be after start time.", "error");
      return;
    }
    setSaving(true);
    try {
      const url = editingId ? `/api/calendar/${editingId}` : "/api/calendar";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          eventType,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          agenda: agenda.trim() || (editingId ? null : undefined),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        return notify(editingId ? "Failed to update event" : "Failed to create event", body.error, "error");
      }
      notify(editingId ? "Event updated" : "Event scheduled", title, "success");
      setOpen(false);
      resetForm();
      void load();
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteEvent() {
    if (!deletingEvent) return;
    const res = await fetch(`/api/calendar/${deletingEvent.id}`, { method: "DELETE" });
    const body = await res.json();
    if (!res.ok) {
      notify("Delete failed", body.error ?? "Unable to delete event", "error");
    } else {
      notify("Event deleted", deletingEvent.title, "success");
      void load();
    }
    setDeletingEvent(null);
  }

  function exportIcs() {
    if (!data) return;
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Peerup Collective//Calendar//EN"];
    for (const ev of data.events) {
      const start = new Date(ev.starts_at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      const end = new Date(ev.ends_at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${ev.id}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        `SUMMARY:${escapeIcs(ev.title)}`,
        ...(ev.agenda ? [`DESCRIPTION:${escapeIcs(ev.agenda)}`] : []),
        "END:VEVENT"
      );
    }
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "peerup-calendar.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  const monthCells = useMemo(() => {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth();
    const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: Array<{ dateKey: string | null; day: number | null }> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push({ dateKey: null, day: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ dateKey, day: d });
    }
    return cells;
  }, [cursor]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, Array<{ id: string; title: string; kind: "event" | "milestone" | "deadline" }>>();
    const push = (key: string, item: { id: string; title: string; kind: "event" | "milestone" | "deadline" }) => {
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    };
    for (const ev of data?.events ?? []) push(ev.starts_at.slice(0, 10), { id: ev.id, title: ev.title, kind: "event" });
    for (const m of data?.milestones ?? []) push(String(m.due_date).slice(0, 10), { id: m.id, title: m.title, kind: "milestone" });
    for (const d of data?.projectDeadlines ?? []) push(String(d.due_date).slice(0, 10), { id: d.id, title: d.title, kind: "deadline" });
    return map;
  }, [data]);

  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div>
      <PageHeader
        eyebrow="Schedule"
        title="Calendar & Meetings"
        description="Timezone-aware month grid, meetings, milestones, and project deadlines."
        actions={
          <>
            <div className="flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
              <Button size="sm" variant={view === "month" ? "primary" : "ghost"} onClick={() => setView("month")}>Month</Button>
              <Button size="sm" variant={view === "list" ? "primary" : "ghost"} onClick={() => setView("list")}>List</Button>
            </div>
            {data && (
              <Button variant="secondary" size="sm" onClick={exportIcs}>
                <Download className="h-3.5 w-3.5" />
                Export .ics
              </Button>
            )}
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              New event
            </Button>
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <div className="h-96 animate-pulse rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]" />
      ) : view === "month" ? (
        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{monthLabel}</h2>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="secondary"
                aria-label="Previous month"
                onClick={() => setCursor((c) => new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth() - 1, 1)))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                aria-label="Next month"
                onClick={() => setCursor((c) => new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + 1, 1)))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] pb-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell, idx) => {
              const items = cell.dateKey ? eventsByDay.get(cell.dateKey) ?? [] : [];
              return (
                <div
                  key={idx}
                  className={`min-h-[86px] rounded-lg border p-1.5 text-left ${
                    cell.day ? "border-[var(--border-default)] bg-[var(--bg-surface)]" : "border-transparent bg-transparent"
                  }`}
                >
                  {cell.day && (
                    <>
                      <span className="font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">{cell.day}</span>
                      <div className="mt-1 space-y-1">
                        {items.slice(0, 2).map((item) => (
                          <p
                            key={`${item.kind}-${item.id}`}
                            className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              item.kind === "milestone"
                                ? "bg-[var(--review-soft)] text-[var(--review)]"
                                : item.kind === "deadline"
                                ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                                : "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                            }`}
                            title={item.title}
                          >
                            {item.title}
                          </p>
                        ))}
                        {items.length > 2 && (
                          <p className="px-1 text-[9px] text-[var(--text-subtle)]">+{items.length - 2} more</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold">Scheduled Events & Meetings</h2>
            {!data || data.events.length === 0 ? (
              <EmptyState icon={<CalendarIcon className="h-5 w-5" />} title="No events scheduled" description="Schedule a meeting or milestone event to share with your team." />
            ) : (
              <ul className="divide-y divide-[var(--border-default)] text-sm">
                {data.events.map((ev) => (
                  <li key={ev.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--text-main)]">{ev.title}</p>
                      <p className="font-mono text-[11px] text-[var(--text-subtle)]">{new Date(ev.starts_at).toLocaleString()}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone="primary">{ev.event_type}</Badge>
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        aria-label={`Edit ${ev.title}`}
                        className="rounded-lg p-1.5 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingEvent({ id: ev.id, title: ev.title })}
                        aria-label={`Delete ${ev.title}`}
                        className="rounded-lg p-1.5 text-[var(--text-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold">Upcoming Deadlines & Milestones</h2>
            {!data || (data.milestones.length === 0 && data.projectDeadlines.length === 0) ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">No project deadlines or milestones found.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-default)] text-sm">
                {data.projectDeadlines.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span>{d.title}</span>
                    <span className="font-mono text-xs text-[var(--text-subtle)]">{String(d.due_date).slice(0, 10)}</span>
                  </li>
                ))}
                {data.milestones.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span>{m.title}</span>
                    <Badge tone="review">{String(m.due_date).slice(0, 10)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          resetForm();
        }}
        title={editingId ? "Edit event" : "Schedule event"}
      >
        <form onSubmit={submitEvent} className="space-y-4">
          <div>
            <label htmlFor="ev-title" className="block text-xs font-medium">Title</label>
            <Input id="ev-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="ev-type" className="block text-xs font-medium">Type</label>
            <Select id="ev-type" value={eventType} onChange={(e) => setEventType(e.target.value)} className="mt-1.5">
              <option value="meeting">Meeting</option>
              <option value="milestone">Milestone</option>
              <option value="deadline">Deadline</option>
              <option value="holiday">Holiday</option>
              <option value="personal">Personal</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-start" className="block text-xs font-medium">Start</label>
              <Input id="ev-start" type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <label htmlFor="ev-end" className="block text-xs font-medium">End</label>
              <Input id="ev-end" type="datetime-local" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <div>
            <label htmlFor="ev-agenda" className="block text-xs font-medium">Agenda</label>
            <Textarea id="ev-agenda" rows={3} value={agenda} onChange={(e) => setAgenda(e.target.value)} className="mt-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (editingId ? "Saving..." : "Scheduling...") : editingId ? "Save changes" : "Schedule"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingEvent)}
        title={`Delete ${deletingEvent?.title ?? "event"}?`}
        description="This removes the scheduled calendar event permanently for the organisation."
        confirmLabel="Delete event"
        danger
        onCancel={() => setDeletingEvent(null)}
        onConfirm={confirmDeleteEvent}
      />
    </div>
  );
}
