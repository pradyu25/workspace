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

function safeMs(raw: string): number {
  const t = new Date(raw).getTime();
  return Number.isFinite(t) ? t : Date.now();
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
  const [todayMs] = useState(() => Date.now());

  const { startMs, totalDays, criticalIds, ticks, todayPx } = useMemo(() => {
    const px = zoom === "day" ? 36 : zoom === "week" ? 18 : 9;
    if (items.length === 0) {
      return { startMs: 0, totalDays: 30, criticalIds: new Set<string>(), ticks: [] as Array<{ label: string; leftPx: number }>, todayPx: null as number | null };
    }
    const dates = items.flatMap((item) => [safeMs(item.startDate), safeMs(item.endDate)]);
    const minMs = Math.min(...dates) - 2 * 86_400_000;
    const maxMs = Math.max(...dates) + 4 * 86_400_000;
    const span = Math.max(14, Math.ceil((maxMs - minMs) / 86_400_000));

    const stepDays = zoom === "day" ? 1 : zoom === "week" ? 7 : 14;
    const generatedTicks: Array<{ label: string; leftPx: number }> = [];
    for (let d = 0; d <= span; d += stepDays) {
      const dt = new Date(minMs + d * 86_400_000);
      generatedTicks.push({
        label: dt.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }),
        leftPx: d * px,
      });
    }

    const nowOffset = (todayMs - minMs) / 86_400_000;
    const todayPos = nowOffset >= 0 && nowOffset <= span ? Math.round(nowOffset * px) : null;

    let crit = new Set<string>();
    try {
      const nodes = items.map((item) => ({
        id: item.id,
        durationDays: Math.max(1, Math.ceil((safeMs(item.endDate) - safeMs(item.startDate)) / 86_400_000)),
      }));
      const result = computeCriticalPath(nodes, edges);
      crit = new Set(result.criticalTaskIds);
    } catch {
      crit = new Set();
    }
    return { startMs: minMs, totalDays: span, criticalIds: crit, ticks: generatedTicks, todayPx: todayPos };
  }, [items, edges, zoom, todayMs]);

  const pxPerDay = zoom === "day" ? 36 : zoom === "week" ? 18 : 9;
  const chartWidth = Math.max(640, totalDays * pxPerDay);

  return (
    <Card className="p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" role="group" aria-label="Timeline zoom">
          {(["day", "week", "month"] as const).map((z) => (
            <Button
              key={z}
              size="sm"
              aria-pressed={zoom === z}
              variant={zoom === z ? "primary" : "secondary"}
              onClick={() => setZoom(z)}
            >
              {z[0].toUpperCase() + z.slice(1)}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="Timeline display mode">
          <Button
            size="sm"
            aria-pressed={viewMode === "gantt"}
            variant={viewMode === "gantt" ? "primary" : "secondary"}
            onClick={() => setViewMode("gantt")}
          >
            Timeline view
          </Button>
          <Button
            size="sm"
            aria-pressed={viewMode === "table"}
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
                <th className="py-2 pr-4">Progress</th>
                <th className="py-2 pr-4">Baseline</th>
                <th className="py-2">Critical Path</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-[var(--border-default)] last:border-0">
                  <td className="py-2.5 pr-4 font-medium text-[var(--text-main)]">{item.title}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">{item.startDate.slice(0, 10)}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">{item.endDate.slice(0, 10)}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    {item.progressPercent !== undefined ? `${Math.round(item.progressPercent)}%` : "—"}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">{item.baselineEndDate ?? "—"}</td>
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
          <div style={{ width: chartWidth + 230 }} className="relative space-y-2">
            {/* Date header axis */}
            <div className="flex items-end border-b border-[var(--border-default)] pb-2">
              <div className="sticky left-0 z-10 w-[218px] shrink-0 bg-[var(--bg-surface)] pr-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Workstream / Milestone
              </div>
              <div className="relative h-5 flex-1">
                {ticks.map((tick) => (
                  <span
                    key={tick.leftPx}
                    style={{ left: tick.leftPx }}
                    className="absolute bottom-0 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums"
                  >
                    {tick.label}
                  </span>
                ))}
              </div>
            </div>

            {items.map((item) => {
              const itemStart = safeMs(item.startDate);
              const itemEnd = safeMs(item.endDate);
              const leftPx = Math.max(0, Math.round(((itemStart - startMs) / 86_400_000) * pxPerDay));
              const widthPx = item.isMilestone
                ? 14
                : Math.max(24, Math.round(((itemEnd - itemStart) / 86_400_000) * pxPerDay));
              const baselineLeftPx =
                item.baselineEndDate != null
                  ? Math.max(0, Math.round(((safeMs(item.baselineEndDate) - startMs) / 86_400_000) * pxPerDay))
                  : null;
              const isCritical = criticalIds.has(item.id);
              const progress = Math.min(100, Math.max(0, item.progressPercent ?? 0));

              return (
                <div key={item.id} className="flex items-center gap-3">
                  <div className="sticky left-0 z-10 w-[210px] shrink-0 truncate bg-[var(--bg-surface)] pr-2 text-xs font-medium text-[var(--text-main)]">
                    {item.title}
                  </div>
                  <div className="relative h-8 flex-1 rounded-md bg-[var(--bg-subtle)]/70">
                    {todayPx !== null && (
                      <div
                        style={{ left: todayPx }}
                        className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-[var(--accent-bar)]/70"
                        title="Today"
                      />
                    )}
                    {baselineLeftPx !== null && !item.isMilestone && (
                      <div
                        style={{ left: leftPx, width: Math.max(8, baselineLeftPx - leftPx) }}
                        title={`Baseline end: ${item.baselineEndDate}`}
                        className="absolute top-2.5 h-3 rounded border border-dashed border-[var(--text-subtle)]/60"
                      />
                    )}
                    {item.isMilestone ? (
                      <div
                        style={{ left: leftPx }}
                        title={`${item.title}: ${item.endDate.slice(0, 10)} (Milestone)`}
                        className="absolute top-[9px] h-[14px] w-[14px] rotate-45 rounded-[2px] border border-white/40 bg-[var(--review)] shadow-sm"
                      />
                    ) : (
                      <div
                        style={{ left: leftPx, width: widthPx }}
                        title={`${item.title}: ${item.startDate.slice(0, 10)} → ${item.endDate.slice(0, 10)}${isCritical ? " (Critical path)" : ""}`}
                        className={`absolute top-1.5 h-5 overflow-hidden rounded-md ${
                          isCritical ? "bg-[var(--danger)]/25 ring-1 ring-[var(--danger)]/60" : "bg-[var(--primary)]/25 ring-1 ring-[var(--primary)]/50"
                        }`}
                      >
                        <div
                          style={{ width: `${progress > 0 ? progress : 100}%` }}
                          className={`h-full ${isCritical ? "bg-[var(--danger)]" : "bg-[var(--primary)]"}`}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--text-subtle)]">
            Highlighted bars show critical path tasks; diamonds denote milestones; vertical line marks today. Switch to Accessible table for screen-reader navigation.
          </p>
        </div>
      )}
    </Card>
  );
}
