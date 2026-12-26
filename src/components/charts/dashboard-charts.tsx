"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export interface ScheduleChartDatum {
  label: string;
  count: number;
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
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
            <XAxis dataKey="label" tick={{ fill: "var(--text-subtle)", fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--text-subtle)", fontSize: 11 }} />
            <Tooltip
              contentStyle={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Bar dataKey="count" fill="#3455DB" radius={[6, 6, 0, 0]} />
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
