"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Inbox, Plus, X } from "lucide-react";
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
import { useToast } from "@/components/providers";

interface IntakeItem {
  id: string;
  title: string;
  description: string | null;
  source: string;
  requester_name: string | null;
  priority: "low" | "medium" | "high" | "urgent";
  status: "triage" | "accepted" | "declined" | "duplicate";
  project_name: string | null;
  converted_task_id: string | null;
  created_at: string;
}

export default function IntakePage() {
  const { notify } = useToast();
  const [items, setItems] = useState<IntakeItem[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [filter, setFilter] = useState<"triage" | "all" | "accepted" | "declined">("triage");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("customer");
  const [priority, setPriority] = useState("medium");
  const [projectId, setProjectId] = useState("");

  async function refresh() {
    setError("");
    const res = await fetch("/api/intake");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load intake queue");
    else setItems(body.data ?? []);
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/intake"), fetch("/api/projects")])
      .then(async ([iRes, pRes]) => {
        const iBody = await iRes.json();
        if (!active) return;
        if (!iRes.ok) setError(iBody.error ?? "Unable to load intake queue");
        else setItems(iBody.data ?? []);
        if (pRes.ok && active) setProjects((await pRes.json()).data ?? []);
      })
      .catch(() => {
        if (active) setError("Unable to load intake queue");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitItem(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || undefined,
        source,
        priority,
        projectId: projectId || null,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Submission failed", body.error, "error");
    setOpen(false);
    setTitle("");
    setDescription("");
    notify("Added to triage queue", undefined, "success");
    void refresh();
  }

  async function triage(id: string, decision: "accepted" | "declined" | "duplicate", convertToTask = false) {
    const res = await fetch(`/api/intake/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, convertToTask }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Triage action failed", body.error, "error");
    notify(
      decision === "accepted" ? (convertToTask ? "Accepted & converted to task" : "Accepted") : `Marked ${decision}`,
      undefined,
      "success"
    );
    void refresh();
  }

  const visible = filter === "all" ? items : items.filter((i) => i.status === filter);

  return (
    <div>
      <PageHeader
        eyebrow="Triage"
        title="Intake Queue"
        description="Capture customer requests, bug reports, and ideas before promoting them into committed project work."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New request
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      <div className="mb-4 flex gap-1.5" role="tablist">
        {(["triage", "accepted", "declined", "all"] as const).map((t) => (
          <Button
            key={t}
            size="sm"
            role="tab"
            aria-selected={filter === t}
            variant={filter === t ? "primary" : "secondary"}
            onClick={() => setFilter(t)}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </Button>
        ))}
      </div>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title="Intake queue is clear"
            description="New customer feedback, internal requests, and incoming tickets will appear here for triage."
            action={<Button onClick={() => setOpen(true)}>Submit request</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <Card key={item.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={item.priority === "urgent" ? "danger" : item.priority === "high" ? "warning" : "neutral"}>
                      {item.priority}
                    </Badge>
                    <Badge tone="primary">{item.source}</Badge>
                    <Badge tone={item.status === "accepted" ? "success" : item.status === "declined" ? "danger" : "neutral"}>
                      {item.status}
                    </Badge>
                    {item.project_name && (
                      <span className="text-xs text-[var(--text-subtle)]">{item.project_name}</span>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-[var(--text-main)]">{item.title}</h3>
                  {item.description && (
                    <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{item.description}</p>
                  )}
                </div>
                {item.status === "triage" && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" onClick={() => void triage(item.id, "accepted", true)}>
                      <Check className="h-3.5 w-3.5" />
                      Accept → Task
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void triage(item.id, "duplicate")}>
                      Duplicate
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void triage(item.id, "declined")}>
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Submit intake request">
        <form onSubmit={submitItem} className="space-y-4">
          <div>
            <label htmlFor="in-title" className="block text-xs font-medium">Title</label>
            <Input id="in-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="in-src" className="block text-xs font-medium">Source</label>
              <Select id="in-src" value={source} onChange={(e) => setSource(e.target.value)} className="mt-1.5">
                <option value="customer">Customer</option>
                <option value="internal">Internal</option>
                <option value="email">Email</option>
                <option value="slack">Slack</option>
                <option value="github">GitHub</option>
                <option value="form">Web Form</option>
              </Select>
            </div>
            <div>
              <label htmlFor="in-prio" className="block text-xs font-medium">Priority</label>
              <Select id="in-prio" value={priority} onChange={(e) => setPriority(e.target.value)} className="mt-1.5">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
          </div>
          <div>
            <label htmlFor="in-proj" className="block text-xs font-medium">Target project (optional)</label>
            <Select id="in-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="mt-1.5">
              <option value="">Unassigned</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="in-desc" className="block text-xs font-medium">Details</label>
            <Textarea id="in-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Submit request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
