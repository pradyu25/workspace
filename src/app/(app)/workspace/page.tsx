"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, FolderPlus, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SkeletonGrid,
} from "@/components/ui/primitives";
import { ScheduleHealthChart } from "@/components/charts/dashboard-charts";
import { NumberOdometer } from "@/components/ui/motion-primitives";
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

function formatActivityLabel(action: string): string {
  return action
    .replace(/[._]/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function DashboardPage() {
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/reports");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to load dashboard metrics");
      setData(body.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard metrics");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/reports")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(body.error ?? "Unable to load dashboard metrics");
        setData(body.data);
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

  return (
    <div>
      <PageHeader
        eyebrow="Executive Command Center"
        title="Command Center"
        description="Live delivery velocity, schedule health, pending approvals, and storage telemetry."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {data && (
              <Button variant="secondary" size="sm" onClick={exportSummaryCsv}>
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            )}
            <Link href="/projects">
              <Button size="sm">
                <FolderPlus className="h-3.5 w-3.5" />
                New project
              </Button>
            </Link>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : !data ? (
        <Card>
          <EmptyState
            title="Live command center ready"
            description="Sign in to view live project delivery metrics, approvals, storage usage, and governance activity."
            action={
              <Link href="/login">
                <Button>Sign in</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/projects" className="block">
              <Card className="h-full p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[var(--text-subtle)]">Active projects</p>
                  <Badge tone="neutral">{data.summary.totalProjects} total</Badge>
                </div>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-[var(--text-main)] tabular-nums">
                  <NumberOdometer value={data.summary.activeProjects} />
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  {data.summary.completedProjects} completed
                </p>
              </Card>
            </Link>

            <Link href="/reports" className="block">
              <Card className="h-full p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[var(--text-subtle)]">Overdue & at risk</p>
                  {data.summary.overdueProjects > 0 ? (
                    <Badge tone="danger">Action needed</Badge>
                  ) : (
                    <Badge tone="success">Healthy</Badge>
                  )}
                </div>
                <p
                  className="mt-3 text-3xl font-semibold tracking-tight tabular-nums"
                  style={{ color: data.summary.overdueProjects > 0 ? "var(--danger)" : "var(--text-main)" }}
                >
                  {data.summary.overdueProjects + data.summary.atRiskProjects}
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                  {data.summary.overdueProjects} overdue · {data.summary.atRiskProjects} at risk
                </p>
              </Card>
            </Link>

            <Link href="/approvals" className="block">
              <Card className="h-full p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[var(--text-subtle)]">Pending approvals</p>
                  {data.summary.pendingApprovals > 0 && <Badge tone="primary">Review</Badge>}
                </div>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-[var(--text-main)] tabular-nums">
                  {data.summary.pendingApprovals}
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                  {data.summary.completedTasks} / {data.summary.totalTasks} tasks done
                </p>
              </Card>
            </Link>

            <Link href="/files" className="block">
              <Card className="h-full p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[var(--text-subtle)]">Storage used</p>
                  <span className="font-mono text-[11px] text-[var(--text-subtle)] tabular-nums">{storagePct}%</span>
                </div>
                <p className="mt-3 truncate text-2xl font-semibold tracking-tight text-[var(--text-main)] tabular-nums">
                  {data.summary.storage ? formatBytes(data.summary.storage.storage_used_bytes) : "—"}
                </p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    style={{
                      width: `${storagePct}%`,
                      background: storagePct >= 85 ? "var(--danger)" : "var(--chart-secondary)",
                    }}
                    className="h-full rounded-full transition-all"
                  />
                </div>
                <p className="mt-1.5 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                  {data.summary.storage ? `of ${formatBytes(data.summary.storage.storage_quota_bytes)} quota` : "Quota unavailable"}
                </p>
              </Card>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="live-dot" />
                  <h2 className="text-sm font-semibold text-[var(--text-main)]">Schedule health distribution</h2>
                </div>
                <Link
                  href="/reports"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary-ink)] hover:underline"
                >
                  Full reports <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <ScheduleHealthChart data={chartData} />
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-main)]">Governance activity</h2>
                <Link href="/admin" className="text-xs font-medium text-[var(--primary-ink)] hover:underline">
                  Audit log →
                </Link>
              </div>
              {data.recentActivity.length === 0 ? (
                <p className="py-10 text-center text-sm text-[var(--text-muted)]">No audit events recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-default)] text-sm">
                  {data.recentActivity.map((event) => (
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
      )}
    </div>
  );
}
