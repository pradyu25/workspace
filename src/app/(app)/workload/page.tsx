"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity } from "lucide-react";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Select } from "@/components/ui/primitives";

interface WorkloadPayload {
  members: Array<{
    user_id: string;
    display_name: string | null;
    email: string | null;
    role: string;
    weekly_capacity_hours: number;
  }>;
  allocations: Array<{
    user_id: string;
    project_name: string;
    week_start: string;
    allocated_hours: number;
  }>;
  loggedMinutesByUser: Array<{ user_id: string; total_minutes: number }>;
}

export default function WorkloadPage() {
  const [data, setData] = useState<WorkloadPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedWeek, setSelectedWeek] = useState<string>("all");

  async function load() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/workload");
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Unable to load workload data");
      else {
        setData(body.data);
        const weeks = Array.from(
          new Set<string>((body.data?.allocations ?? []).map((a: { week_start: string }) => a.week_start.slice(0, 10)))
        ).sort();
        if (weeks.length > 0) setSelectedWeek((prev) => (prev === "all" ? weeks[0] : prev));
      }
    } catch {
      setError("Unable to load workload data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/workload")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load workload data");
        else {
          setData(body.data);
          const firstWeeks = Array.from(
            new Set<string>(
              (body.data?.allocations ?? []).map((a: { week_start: string }) => a.week_start.slice(0, 10))
            )
          ).sort();
          if (firstWeeks.length > 0) setSelectedWeek(firstWeeks[0]);
        }
      })
      .catch(() => {
        if (active) setError("Unable to load workload data");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const weeks = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.allocations.map((a) => a.week_start.slice(0, 10)))).sort();
  }, [data]);

  return (
    <div>
      <PageHeader
        eyebrow="Resource Management"
        title="Workload & Capacity"
        description="Compare weekly allocations against each team member's capacity without summing multiple weeks together."
        actions={
          weeks.length > 0 && (
            <div className="w-48">
              <Select
                aria-label="Select week"
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(e.target.value)}
              >
                <option value="all">Average across weeks</option>
                {weeks.map((w) => (
                  <option key={w} value={w}>
                    Week of {w}
                  </option>
                ))}
              </Select>
            </div>
          )
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card className="overflow-x-auto">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
            ))}
          </div>
        ) : !data || data.members.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="No team capacity records"
            description="Active organisation members and weekly project allocations appear here."
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Weekly capacity</th>
                <th className="px-4 py-3">Allocated hrs</th>
                <th className="px-4 py-3">Utilization</th>
                <th className="px-4 py-3">Logged hrs (total)</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.members.map((m) => {
                const userAllocs = data.allocations.filter((a) => a.user_id === m.user_id);
                let allocated = 0;
                if (selectedWeek === "all") {
                  const uniqueUserWeeks = new Set(userAllocs.map((a) => a.week_start.slice(0, 10))).size || 1;
                  const total = userAllocs.reduce((sum, a) => sum + Number(a.allocated_hours ?? 0), 0);
                  allocated = total / uniqueUserWeeks;
                } else {
                  allocated = userAllocs
                    .filter((a) => a.week_start.slice(0, 10) === selectedWeek)
                    .reduce((sum, a) => sum + Number(a.allocated_hours ?? 0), 0);
                }
                const cap = Math.max(Number(m.weekly_capacity_hours || 40), 1);
                const pct = Math.round((allocated / cap) * 100);
                const loggedHrs =
                  (data.loggedMinutesByUser.find((l) => l.user_id === m.user_id)?.total_minutes ?? 0) / 60;
                const over = allocated > cap;

                return (
                  <tr key={m.user_id} className="border-b border-[var(--border-default)] last:border-0">
                    <td className="px-4 py-3 font-medium text-[var(--text-main)]">
                      {m.display_name || m.email || "Member"}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-[var(--text-muted)]">
                      {m.role.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{cap}h</td>
                    <td className="px-4 py-3 text-xs font-medium text-[var(--text-main)]">{allocated.toFixed(1)}h</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            style={{
                              width: `${Math.min(100, pct)}%`,
                              background: over
                                ? "var(--danger)"
                                : pct >= 85
                                ? "var(--warning)"
                                : "var(--primary)",
                            }}
                            className="h-full rounded-full transition-all"
                          />
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{loggedHrs.toFixed(1)}h</td>
                    <td className="px-4 py-3">
                      <Badge tone={over ? "danger" : pct >= 85 ? "warning" : "success"}>
                        {over ? "Over-allocated" : pct >= 85 ? "Near capacity" : "Balanced"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
