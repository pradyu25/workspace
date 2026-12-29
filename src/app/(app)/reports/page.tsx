"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { Button, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui/primitives";
import { ScheduleHealthChart } from "@/components/charts/dashboard-charts";
import { buildCsv } from "@/lib/utils";

interface ReportsData {
  summary: Record<string, unknown>;
  scheduleBreakdown: Record<string, number>;
  generatedAt: string;
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/reports");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load reports");
    else setData(body.data);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/reports")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load reports");
        else setData(body.data);
      })
      .catch(() => { if (active) setError("Unable to load reports"); });
    return () => { active = false; };
  }, []);

  function exportCsv() {
    if (!data) return;
    const csv = buildCsv(
      ["Category", "Count"],
      Object.entries(data.scheduleBreakdown)
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "peerup-schedule-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const chartData = data
    ? Object.entries(data.scheduleBreakdown).map(([k, v]) => ({
        label: k.replace(/_/g, " "),
        count: v,
      }))
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Analytics & Reporting"
        title="Reports"
        description="First-party project delivery, schedule health, workload, and governance reporting."
        actions={
          <>
            {data && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => window.print()} className="no-print">
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {!data ? (
        <Card>
          <EmptyState title="No report data yet" description="Connect PostgreSQL and sign in to generate live delivery reports." />
        </Card>
      ) : (
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold">Project schedule health breakdown</h2>
            <ScheduleHealthChart data={chartData} />
          </Card>
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                  <th className="px-4 py-3">Classification</th>
                  <th className="px-4 py-3 text-right">Count</th>
                </tr>
              </thead>
              <tbody>
                {chartData.map((row) => (
                  <tr key={row.label} className="border-b border-[var(--border-default)] last:border-0">
                    <td className="px-4 py-2.5 capitalize">{row.label}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </div>
  );
}
