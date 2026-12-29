"use client";

import { FormEvent, useEffect, useState } from "react";
import { Calendar as CalendarIcon, Download, Plus } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface CalendarPayload {
  events: Array<{ id: string; title: string; event_type: string; starts_at: string; ends_at: string; timezone: string; agenda: string | null }>;
  milestones: Array<{ id: string; title: string; due_date: string }>;
  projectDeadlines: Array<{ id: string; title: string; due_date: string; status: string }>;
}

export default function CalendarPage() {
  const { notify } = useToast();
  const [data, setData] = useState<CalendarPayload | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState("meeting");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [agenda, setAgenda] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/calendar");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load calendar");
    else setData(body.data);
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
      .catch(() => { if (active) setError("Unable to load calendar"); });
    return () => { active = false; };
  }, []);

  async function createEvent(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        eventType,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        agenda: agenda || undefined,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Failed to create event", body.error, "error");
    notify("Event scheduled", title, "success");
    setOpen(false);
    setTitle("");
    void load();
  }

  function exportIcs() {
    if (!data) return;
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Peerup Collective//Calendar//EN"];
    for (const ev of data.events) {
      const start = new Date(ev.starts_at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      const end = new Date(ev.ends_at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      lines.push("BEGIN:VEVENT", `UID:${ev.id}`, `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${ev.title}`, "END:VEVENT");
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

  return (
    <div>
      <PageHeader
        eyebrow="Schedule"
        title="Calendar & Meetings"
        description="Timezone-aware organisation events, meetings, milestones, and project deadlines."
        actions={
          <>
            {data && (
              <Button variant="secondary" size="sm" onClick={exportIcs}>
                <Download className="h-3.5 w-3.5" />
                Export .ics
              </Button>
            )}
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New event
            </Button>
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-3">Scheduled Events & Meetings</h2>
          {!data || data.events.length === 0 ? (
            <EmptyState icon={<CalendarIcon className="h-6 w-6" />} title="No events scheduled" description="Schedule a meeting or milestone event to share with your team." />
          ) : (
            <ul className="divide-y divide-[var(--border-default)] text-sm">
              {data.events.map((ev) => (
                <li key={ev.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-[var(--text-main)]">{ev.title}</p>
                    <p className="text-xs text-[var(--text-subtle)]">{new Date(ev.starts_at).toLocaleString()} ({ev.timezone})</p>
                  </div>
                  <Badge tone="primary">{ev.event_type}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-3">Upcoming Deadlines & Milestones</h2>
          {!data || (data.milestones.length === 0 && data.projectDeadlines.length === 0) ? (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">No project deadlines or milestones found.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-default)] text-sm">
              {data.projectDeadlines.map((d) => (
                <li key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span>{d.title}</span>
                  <span className="text-xs text-[var(--text-subtle)]">{String(d.due_date).slice(0, 10)}</span>
                </li>
              ))}
              {data.milestones.map((m) => (
                <li key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span>{m.title}</span>
                  <Badge tone="review">{String(m.due_date).slice(0, 10)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Schedule event">
        <form onSubmit={createEvent} className="space-y-4">
          <div>
            <label htmlFor="ev-title" className="block text-sm font-medium">Title</label>
            <Input id="ev-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label htmlFor="ev-type" className="block text-sm font-medium">Type</label>
            <Select id="ev-type" value={eventType} onChange={(e) => setEventType(e.target.value)} className="mt-1">
              <option value="meeting">Meeting</option>
              <option value="milestone">Milestone</option>
              <option value="deadline">Deadline</option>
              <option value="holiday">Holiday</option>
              <option value="personal">Personal</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-start" className="block text-sm font-medium">Start</label>
              <Input id="ev-start" type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label htmlFor="ev-end" className="block text-sm font-medium">End</label>
              <Input id="ev-end" type="datetime-local" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1" />
            </div>
          </div>
          <div>
            <label htmlFor="ev-agenda" className="block text-sm font-medium">Agenda</label>
            <Textarea id="ev-agenda" rows={3} value={agenda} onChange={(e) => setAgenda(e.target.value)} className="mt-1" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Schedule</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
