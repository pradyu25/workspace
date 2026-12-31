"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Download,
  FolderKanban,
  FolderPlus,
  Inbox,
  RefreshCw,
  ShieldCheck,
  Zap,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  SkeletonGrid,
} from "@/components/ui/primitives";
import { ScheduleHealthChart } from "@/components/charts/dashboard-charts";
import { FocusTimerWidget } from "@/components/dashboard/focus-timer-widget";
import { NumberOdometer, TextDecode } from "@/components/ui/motion-primitives";
import {
  AnimatedBeamDivider,
  BorderBeam,
  MagicShimmerPill,
  TiltCard3D,
} from "@/components/ui/magic-ui";
import { buildCsv, formatBytes } from "@/lib/utils";

interface ReportPayload {
  summary: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    overdueProjects: number;
    atRiskProjects: number;
    totalTasks: number;
    completedTasks: number;
    pendingApprovals: number;
    plannedHours: number;
    actualHours: number;
    storage: { storage_quota_bytes: number; storage_used_bytes: number; member_quota: number } | null;
  };
  scheduleBreakdown: Record<string, number>;
  recentActivity: Array<{ id: string; action: string; entity_type: string; outcome: string; created_at: string }>;
  generatedAt: string;
}

interface ProjectQuickCard {
  id: string;
  name: string;
  project_code: string | null;
  status: string;
  progress_percent: number;
  due_date: string | null;
}

