"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Bell,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Users,
  X,
  CheckCircle2,
  Clock3,
} from "lucide-react";

type Project = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  updated_at: string;
};

const navItems = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Projects", icon: FolderKanban },
  { label: "Tasks", icon: CheckCircle2 },
  { label: "Messages", icon: MessageSquare, badge: "0" },
  { label: "People", icon: Users },
];

export default function WorkspacePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");

  async function loadProjects() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/projects");
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to load projects");
      setProjects(body.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load projects");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function initialise() {
      try {
        const response = await fetch("/api/projects");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Unable to load projects");
        if (!cancelled) setProjects(body.data);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Unable to load projects");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void initialise();
    return () => {
      cancelled = true;
    };
  }, []);

  async function submitProject(event: FormEvent) {
    event.preventDefault();
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: projectName, description: projectDescription }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to create project");
      setProjects((current) => [body.data, ...current]);
      setProjectName("");
      setProjectDescription("");
      setCreateOpen(false);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create project");
    }
  }

  const sidebar = (
    <aside className="flex h-full w-[236px] flex-col border-r border-[#eaecf2] bg-white">
      <div className="flex h-[72px] items-center px-5">
        <button className="flex w-full items-center gap-3 text-left" aria-label="Switch organisation">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#5d5fef] text-sm font-bold text-white">O</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[#252a3a]">Orbit Workspace</span>
            <span className="block text-xs text-[#98a2b3]">Organisation</span>
          </span>
          <ChevronDown className="h-4 w-4 text-[#98a2b3]" />
        </button>
      </div>
      <nav className="flex-1 px-3 py-4" aria-label="Primary navigation">
        {navItems.map((item) => (
          <button key={item.label} className={`mb-1 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm ${item.active ? "bg-[#f0f1ff] font-semibold text-[#5356dc]" : "text-[#667085] hover:bg-[#f7f8fa]"}`}>
            <item.icon className="h-[18px] w-[18px]" />
            <span className="flex-1 text-left">{item.label}</span>
            {item.badge && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#eef0f4] px-1 text-[10px]">{item.badge}</span>}
          </button>
        ))}
      </nav>
      <div className="border-t border-[#eaecf2] p-3">
        <button className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-[#667085] hover:bg-[#f7f8fa]">
          <Settings className="h-[18px] w-[18px]" />
          Settings
        </button>
        <button className="mt-2 flex w-full items-center gap-3 rounded-lg p-2 text-left">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f4bd68] text-xs font-bold text-[#4d3b1a]">AM</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-[#344054]">Alex Morgan</span>
            <span className="block truncate text-[11px] text-[#98a2b3]">Workspace member</span>
          </span>
        </button>
      </div>
    </aside>
  );

  return (
    <main className="flex h-screen overflow-hidden bg-[#f7f8fb]">
      <div className="hidden lg:block">{sidebar}</div>
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-[#101828]/30" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
          <div className="relative h-full w-[236px]">{sidebar}</div>
        </div>
      )}
      <section className="min-w-0 flex-1">
        <header className="flex h-[72px] items-center gap-3 border-b border-[#eaecf2] bg-white px-4 sm:px-7">
          <button className="grid h-9 w-9 place-items-center rounded-lg border border-[#eaecf2] lg:hidden" onClick={() => setDrawerOpen(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <div className="relative max-w-[420px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98a2b3]" />
            <input aria-label="Search" placeholder="Search workspace" className="h-10 w-full rounded-lg border border-[#eaecf2] bg-[#fafbfc] pl-9 pr-4 text-sm outline-none focus:border-[#7778f6]" />
          </div>
          <button className="ml-auto grid h-10 w-10 place-items-center rounded-lg text-[#667085] hover:bg-[#f7f8fa]" aria-label="Notifications">
            <Bell className="h-5 w-5" />
          </button>
          <button onClick={() => setCreateOpen(true)} className="flex h-10 items-center gap-2 rounded-lg bg-[#5d5fef] px-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4d4fd8]">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New project</span>
          </button>
        </header>
        <div className="h-[calc(100vh-72px)] overflow-y-auto px-4 py-6 sm:px-7 lg:px-9">
          <div className="mx-auto max-w-[1180px]">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-[#667085]">Workspace overview</p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#192238]">Good to have you here</h1>
              </div>
              <button onClick={() => setCreateOpen(true)} className="flex h-9 items-center gap-2 rounded-lg border border-[#dfe3ec] bg-white px-3 text-sm font-medium text-[#344054]">
                <Plus className="h-4 w-4" />
                Create
              </button>
            </div>

            {error && (
              <div role="alert" className="mt-6 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span>{error}</span>
                <button onClick={loadProjects} className="font-semibold underline">Retry</button>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ["Active projects", projects.filter((project) => project.status === "active").length],
                ["Tasks", "—"],
                ["Completed", "—"],
                ["Team members", "—"],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-2xl border border-[#eaecf2] bg-white p-4 sm:p-5">
                  <p className="text-xs font-medium text-[#667085]">{label}</p>
                  <p className="mt-3 text-2xl font-semibold text-[#242938]">{value}</p>
                </div>
              ))}
            </div>

            <section className="mt-6 rounded-2xl border border-[#eaecf2] bg-white">
              <div className="flex h-[64px] items-center justify-between border-b border-[#eaecf2] px-5">
                <h2 className="text-sm font-semibold text-[#344054]">Projects</h2>
                <button className="text-xs font-semibold text-[#5d5fef]">View all</button>
              </div>
              {loading ? (
                <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
                  {[0, 1, 2].map((item) => <div key={item} className="h-36 animate-pulse rounded-xl bg-[#f1f2f5]" />)}
                </div>
              ) : projects.length === 0 ? (
                <div className="grid min-h-[280px] place-items-center px-5 text-center">
                  <div>
                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f0f1ff] text-[#5d5fef]">
                      <FolderKanban className="h-6 w-6" />
                    </span>
                    <h3 className="mt-4 text-sm font-semibold text-[#344054]">No projects yet</h3>
                    <p className="mt-2 max-w-sm text-sm text-[#667085]">Create a project to organise tasks, timelines, and team responsibilities.</p>
                    <button onClick={() => setCreateOpen(true)} className="mt-5 rounded-lg bg-[#5d5fef] px-4 py-2.5 text-sm font-semibold text-white">Create project</button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
                  {projects.map((project) => (
                    <article key={project.id} className="rounded-xl border border-[#eaecf2] p-4">
                      <div className="flex items-start justify-between">
                        <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#f0f1ff] text-[#5d5fef]"><FolderKanban className="h-4 w-4" /></span>
                        <button aria-label={`More options for ${project.name}`} className="text-lg text-[#98a2b3]">•••</button>
                      </div>
                      <h3 className="mt-4 truncate text-sm font-semibold text-[#344054]">{project.name}</h3>
                      <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-[#667085]">{project.description || "No description"}</p>
                      <div className="mt-4 flex items-center gap-2 text-[11px] text-[#98a2b3]">
                        <Clock3 className="h-3.5 w-3.5" />
                        Updated {new Date(project.updated_at).toLocaleDateString()}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </section>

      {createOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#101828]/35 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#192238]">Create project</h2>
              <button onClick={() => setCreateOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[#f2f4f7]" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitProject} className="mt-6">
              <label htmlFor="project-name" className="text-sm font-medium text-[#344054]">Project name</label>
              <input id="project-name" required minLength={2} maxLength={120} value={projectName} onChange={(event) => setProjectName(event.target.value)}
                className="mt-2 h-11 w-full rounded-lg border border-[#dfe3ec] px-3 text-sm outline-none focus:border-[#7778f6]" />
              <label htmlFor="project-description" className="mt-5 block text-sm font-medium text-[#344054]">Description</label>
              <textarea id="project-description" rows={4} maxLength={2000} value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)}
                className="mt-2 w-full resize-none rounded-lg border border-[#dfe3ec] px-3 py-2.5 text-sm outline-none focus:border-[#7778f6]" />
              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={() => setCreateOpen(false)} className="h-10 rounded-lg border border-[#dfe3ec] px-4 text-sm font-medium">Cancel</button>
                <button type="submit" className="h-10 rounded-lg bg-[#5d5fef] px-4 text-sm font-semibold text-white">Create project</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
