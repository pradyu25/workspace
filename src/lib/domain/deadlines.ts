export type ScheduleHealth =
  | "on_track"
  | "upcoming"
  | "due_today"
  | "at_risk"
  | "overdue"
  | "blocked"
  | "completed_on_time"
  | "completed_late";

export interface DeadlineEvaluationInput {
  dueDate: string | Date | null | undefined;
  originalDueDate?: string | Date | null;
  completedAt?: string | Date | null;
  isBlocked?: boolean;
  now?: Date;
  timezone?: string;
  workingDays?: number[]; // 0 = Sun, 1 = Mon ... 6 = Sat
  holidays?: string[]; // YYYY-MM-DD strings
  upcomingWindowDays?: number;
  progressPercent?: number;
  expectedProgressPercent?: number;
}

export interface DeadlineEvaluationResult {
  health: ScheduleHealth;
  isOverdue: boolean;
  daysRemaining: number | null;
  workingDaysRemaining: number | null;
  deadlineWasRevised: boolean;
  revisedByDays: number | null;
}

function toDateKeyInZone(date: Date, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function parseDateKey(input: string | Date): string {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return input;
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function diffCalendarDays(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function countWorkingDaysBetween(
  fromKey: string,
  toKey: string,
  workingDays: number[] = [1, 2, 3, 4, 5],
  holidays: string[] = []
): number {
  if (fromKey === toKey) return 0;
  const holidaySet = new Set(holidays);
  const workingSet = new Set(workingDays);
  const forward = fromKey < toKey;
  const start = forward ? fromKey : toKey;
  const end = forward ? toKey : fromKey;

  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const limit = new Date(Date.UTC(ey, em - 1, ed));

  let count = 0;
  cursor.setUTCDate(cursor.getUTCDate() + 1);
  while (cursor <= limit) {
    const key = cursor.toISOString().slice(0, 10);
    if (workingSet.has(cursor.getUTCDay()) && !holidaySet.has(key)) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return forward ? count : -count;
}

export function evaluateDeadline(input: DeadlineEvaluationInput): DeadlineEvaluationResult {
  const timezone = input.timezone ?? "UTC";
  const now = input.now ?? new Date();
  const workingDays = input.workingDays ?? [1, 2, 3, 4, 5];
  const holidays = input.holidays ?? [];
  const upcomingWindowDays = input.upcomingWindowDays ?? 3;

  if (!input.dueDate) {
    return {
      health: input.isBlocked ? "blocked" : "on_track",
      isOverdue: false,
      daysRemaining: null,
      workingDaysRemaining: null,
      deadlineWasRevised: false,
      revisedByDays: null,
    };
  }

  const dueKey = parseDateKey(input.dueDate);
  const originalKey = input.originalDueDate ? parseDateKey(input.originalDueDate) : dueKey;
  const deadlineWasRevised = Boolean(originalKey && dueKey && originalKey !== dueKey);
  const revisedByDays = deadlineWasRevised ? diffCalendarDays(originalKey, dueKey) : 0;

  if (input.completedAt) {
    const completedKey = toDateKeyInZone(
      input.completedAt instanceof Date ? input.completedAt : new Date(input.completedAt),
      timezone
    );
    const late = completedKey > dueKey;
    return {
      health: late ? "completed_late" : "completed_on_time",
      isOverdue: false,
      daysRemaining: 0,
      workingDaysRemaining: 0,
      deadlineWasRevised,
      revisedByDays,
    };
  }

  const todayKey = toDateKeyInZone(now, timezone);
  const daysRemaining = diffCalendarDays(todayKey, dueKey);
  const workingDaysRemaining = countWorkingDaysBetween(todayKey, dueKey, workingDays, holidays);

  if (input.isBlocked) {
    return {
      health: "blocked",
      isOverdue: daysRemaining < 0,
      daysRemaining,
      workingDaysRemaining,
      deadlineWasRevised,
      revisedByDays,
    };
  }

  if (daysRemaining < 0) {
    return {
      health: "overdue",
      isOverdue: true,
      daysRemaining,
      workingDaysRemaining,
      deadlineWasRevised,
      revisedByDays,
    };
  }

  if (daysRemaining === 0) {
    return {
      health: "due_today",
      isOverdue: false,
      daysRemaining: 0,
      workingDaysRemaining: 0,
      deadlineWasRevised,
      revisedByDays,
    };
  }

  // Forecast risk is only asserted when actual progress vs expected progress data is supplied.
  if (
    typeof input.progressPercent === "number" &&
    typeof input.expectedProgressPercent === "number" &&
    input.expectedProgressPercent - input.progressPercent >= 20
  ) {
    return {
      health: "at_risk",
      isOverdue: false,
      daysRemaining,
      workingDaysRemaining,
      deadlineWasRevised,
      revisedByDays,
    };
  }

  if (daysRemaining <= upcomingWindowDays) {
    return {
      health: "upcoming",
      isOverdue: false,
      daysRemaining,
      workingDaysRemaining,
      deadlineWasRevised,
      revisedByDays,
    };
  }

  return {
    health: "on_track",
    isOverdue: false,
    daysRemaining,
    workingDaysRemaining,
    deadlineWasRevised,
    revisedByDays,
  };
}
