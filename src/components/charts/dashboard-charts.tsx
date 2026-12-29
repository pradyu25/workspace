"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export interface ScheduleChartDatum {
  label: string;
  count: number;
}

function barFillForLabel(label: string): string {
  const key = label.toLowerCase();
  if (key.includes("overdue") || key.includes("blocked")) return "var(--danger)";
  if (key.includes("risk") || key.includes("today") || key.includes("late")) return "var(--warning)";
  if (key.includes("track") || key.includes("on time")) return "var(--success)";
  if (key.includes("upcoming")) return "var(--primary)";
  return "var(--chart-secondary)";
}

export function ScheduleHealthChart({ data }: { data: ScheduleChartDatum[] }) {
  const hasValues = data.some((d) => d.count > 0);

  if (!hasValues) {
    return (
      <div className="grid h-56 place-items-center text-sm text-[var(--text-muted)]">
        No schedule health records available yet.
      </div>
    );
  }

  return (
    <div>
      <div className="h-56 w-full" aria-label="Bar chart showing project counts by schedule health">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-default)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--text-subtle)", fontSize: 11 }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--text-subtle)", fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: "var(--bg-subtle)", opacity: 0.45 }}
              contentStyle={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-chrome)",
                borderRadius: 10,
                fontSize: 12,
                color: "var(--text-main)",
              }}
              labelStyle={{ color: "var(--text-main)", fontWeight: 600 }}
              itemStyle={{ color: "var(--text-muted)" }}
            />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
              {data.map((entry) => (
                <Cell key={entry.label} fill={barFillForLabel(entry.label)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Schedule health counts</caption>
        <thead>
          <tr>
            <th>Status</th>
            <th>Count</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
