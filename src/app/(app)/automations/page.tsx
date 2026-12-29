"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, Trash2, Workflow } from "lucide-react";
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
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface RuleRow {
  id: string;
  name: string;
  trigger_event: string;
  is_enabled: boolean;
  max_runs_per_hour: number;
}

interface LogRow {
  id: string;
  trigger_event: string;
  status: string;
  error_message: string | null;
  executed_at: string;
}

export default function AutomationsPage() {
  const { notify } = useToast();
  const [rules, setRules] = useState<RuleRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [triggerEvent, setTriggerEvent] = useState("project_created");
  const [actionType, setActionType] = useState("send_notification");

  async function load() {
    setError("");
    try {
      const res = await fetch("/api/automations");
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Unable to load automations");
      else {
        setRules(body.data?.rules ?? []);
        setLogs(body.data?.logs ?? []);
      }
    } catch {
      setError("Unable to load automations");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/automations")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load automations");
        else {
          setRules(body.data?.rules ?? []);
          setLogs(body.data?.logs ?? []);
        }
      })
      .catch(() => {
        if (active) setError("Unable to load automations");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function createRule(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          triggerEvent,
          conditions: [],
          actions: [{ type: actionType, params: {} }],
        }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Rule creation failed", body.error, "error");
      notify("Automation created", name, "success");
      setOpen(false);
      setName("");
      void load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(rule: RuleRow) {
    const res = await fetch(`/api/automations/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled: !rule.is_enabled }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Toggle failed", body.error, "error");
    setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, is_enabled: !r.is_enabled } : r)));
  }

  async function deleteRule(id: string) {
    const res = await fetch(`/api/automations/${id}`, { method: "DELETE" });
    if (!res.ok) return notify("Delete failed", undefined, "error");
    setRules((prev) => prev.filter((r) => r.id !== id));
    notify("Rule deleted", undefined, "success");
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Automations"
        description="Idempotent, loop-guarded workflow rules with enable/disable toggles and execution logs."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New rule
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Rules</h2>
          {loading ? (
            <div className="space-y-2">{[1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />)}</div>
          ) : rules.length === 0 ? (
            <EmptyState icon={<Workflow className="h-5 w-5" />} title="No automation rules" description="Automate notifications, approvals, folders, and project channels." />
          ) : (
            <ul className="divide-y divide-[var(--border-default)] text-sm">
              {rules.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.name}</p>
                    <p className="font-mono text-[11px] text-[var(--text-subtle)]">{r.trigger_event} · max {r.max_runs_per_hour}/hr</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void toggleRule(r)}>
                      {r.is_enabled ? "Disable" : "Enable"}
                    </Button>
                    <button
                      type="button"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => void deleteRule(r.id)}
                      className="rounded p-1.5 text-[var(--text-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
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
          <h2 className="mb-3 text-sm font-semibold">Execution History</h2>
          {loading ? (
            <div className="space-y-2">{[1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />)}</div>
          ) : logs.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">No execution logs yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-default)] text-sm">
              {logs.map((l) => (
                <li key={l.id} className="space-y-1 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs">{l.trigger_event}</span>
                    <Badge tone={l.status === "succeeded" ? "success" : "danger"}>{l.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-subtle)]">
                    <span className="truncate">{l.error_message ?? "Completed"}</span>
                    <span className="font-mono shrink-0">{new Date(l.executed_at).toLocaleString()}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create automation rule">
        <form onSubmit={createRule} className="space-y-4">
          <div>
            <label htmlFor="au-name" className="block text-xs font-medium">Rule name</label>
            <Input id="au-name" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="au-trigger" className="block text-xs font-medium">Trigger</label>
            <Select id="au-trigger" value={triggerEvent} onChange={(e) => setTriggerEvent(e.target.value)} className="mt-1.5">
              <option value="project_created">Project created</option>
              <option value="task_assigned">Task assigned</option>
              <option value="task_status_changed">Task status changed</option>
              <option value="deadline_approaching">Deadline approaching</option>
              <option value="deadline_missed">Deadline missed</option>
              <option value="file_uploaded">File uploaded</option>
              <option value="review_submitted">Review submitted</option>
              <option value="approval_rejected">Approval rejected</option>
              <option value="project_completed">Project completed</option>
            </Select>
          </div>
          <div>
            <label htmlFor="au-action" className="block text-xs font-medium">Action</label>
            <Select id="au-action" value={actionType} onChange={(e) => setActionType(e.target.value)} className="mt-1.5">
              <option value="send_notification">Send in-app notification</option>
              <option value="create_task">Create a task</option>
              <option value="request_approval">Request approval</option>
              <option value="create_project_folders">Create standard project folders</option>
              <option value="create_project_channel">Create project channel</option>
              <option value="change_priority">Change task priority</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Creating..." : "Create rule"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
