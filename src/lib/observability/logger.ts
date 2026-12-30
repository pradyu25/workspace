export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  event: string;
  durationMs?: number;
  requestId?: string | null;
  route?: string;
  message?: string;
  meta?: Record<string, string | number | boolean | null | undefined>;
}

/**
 * Emits single-line structured JSON logs suitable for Vercel log drains and p95 latency tracking.
 * Callers must never pass secrets, tokens, or full PII payloads in `meta`.
 */
export function logStructured(
  level: LogLevel,
  event: string,
  details: Omit<StructuredLogEntry, "timestamp" | "level" | "event"> = {}
): void {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...details,
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export class TimeoutError extends Error {
  constructor(label: string, timeoutMs: number) {
    super(`${label} timed out after ${timeoutMs}ms`);
    this.name = "TimeoutError";
  }
}

/**
 * Races an async operation against a hard timeout so slow upstream calls fail predictably.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = "Request"
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(label, timeoutMs)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Measures execution duration in milliseconds for p95 latency telemetry.
 */
export async function measureLatency<T>(
  fn: () => Promise<T>
): Promise<{ result: T; durationMs: number }> {
  const start = performance.now();
  const result = await fn();
  return { result, durationMs: Math.round((performance.now() - start) * 100) / 100 };
}