function formatActivityLabel(action: string): string {
  return action
    .replace(/[._]/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function DashboardPage() {
  const [data, setData] = useState<ReportPayload | null>(null);
  const [projects, setProjects] = useState<ProjectQuickCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [repRes, projRes] = await Promise.all([
        fetch("/api/reports"),
        fetch("/api/projects?limit=6"),
      ]);
      const repBody = await repRes.json();
      if (!repRes.ok) throw new Error(repBody.error ?? "Unable to load dashboard metrics");
      setData(repBody.data);
      if (projRes.ok) {
        setProjects(((await projRes.json()).data ?? []).slice(0, 6));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard metrics");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/reports"), fetch("/api/projects?limit=6")])
      .then(async ([repRes, projRes]) => {
        const repBody = await repRes.json();
        if (!active) return;
        if (!repRes.ok) throw new Error(repBody.error ?? "Unable to load dashboard metrics");
        setData(repBody.data);
        if (projRes.ok) {
          setProjects(((await projRes.json()).data ?? []).slice(0, 6));
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load dashboard metrics");
          setData(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function exportSummaryCsv() {
    if (!data) return;
    const csv = buildCsv(
      ["Metric", "Value"],
      Object.entries(data.summary).filter(([k]) => k !== "storage")
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "peerup-dashboard-summary.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const chartData = data
    ? [
        { label: "On track", count: data.scheduleBreakdown.on_track ?? 0 },
        { label: "Upcoming", count: data.scheduleBreakdown.upcoming ?? 0 },
        { label: "Due today", count: data.scheduleBreakdown.due_today ?? 0 },
        { label: "At risk", count: data.scheduleBreakdown.at_risk ?? 0 },
        { label: "Overdue", count: data.scheduleBreakdown.overdue ?? 0 },
        { label: "Blocked", count: data.scheduleBreakdown.blocked ?? 0 },
      ]
    : [];

  const storagePct =
    data?.summary.storage && data.summary.storage.storage_quota_bytes > 0
      ? Math.min(100, Math.round((data.summary.storage.storage_used_bytes / data.summary.storage.storage_quota_bytes) * 100))
      : 0;

  const taskPct =
    data && data.summary.totalTasks > 0
      ? Math.round((data.summary.completedTasks / data.summary.totalTasks) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Premium Dashboard Hero Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <MagicShimmerPill>
              <TextDecode text="COMMAND CENTER" />
            </MagicShimmerPill>
            <h1 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[var(--text-main)] sm:text-3xl">
              Workspace Overview
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            {data && (
              <Button variant="secondary" size="sm" onClick={exportSummaryCsv}>
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
            )}
            <Link href="/projects">
              <Button size="sm">
                <FolderPlus className="h-3.5 w-3.5" /> New project
              </Button>
            </Link>
          </div>
        </div>
        <AnimatedBeamDivider />
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : !data ? (
        <Card>
          <EmptyState
            title="Live command center ready"
            description="Sign in to view live project delivery metrics, approvals, storage usage, and activity."
            action={<Link href="/login"><Button>Sign in</Button></Link>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Interactive 3D Tilt Glass KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                href: "/projects",
                label: "Active projects",
                badge: `${data.summary.totalProjects} total`,
                tone: "neutral" as const,
                value: data.summary.activeProjects,
                sub: `${data.summary.completedProjects} completed`,
                featured: true,
              },
              {
                href: "/reports",
                label: "Overdue & at risk",
                badge: data.summary.overdueProjects > 0 ? "Action" : "Healthy",
                tone: data.summary.overdueProjects > 0 ? ("danger" as const) : ("success" as const),
                value: data.summary.overdueProjects + data.summary.atRiskProjects,
                sub: `${data.summary.overdueProjects} overdue · ${data.summary.atRiskProjects} at risk`,
                danger: data.summary.overdueProjects > 0,
              },
              {
                href: "/approvals",
                label: "Pending approvals",
                badge: data.summary.pendingApprovals > 0 ? "Review" : "Clear",
                tone: data.summary.pendingApprovals > 0 ? ("primary" as const) : ("success" as const),
                value: data.summary.pendingApprovals,
                sub: `${data.summary.completedTasks} / ${data.summary.totalTasks} tasks (${taskPct}%)`,
              },
            ].map((kpi, idx) => (
              <motion.div
                key={kpi.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05, duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              >
                <TiltCard3D maxTilt={6} className="rounded-xl">
                  <Link href={kpi.href} className="block h-full">
                    <Card className="group relative h-full overflow-hidden p-5">
                      {kpi.featured && <BorderBeam duration={7} />}
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-[var(--text-subtle)]">{kpi.label}</p>
                        <Badge tone={kpi.tone}>{kpi.badge}</Badge>
                      </div>
                      <p
                        className="mt-3 text-3xl font-semibold tracking-tight tabular-nums"
                        style={{ color: kpi.danger ? "var(--danger)" : "var(--text-main)" }}
                      >
                        <NumberOdometer value={kpi.value} />
                      </p>
                      <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span className="tabular-nums">{kpi.sub}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                    </Card>
                  </Link>
                </TiltCard3D>
              </motion.div>
            ))}

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            >
              <TiltCard3D maxTilt={6} className="rounded-xl">
                <Link href="/files" className="block h-full">
                  <Card className="h-full p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-[var(--text-subtle)]">Storage used</p>
                      <span className="font-mono text-[11px] text-[var(--text-subtle)] tabular-nums">
                        <NumberOdometer value={storagePct} suffix="%" />
                      </span>
                    </div>
                    <p className="mt-3 truncate text-2xl font-semibold tracking-tight text-[var(--text-main)] tabular-nums">
                      {data.summary.storage ? formatBytes(data.summary.storage.storage_used_bytes) : "—"}
                    </p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        style={{
                          width: `${storagePct}%`,
                          background: storagePct >= 85 ? "var(--danger)" : "var(--primary)",
                        }}
                        className="h-full rounded-full transition-[width] duration-700 ease-out"
                      />
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                      {data.summary.storage ? `of ${formatBytes(data.summary.storage.storage_quota_bytes)}` : "Quota unavailable"}
                    </p>
                  </Card>
                </Link>
              </TiltCard3D>
            </motion.div>
          </div>

          {/* Dashboard V22 Layout: 3D Project Collections Grid + Quick Actions Side Rail */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.55fr_0.9fr]">
            <div className="space-y-6">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--text-main)]">Active project workspaces</h2>
                  <Link href="/projects" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary-ink)] hover:underline">
                    View all <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                {projects.length === 0 ? (
                  <Card className="p-6 text-center text-xs text-[var(--text-muted)]">
                    No active projects yet. Create your first project workspace to get dedicated folders, docs, and channels.
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {projects.map((p, idx) => (
                      <motion.div
                        key={p.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.08 + idx * 0.04, duration: 0.28 }}
                      >
                        <TiltCard3D maxTilt={7} className="rounded-xl">
                          <Link href={`/projects/${p.id}`} className="block h-full">
                            <Card className="group flex h-full flex-col justify-between p-4">
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] text-[var(--text-subtle)]">
                                    {p.project_code ?? "PRJ"}
                                  </span>
                                  <Badge tone="neutral">{p.status.replace(/_/g, " ")}</Badge>
                                </div>
                                <p className="mt-2 truncate text-sm font-semibold text-[var(--text-main)] transition-colors group-hover:text-[var(--primary-ink)]">
                                  {p.name}
                                </p>
                              </div>
                              <div className="mt-4">
                                <div className="flex justify-between font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                                  <span>Progress</span>
                                  <span>{Math.round(Number(p.progress_percent ?? 0))}%</span>
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                                  <div
                                    className="h-full rounded-full transition-[width] duration-500"
                                    style={{ width: `${Math.min(100, Number(p.progress_percent ?? 0))}%`, background: "var(--primary)" }}
                                  />
                                </div>
                              </div>
                            </Card>
                          </Link>
                        </TiltCard3D>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>

              <Card className="relative overflow-hidden p-5">
                <BorderBeam duration={11} />
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="live-dot" />
                    <h2 className="text-sm font-semibold text-[var(--text-main)]">Schedule health</h2>
                  </div>
                  <Link href="/reports" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary-ink)] hover:underline">
                    Full reports <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                <ScheduleHealthChart data={chartData} />
              </Card>
            </div>

            {/* Right Rail: Focus Timer + Quick Launch + Activity */}
            <div className="space-y-4">
              <FocusTimerWidget />

              <Card className="p-5">
                <h2 className="mb-3 text-sm font-semibold text-[var(--text-main)]">Quick launch</h2>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { href: "/intake", label: "Intake", icon: Inbox },
                    { href: "/sprints", label: "Sprints", icon: Zap },
                    { href: "/time", label: "Time", icon: Clock },
                    { href: "/projects", label: "Projects", icon: FolderKanban },
                    { href: "/approvals", label: "Approvals", icon: ShieldCheck },
                    { href: "/files", label: "Explorer", icon: FolderPlus },
                  ].map(({ href, label, icon: Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      className="flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-3 py-2.5 font-medium text-[var(--text-main)] transition-colors hover:border-[var(--border-chrome)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Icon className="h-3.5 w-3.5 text-[var(--primary-ink)]" />
                      {label}
                    </Link>
                  ))}
                </div>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[var(--text-main)]">Recent activity</h2>
                  <Link href="/admin" className="text-xs font-medium text-[var(--primary-ink)] hover:underline">
                    Audit log →
                  </Link>
                </div>
                {data.recentActivity.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--text-muted)]">No audit events recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-[var(--border-default)] text-xs">
                    {data.recentActivity.slice(0, 8).map((event) => (
                      <li key={event.id} className="flex items-center justify-between gap-2 py-2.5">
                        <span className="truncate font-medium text-[var(--text-main)]">
                          {formatActivityLabel(event.action)}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                          {new Date(event.created_at).toLocaleDateString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
