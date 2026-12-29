"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, Target } from "lucide-react";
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

interface KeyResult {
  id: string;
  title: string;
  unit: string;
  start_value: number;
  current_value: number;
  target_value: number;
  linked_project_name: string | null;
  linked_project_progress: number | null;
}

interface Initiative {
  id: string;
  title: string;
  description: string | null;
  status: string;
  owner_name: string | null;
  target_date: string | null;
  computed_progress: number;
  key_results: KeyResult[];
}

export default function GoalsPage() {
  const { notify } = useToast();
  const [initiatives, setInitiatives] = useState<Initiative[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [initOpen, setInitOpen] = useState(false);
  const [iTitle, setITitle] = useState("");
  const [iDesc, setIDesc] = useState("");
  const [iDate, setIDate] = useState("");

  const [krInitId, setKrInitId] = useState<string | null>(null);
  const [krTitle, setKrTitle] = useState("");
  const [krProjectId, setKrProjectId] = useState("");
  const [krTarget, setKrTarget] = useState("100");
  const [krUnit, setKrUnit] = useState("%");

  async function refresh() {
    setError("");
    const res = await fetch("/api/initiatives");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load goals");
    else setInitiatives(body.data ?? []);
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/initiatives"), fetch("/api/projects")])
      .then(async ([iRes, pRes]) => {
        const iBody = await iRes.json();
        if (!active) return;
        if (!iRes.ok) setError(iBody.error ?? "Unable to load goals");
        else setInitiatives(iBody.data ?? []);
        if (pRes.ok && active) setProjects((await pRes.json()).data ?? []);
      })
      .catch(() => {
        if (active) setError("Unable to load goals");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function createInitiative(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/initiatives", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "initiative",
        title: iTitle.trim(),
        description: iDesc.trim() || undefined,
        targetDate: iDate || null,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not create initiative", body.error, "error");
    setInitOpen(false);
    setITitle("");
    setIDesc("");
    setIDate("");
    void refresh();
  }

  async function createKr(e: FormEvent) {
    e.preventDefault();
    if (!krInitId) return;
    const res = await fetch("/api/initiatives", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "key_result",
        initiativeId: krInitId,
        title: krTitle.trim(),
        linkedProjectId: krProjectId || null,
        targetValue: Number(krTarget) || 100,
        unit: krUnit.trim() || "%",
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not add key result", body.error, "error");
    setKrInitId(null);
    setKrTitle("");
    setKrProjectId("");
    void refresh();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Strategy & OKRs"
        title="Initiatives & Goals"
        description="Connect executive objectives and key results directly to live project delivery progress."
        actions={
          <Button size="sm" onClick={() => setInitOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New initiative
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {loading ? (
        <SkeletonGrid count={3} />
      ) : initiatives.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title="No initiatives defined yet"
            description="Create quarterly goals and link key results to projects so progress updates automatically."
            action={<Button onClick={() => setInitOpen(true)}>Create first initiative</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {initiatives.map((init) => (
            <Card key={init.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-main)]">{init.title}</h2>
                  {init.description && <p className="mt-1 text-xs text-[var(--text-muted)]">{init.description}</p>}
                </div>
                <Badge tone={init.status === "completed" ? "success" : init.status === "at_risk" ? "warning" : init.status === "off_track" ? "danger" : "primary"}>
                  {init.status.replace(/_/g, " ")}
                </Badge>
              </div>
              <div className="mt-4">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-subtle)]">Overall progress</span>
                  <span className="font-mono font-semibold text-[var(--text-main)]">{init.computed_progress}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    style={{ width: `${Math.min(100, init.computed_progress)}%`, background: "var(--primary)" }}
                    className="h-full rounded-full transition-all"
                  />
                </div>
              </div>

              <div className="mt-5 space-y-2 border-t border-[var(--border-default)] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                    Key Results ({init.key_results.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setKrInitId(init.id)}
                    className="text-xs font-medium text-[var(--primary-ink)] hover:underline"
                  >
                    + Add KR
                  </button>
                </div>
                {init.key_results.map((kr) => {
                  const pct =
                    kr.linked_project_progress !== null && kr.linked_project_progress !== undefined
                      ? Math.round(Number(kr.linked_project_progress))
                      : Math.round(
                          Math.min(
                            100,
                            Math.max(
                              0,
                              ((Number(kr.current_value) - Number(kr.start_value)) /
                                Math.max(Number(kr.target_value) - Number(kr.start_value), 1)) *
                                100
                            )
                          )
                        );
                  return (
                    <div key={kr.id} className="rounded-lg bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-main)]">{kr.title}</span>
                        <span className="font-mono text-[11px] tabular-nums">{pct}%</span>
                      </div>
                      {kr.linked_project_name && (
                        <p className="mt-0.5 text-[10px] text-[var(--text-subtle)]">
                          Synced to project: {kr.linked_project_name}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={initOpen} onClose={() => setInitOpen(false)} title="Create initiative">
        <form onSubmit={createInitiative} className="space-y-4">
          <div>
            <label htmlFor="go-title" className="block text-xs font-medium">Objective title</label>
            <Input id="go-title" required value={iTitle} onChange={(e) => setITitle(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="go-date" className="block text-xs font-medium">Target date</label>
            <Input id="go-date" type="date" value={iDate} onChange={(e) => setIDate(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="go-desc" className="block text-xs font-medium">Description</label>
            <Textarea id="go-desc" rows={3} value={iDesc} onChange={(e) => setIDesc(e.target.value)} className="mt-1.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setInitOpen(false)}>Cancel</Button>
            <Button type="submit">Create initiative</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(krInitId)} onClose={() => setKrInitId(null)} title="Add key result">
        <form onSubmit={createKr} className="space-y-4">
          <div>
            <label htmlFor="kr-title" className="block text-xs font-medium">Key result</label>
            <Input id="kr-title" required value={krTitle} onChange={(e) => setKrTitle(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="kr-proj" className="block text-xs font-medium">Link to project (auto-sync progress)</label>
            <Select id="kr-proj" value={krProjectId} onChange={(e) => setKrProjectId(e.target.value)} className="mt-1.5">
              <option value="">Manual metric</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="kr-target" className="block text-xs font-medium">Target value</label>
              <Input id="kr-target" type="number" value={krTarget} onChange={(e) => setKrTarget(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <label htmlFor="kr-unit" className="block text-xs font-medium">Unit</label>
              <Input id="kr-unit" value={krUnit} onChange={(e) => setKrUnit(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setKrInitId(null)}>Cancel</Button>
            <Button type="submit">Add key result</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
