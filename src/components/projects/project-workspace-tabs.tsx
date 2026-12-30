"use client";

import { FormEvent, useEffect, useState } from "react";
import { Archive, Calendar as CalIcon, FileText, MessageSquare, Plus, Send, ShieldCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { DocEditor } from "@/components/editor/doc-editor";
import { useToast } from "@/components/providers";

/* ── Embedded Project Documents ─────────────────────────────────────────── */
export function ProjectDocumentsTab({ projectId }: { projectId: string }) {
  const { notify } = useToast();
  const [docs, setDocs] = useState<Array<{ id: string; title: string; version: number }>>([]);
  const [activeId, setActiveId] = useState("");
  const [activeTitle, setActiveTitle] = useState("");
  const [activeVersion, setActiveVersion] = useState(1);
  const [activeHtml, setActiveHtml] = useState("<p></p>");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  async function refresh() {
    const res = await fetch(`/api/documents?projectId=${encodeURIComponent(projectId)}`);
    if (res.ok) {
      const list = (await res.json()).data ?? [];
      setDocs(list);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/documents?projectId=${encodeURIComponent(projectId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (active && b?.data) setDocs(b.data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  async function openDoc(id: string) {
    const res = await fetch(`/api/documents/${id}`);
    if (!res.ok) return;
    const d = (await res.json()).data?.document;
    if (!d) return;
    setActiveId(d.id);
    setActiveTitle(d.title);
    setActiveVersion(Number(d.version ?? 1));
    setActiveHtml(d.content_html || "<p></p>");
  }

  async function createDoc(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        category: "project_doc",
        projectId,
        visibility: "project",
        contentHtml: `<h1>${title.trim()}</h1><p></p>`,
        contentText: title.trim(),
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not create document", body.error, "error");
    setTitle("");
    setOpen(false);
    await refresh();
    if (body.data?.id) void openDoc(body.data.id);
  }

  async function saveDoc(payload: { html: string; text: string; yjsUpdateBase64: string }) {
    if (!activeId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/documents/${activeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentHtml: payload.html,
          contentText: payload.text,
          yjsUpdateBase64: payload.yjsUpdateBase64,
          version: activeVersion,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Save failed", body.error, "error");
        return;
      }
      setActiveVersion(Number(body.data?.version ?? activeVersion + 1));
      notify("Saved", activeTitle, "success");
      void refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
      <Card className="p-3">
        <div className="mb-3 flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">Docs</span>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New
          </Button>
        </div>
        {loading ? (
          <div className="space-y-1.5">
            {[1, 2].map((i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />)}
          </div>
        ) : docs.length === 0 ? (
          <p className="px-2 py-4 text-xs text-[var(--text-muted)]">No project documents yet.</p>
        ) : (
          <div className="space-y-1">
            {docs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => void openDoc(d.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs ${
                  activeId === d.id ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary-ink)]" : "hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <span className="truncate">{d.title}</span>
                <Badge tone="neutral">v{d.version}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
      <div>
        {!activeId ? (
          <Card>
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Project Documents"
              description="Create specs, meeting notes, and handbooks scoped exclusively to this project."
              action={<Button size="sm" onClick={() => setOpen(true)}>New project document</Button>}
            />
          </Card>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold">{activeTitle}</h3>
              <Badge tone="neutral">v{activeVersion}</Badge>
            </div>
            <DocEditor initialHtml={activeHtml} onSave={saveDoc} saving={saving} />
          </div>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="New project document">
        <form onSubmit={createDoc} className="space-y-4">
          <Input autoFocus required placeholder="Document title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ── Embedded Project Chat ──────────────────────────────────────────────── */
export function ProjectChatTab({ projectId, projectName }: { projectId: string; projectName: string }) {
  const { notify } = useToast();
  const [channelId, setChannelId] = useState("");
  const [messages, setMessages] = useState<Array<{ id: string; sender_name: string | null; body: string; created_at: string }>>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  async function loadMessages(cid: string) {
    const res = await fetch(`/api/messages?channelId=${encodeURIComponent(cid)}`);
    if (res.ok) setMessages((await res.json()).data ?? []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/messages/channels")
      .then(async (r) => {
        if (!r.ok || !active) return;
        const list = ((await r.json()).data ?? []) as Array<{ id: string; project_id: string | null }>;
        const match = list.find((c) => c.project_id === projectId);
        if (match && active) {
          setChannelId(match.id);
          const mRes = await fetch(`/api/messages?channelId=${encodeURIComponent(match.id)}`);
          if (mRes.ok && active) setMessages((await mRes.json()).data ?? []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  async function createProjectChannel() {
    const res = await fetch("/api/messages/channels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: projectName,
        kind: "project",
        projectId,
        description: `Dedicated channel for ${projectName}`,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not create channel", body.error, "error");
    setChannelId(body.data.id);
    notify("Project channel created", projectName, "success");
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!channelId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId, body: draft.trim(), clientMessageId: crypto.randomUUID() }),
      });
      if (!res.ok) return notify("Send failed", (await res.json()).error, "error");
      setDraft("");
      void loadMessages(channelId);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="h-72 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />;
  if (!channelId) {
    return (
      <Card>
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" />}
          title="No project channel yet"
          description="Create a dedicated channel scoped to this project's team."
          action={<Button size="sm" onClick={() => void createProjectChannel()}>Create project channel</Button>}
        />
      </Card>
    );
  }

  return (
    <Card className="flex h-[460px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-2.5 text-xs">
        <span className="font-semibold">#{projectName}</span>
        <Badge tone="neutral">Project channel</Badge>
      </div>
      <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <EmptyState title="No messages yet" description="Start the discussion right inside this project." />
        ) : (
          messages.map((m) => (
            <div key={m.id} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/35 p-3 text-xs">
              <div className="flex justify-between text-[var(--text-subtle)]">
                <span className="font-semibold text-[var(--text-main)]">{m.sender_name ?? "Member"}</span>
                <span className="font-mono text-[10px]">{new Date(m.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
            </div>
          ))
        )}
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-[var(--border-default)] p-3">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Message #${projectName}...`} />
        <Button type="submit" disabled={!draft.trim() || sending}><Send className="h-4 w-4" /></Button>
      </form>
    </Card>
  );
}

/* ── Embedded Project Calendar ──────────────────────────────────────────── */
export function ProjectCalendarTab({ projectId }: { projectId: string }) {
  const { notify } = useToast();
  const [events, setEvents] = useState<Array<{ id: string; title: string; event_type: string; starts_at: string }>>([]);
  const [milestones, setMilestones] = useState<Array<{ id: string; title: string; due_date: string }>>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  async function refresh() {
    const res = await fetch(`/api/calendar?projectId=${encodeURIComponent(projectId)}`);
    if (res.ok) {
      const d = (await res.json()).data;
      setEvents(d?.events ?? []);
      setMilestones(d?.milestones ?? []);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/calendar?projectId=${encodeURIComponent(projectId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (active && b?.data) {
          setEvents(b.data.events ?? []);
          setMilestones(b.data.milestones ?? []);
        }
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  async function createEvent(e: FormEvent) {
    e.preventDefault();
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      return notify("Invalid dates", "End time must be after start time.", "error");
    }
    const res = await fetch("/api/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        projectId,
        eventType: "meeting",
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
      }),
    });
    if (!res.ok) return notify("Failed", (await res.json()).error, "error");
    setOpen(false);
    setTitle("");
    setStartsAt("");
    setEndsAt("");
    void refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Project Events</h3>
          <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add event</Button>
        </div>
        {events.length === 0 ? (
          <EmptyState icon={<CalIcon className="h-5 w-5" />} title="No events yet" description="Schedule reviews, kickoffs, or demos for this project." />
        ) : (
          <ul className="divide-y divide-[var(--border-default)] text-xs">
            {events.map((ev) => (
              <li key={ev.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium text-sm">{ev.title}</p>
                  <p className="font-mono text-[11px] text-[var(--text-subtle)]">{new Date(ev.starts_at).toLocaleString()}</p>
                </div>
                <Badge tone="neutral">{ev.event_type}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-semibold">Milestones</h3>
        {milestones.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">No milestones defined.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-default)] text-xs">
            {milestones.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2.5">
                <span className="font-medium text-sm">{m.title}</span>
                <span className="font-mono text-[var(--text-subtle)]">{String(m.due_date).slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New project event">
        <form onSubmit={createEvent} className="space-y-3">
          <Input required placeholder="Event title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Input type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            <Input type="datetime-local" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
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

/* ── Embedded Project Approvals ─────────────────────────────────────────── */
export function ProjectApprovalsTab({ projectId }: { projectId: string }) {
  const [items, setItems] = useState<Array<{ id: string; title: string; status: string; created_at: string }>>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/approvals")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (!active || !b?.data) return;
        const rows = (b.data as Array<{ id: string; title: string; status: string; entity_id?: string; created_at: string }>)
          .filter((row) => row.entity_id === projectId);
        setItems(rows);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  return (
    <Card className="p-5">
      <h3 className="mb-3 text-sm font-semibold">Project Approvals</h3>
      {items.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="No approvals for this project"
          description="Closure sign-offs, deadline extensions, and review requests linked to this project appear here."
        />
      ) : (
        <ul className="divide-y divide-[var(--border-default)] text-sm">
          {items.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-2.5">
              <span>{a.title}</span>
              <Badge tone={a.status === "approved" ? "success" : a.status === "rejected" ? "danger" : "warning"}>{a.status}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ── Embedded Project Activity ──────────────────────────────────────────── */
export function ProjectActivityTab({ projectId }: { projectId: string }) {
  const [events, setEvents] = useState<Array<{ id: string; action: string; outcome: string; created_at: string }>>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/audit-logs")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (!active || !b?.data) return;
        const rows = (b.data as Array<{ id: string; entity_id?: string; action: string; outcome: string; created_at: string }>)
          .filter((row) => row.entity_id === projectId);
        setEvents(rows);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  return (
    <Card className="p-5">
      <h3 className="mb-3 text-sm font-semibold">Project Activity</h3>
      {events.length === 0 ? (
        <p className="py-8 text-center text-xs text-[var(--text-muted)]">No recorded activity events for this project yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border-default)] text-xs">
          {events.map((e) => (
            <li key={e.id} className="flex items-center justify-between py-2.5">
              <span className="font-medium capitalize">{e.action.replace(/[._]/g, " ")}</span>
              <span className="font-mono text-[var(--text-subtle)]">{new Date(e.created_at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ── Embedded Project Settings ──────────────────────────────────────────── */
export function ProjectSettingsTab({
  project,
  onUpdated,
}: {
  project: { id: string; name: string; description: string | null; status: string; priority: string; visibility?: string; due_date: string | null };
  onUpdated: () => void;
}) {
  const { notify } = useToast();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [status, setStatus] = useState(project.status);
  const [priority, setPriority] = useState(project.priority);
  const [visibility, setVisibility] = useState(project.visibility ?? "organisation");
  const [saving, setSaving] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() || undefined, status, priority, visibility }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Update failed", body.error, "error");
      notify("Project updated", name, "success");
      onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function archiveProject() {
    const res = await fetch(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: true }),
    });
    if (!res.ok) return notify("Archive failed", (await res.json()).error, "error");
    notify("Project archived", project.name, "success");
    onUpdated();
  }

  return (
    <Card className="max-w-2xl p-6">
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="ps-name" className="block text-xs font-medium">Project name</label>
          <Input id="ps-name" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" />
        </div>
        <div>
          <label htmlFor="ps-desc" className="block text-xs font-medium">Description</label>
          <Textarea id="ps-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1.5" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="ps-status" className="block text-xs font-medium">Status</label>
            <Select id="ps-status" value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1.5">
              <option value="planned">Planned</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
          <div>
            <label htmlFor="ps-priority" className="block text-xs font-medium">Priority</label>
            <Select id="ps-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="mt-1.5">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <div>
            <label htmlFor="ps-vis" className="block text-xs font-medium">Visibility</label>
            <Select id="ps-vis" value={visibility} onChange={(e) => setVisibility(e.target.value)} className="mt-1.5">
              <option value="organisation">Organisation</option>
              <option value="department">Department</option>
              <option value="team">Team / Project members</option>
              <option value="private">Private</option>
            </Select>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-4">
          <Button type="button" variant="secondary" size="sm" onClick={() => void archiveProject()} className="text-[var(--danger)]">
            <Archive className="h-3.5 w-3.5" /> Archive project
          </Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save settings"}</Button>
        </div>
      </form>
    </Card>
  );
}
