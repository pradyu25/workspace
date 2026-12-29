"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, FolderPlus, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SkeletonGrid,
} from "@/components/ui/primitives";
import { ScheduleHealthChart } from "@/components/charts/dashboard-charts";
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
    return () => { active = false; };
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

  return (
    <div>
      <PageHeader
        eyebrow="Executive Overview"
        title="Workspace Dashboard"
        description="Live PostgreSQL-backed project delivery, schedule health, workload, and governance metrics."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={load}>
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
            title="Live dashboard awaiting connection"
            description="Once PostgreSQL and Supabase Auth are configured and you sign in, all project, task, approval, and storage metrics will appear here automatically."
            action={
              <Link href="/login">
                <Button>Sign in</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ["Active projects", data.summary.activeProjects],
              ["At risk", data.summary.atRiskProjects],
              ["Overdue", data.summary.overdueProjects],
              ["Pending approvals", data.summary.pendingApprovals],
              ["Total tasks", data.summary.totalTasks],
              ["Completed tasks", data.summary.completedTasks],
              ["Planned vs actual hrs", `${data.summary.plannedHours} / ${data.summary.actualHours}`],
              [
                "Storage consumption",
                data.summary.storage
                  ? `${formatBytes(data.summary.storage.storage_used_bytes)} / ${formatBytes(data.summary.storage.storage_quota_bytes)}`
                  : "—",
              ],
            ].map(([label, value]) => (
              <Card key={String(label)} className="p-4 sm:p-5">
                <p className="text-xs font-medium text-[var(--text-subtle)]">{label}</p>
                <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">{value}</p>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-main)]">Schedule health distribution</h2>
                <Link href="/reports" className="text-xs font-medium text-[var(--primary)] hover:underline inline-flex items-center gap-1">
                  Full reports <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <ScheduleHealthChart data={chartData} />
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-main)]">Recent activity</h2>
                <Link href="/admin" className="text-xs font-medium text-[var(--primary)] hover:underline">
                  Audit log
                </Link>
              </div>
              {data.recentActivity.length === 0 ? (
                <p className="py-10 text-center text-sm text-[var(--text-muted)]">No audit events recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-default)] text-sm">
                  {data.recentActivity.map((event) => (
                    <li key={event.id} className="py-2.5 flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--text-main)]">{event.action}</span>
                      <span className="shrink-0 text-xs text-[var(--text-subtle)]">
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
