"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { computeCriticalPath, type DependencyEdge } from "@/lib/domain/dependencies";

export interface TimelineItem {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  progressPercent?: number;
  isMilestone?: boolean;
  baselineEndDate?: string | null;
}

export function GanttTimeline({
  items,
  edges = [],
}: {
  items: TimelineItem[];
  edges?: DependencyEdge[];
}) {
  const [zoom, setZoom] = useState<"day" | "week" | "month">("week");
  const [viewMode, setViewMode] = useState<"gantt" | "table">("gantt");

  const { startMs, totalDays, criticalIds } = useMemo(() => {
    if (items.length === 0) {
      return { startMs: 0, totalDays: 30, criticalIds: new Set<string>() };
    }
    const dates = items.flatMap((item) => [
      new Date(item.startDate).getTime(),
      new Date(item.endDate).getTime(),
    ]);
    const minMs = Math.min(...dates);
    const maxMs = Math.max(...dates);
    const span = Math.max(7, Math.ceil((maxMs - minMs) / 86_400_000) + 4);

    let crit = new Set<string>();
    try {
      const nodes = items.map((item) => ({
        id: item.id,
        durationDays: Math.max(
          1,
          Math.ceil((new Date(item.endDate).getTime() - new Date(item.startDate).getTime()) / 86_400_000)
        ),
      }));
      const result = computeCriticalPath(nodes, edges);
      crit = new Set(result.criticalTaskIds);
    } catch {
      crit = new Set();
    }
    return { startMs: minMs, totalDays: span, criticalIds: crit };
  }, [items, edges]);

  const pxPerDay = zoom === "day" ? 36 : zoom === "week" ? 18 : 8;
  const chartWidth = Math.max(640, totalDays * pxPerDay);

  return (
    <Card className="p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(["day", "week", "month"] as const).map((z) => (
            <Button
              key={z}
              size="sm"
              variant={zoom === z ? "primary" : "secondary"}
              onClick={() => setZoom(z)}
            >
              {z[0].toUpperCase() + z.slice(1)}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={viewMode === "gantt" ? "primary" : "secondary"}
            onClick={() => setViewMode("gantt")}
          >
            Timeline view
          </Button>
          <Button
            size="sm"
            variant={viewMode === "table" ? "primary" : "secondary"}
            onClick={() => setViewMode("table")}
          >
            Accessible table
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--text-muted)]">
          No dated tasks or milestones yet. Add start and due dates to render the timeline.
        </p>
      ) : viewMode === "table" ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="py-2 pr-4">Item</th>
                <th className="py-2 pr-4">Start</th>
                <th className="py-2 pr-4">End</th>
                <th className="py-2 pr-4">Baseline</th>
                <th className="py-2">Critical Path</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-[var(--border-default)] last:border-0">
                  <td className="py-2.5 pr-4 font-medium text-[var(--text-main)]">{item.title}</td>
                  <td className="py-2.5 pr-4 text-[var(--text-muted)]">{item.startDate}</td>
                  <td className="py-2.5 pr-4 text-[var(--text-muted)]">{item.endDate}</td>
                  <td className="py-2.5 pr-4 text-[var(--text-muted)]">{item.baselineEndDate ?? "—"}</td>
                  <td className="py-2.5">
                    {criticalIds.has(item.id) ? (
                      <Badge tone="danger">Critical</Badge>
                    ) : (
                      <Badge tone="neutral">Standard</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto" role="region" aria-label="Scrollable project Gantt timeline">
          <div style={{ width: chartWidth + 220 }} className="space-y-2">
            {items.map((item) => {
              const itemStart = new Date(item.startDate).getTime();
              const itemEnd = new Date(item.endDate).getTime();
              const leftPx = Math.max(0, Math.round(((itemStart - startMs) / 86_400_000) * pxPerDay));
              const widthPx = Math.max(
                item.isMilestone ? 14 : 24,
                Math.round(((itemEnd - itemStart) / 86_400_000) * pxPerDay)
              );
              const isCritical = criticalIds.has(item.id);
              return (
                <div key={item.id} className="flex items-center gap-3">
                  <div className="w-[210px] shrink-0 truncate text-xs font-medium text-[var(--text-main)]">
                    {item.title}
                  </div>
                  <div className="relative h-8 flex-1 rounded bg-[var(--bg-subtle)]">
                    <div
                      style={{ left: leftPx, width: widthPx }}
                      title={`${item.title}: ${item.startDate} → ${item.endDate}${isCritical ? " (Critical path)" : ""}`}
                      className={`absolute top-1.5 h-5 rounded ${
                        item.isMilestone
                          ? "rotate-45 bg-[var(--review)]"
                          : isCritical
                          ? "bg-[var(--danger)]"
                          : "bg-[var(--primary)]"
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--text-subtle)]">
            Red bars denote computed critical path tasks; purple diamonds denote milestones. Switch to Accessible table for screen-reader navigation.
          </p>
        </div>
      )}
    </Card>
  );
}
