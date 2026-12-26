"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { FolderKanban, LayoutGrid, List, Plus } from "lucide-react";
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
import type { ScheduleHealth } from "@/lib/domain/deadlines";

interface ProjectRow {
  id: string;
  project_code: string | null;
  name: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  progress_percent: number;
  schedule?: { health: ScheduleHealth };
  updated_at: string;
}

export default function ProjectsPage() {
  const { notify } = useToast();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [clientName, setClientName] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueDate, setDueDate] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/projects");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to load projects");
      setProjects(body.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load projects");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/projects")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(body.error ?? "Unable to load projects");
        setProjects(body.data ?? []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load projects");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function createProject(event: FormEvent) {
    event.preventDefault();
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || undefined,
          clientName: clientName || undefined,
          priority,
          dueDate: dueDate || null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to create project");
      notify("Project created", name, "success");
      setCreateOpen(false);
      setName("");
      setDescription("");
      setClientName("");
      setDueDate("");
      void load();
    } catch (err) {
      notify("Failed to create project", err instanceof Error ? err.message : "Error", "error");
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Delivery Portfolio"
        title="Projects"
        description="Register, organise, and monitor multi-stage projects across your organisation."
        actions={
          <>
            <div className="flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setView("grid")}
                className={`rounded-md p-1.5 ${view === "grid" ? "bg-[var(--primary-soft)] text-[var(--primary)]" : "text-[var(--text-subtle)]"}`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Table view"
                onClick={() => setView("table")}
                className={`rounded-md p-1.5 ${view === "table" ? "bg-[var(--primary-soft)] text-[var(--primary)]" : "text-[var(--text-subtle)]"}`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New project
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : projects.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban className="h-6 w-6" />}
            title="No projects yet"
            description="Create your first project to unlock Kanban boards, Gantt timelines, chat channels, files, and approvals."
            action={<Button onClick={() => setCreateOpen(true)}>Create project</Button>}
          />
        </Card>
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`}>
              <Card className="h-full p-5 transition-colors hover:border-[var(--primary)]">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs text-[var(--text-subtle)]">{p.project_code ?? "PRJ"}</span>
                  {p.schedule?.health && <ScheduleHealthBadge health={p.schedule.health} />}
                </div>
                <h2 className="mt-2 truncate text-base font-semibold text-[var(--text-main)]">{p.name}</h2>
                <p className="mt-1 line-clamp-2 min-h-10 text-xs text-[var(--text-muted)]">{p.description || "No description"}</p>
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-[var(--text-subtle)]">
                    <span>Progress</span>
                    <span>{Number(p.progress_percent ?? 0).toFixed(0)}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${Math.min(100, Number(p.progress_percent ?? 0))}%` }} />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Due date</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-[var(--border-default)] last:border-0 hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3 font-mono text-xs text-[var(--text-subtle)]">{p.project_code ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Link href={`/projects/${p.id}`} className="font-medium text-[var(--text-main)] hover:text-[var(--primary)]">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><Badge tone="neutral">{p.status}</Badge></td>
                  <td className="px-4 py-3">{p.schedule?.health ? <ScheduleHealthBadge health={p.schedule.health} /> : "—"}</td>
                  <td className="px-4 py-3 capitalize text-[var(--text-muted)]">{p.priority}</td>
                  <td className="px-4 py-3 text-[var(--text-muted)]">{p.due_date ? String(p.due_date).slice(0, 10) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create project">
        <form onSubmit={createProject} className="space-y-4">
          <div>
            <label htmlFor="proj-name" className="block text-sm font-medium">Project name</label>
            <Input id="proj-name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label htmlFor="proj-client" className="block text-sm font-medium">Client or stakeholder</label>
            <Input id="proj-client" value={clientName} onChange={(e) => setClientName(e.target.value)} className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="proj-priority" className="block text-sm font-medium">Priority</label>
              <Select id="proj-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="mt-1">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label htmlFor="proj-due" className="block text-sm font-medium">Target deadline</label>
              <Input id="proj-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1" />
            </div>
          </div>
          <div>
            <label htmlFor="proj-desc" className="block text-sm font-medium">Description</label>
            <Textarea id="proj-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create project</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
