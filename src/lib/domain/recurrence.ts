export interface RecurrenceRule {
  frequency: "daily" | "weekly" | "monthly";
  interval: number;
  untilDate?: string; // YYYY-MM-DD
  count?: number;
}

export function generateRecurrenceDates(
  startDate: string,
  rule: RecurrenceRule,
  horizonDays = 90
): string[] {
  const interval = Math.max(1, Math.trunc(rule.interval || 1));
  const maxCount = rule.count ? Math.min(rule.count, 365) : 365;
  const [y, m, d] = startDate.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(start.getTime())) return [];

  const horizonEnd = new Date(start.getTime() + horizonDays * 86_400_000);
  const until = rule.untilDate
    ? (() => {
        const [uy, um, ud] = rule.untilDate!.split("-").map(Number);
        return new Date(Date.UTC(uy, um - 1, ud));
      })()
    : horizonEnd;

  const cap = until < horizonEnd ? until : horizonEnd;
  const dates: string[] = [];
  let cursor = new Date(start.getTime());

  while (cursor <= cap && dates.length < maxCount) {
    dates.push(cursor.toISOString().slice(0, 10));
    const next = new Date(cursor.getTime());
    if (rule.frequency === "daily") {
      next.setUTCDate(next.getUTCDate() + interval);
    } else if (rule.frequency === "weekly") {
      next.setUTCDate(next.getUTCDate() + interval * 7);
    } else {
      next.setUTCMonth(next.getUTCMonth() + interval);
    }
    cursor = next;
  }

  return dates;
}
