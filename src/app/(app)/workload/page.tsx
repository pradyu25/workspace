"use client";

import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui/primitives";

interface WorkloadPayload {
  members: Array<{ user_id: string; display_name: string | null; email: string | null; role: string; weekly_capacity_hours: number }>;
  allocations: Array<{ user_id: string; project_name: string; week_start: string; allocated_hours: number }>;
  loggedMinutesByUser: Array<{ user_id: string; total_minutes: number }>;
}

export default function WorkloadPage() {
  const [data, setData] = useState<WorkloadPayload | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/workload");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load workload data");
    else setData(body.data);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/workload")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load workload data");
        else setData(body.data);
      })
      .catch(() => { if (active) setError("Unable to load workload data"); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Resource Management"
        title="Workload & Capacity"
        description="Compare weekly allocations against capacity and logged hours — with no intrusive monitoring."
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card className="overflow-x-auto">
        {!data || data.members.length === 0 ? (
          <EmptyState icon={<Activity className="h-6 w-6" />} title="No team capacity records" description="Active organisation members and weekly project allocations appear here." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Weekly capacity</th>
                <th className="px-4 py-3">Allocated hrs</th>
                <th className="px-4 py-3">Logged hrs</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => {
                const allocated = data.allocations
                  .filter((a) => a.user_id === m.user_id)
                  .reduce((sum, a) => sum + Number(a.allocated_hours ?? 0), 0);
                const loggedHrs =
                  (data.loggedMinutesByUser.find((l) => l.user_id === m.user_id)?.total_minutes ?? 0) / 60;
                const over = allocated > Number(m.weekly_capacity_hours);
                return (
                  <tr key={m.user_id} className="border-b border-[var(--border-default)] last:border-0">
                    <td className="px-4 py-3 font-medium">{m.display_name || m.email || m.user_id}</td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{m.role}</td>
                    <td className="px-4 py-3">{m.weekly_capacity_hours}h</td>
                    <td className="px-4 py-3">{allocated.toFixed(1)}h</td>
                    <td className="px-4 py-3">{loggedHrs.toFixed(1)}h</td>
                    <td className="px-4 py-3">
                      <Badge tone={over ? "danger" : "success"}>{over ? "Over-allocated" : "Balanced"}</Badge>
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
