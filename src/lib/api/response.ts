import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DatabaseNotConfiguredError } from "@/lib/db";
import { AuthError } from "@/lib/auth/session";
import { logStructured, TimeoutError } from "@/lib/observability/logger";

export interface PaginationParams {
  limit: number;
  offset: number;
}

export function parsePagination(request: Request, defaultLimit = 50, maxLimit = 100): PaginationParams {
  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get("limit") ?? defaultLimit);
  const rawOffset = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), maxLimit)
    : defaultLimit;
  const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;
  return { limit, offset };
}

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json(meta ? { data, ...meta } : { data }, { status });
}

export function fail(error: string, status = 400, details?: unknown) {
  return NextResponse.json(details ? { error, details } : { error }, { status });
}

export function handleApiError(error: unknown) {
  if (error instanceof DatabaseNotConfiguredError) {
    return fail("DATABASE_URL is not configured", 503, { code: "configuration_required" });
  }
  if (error instanceof AuthError) {
    return fail(error.message, error.status);
  }
  if (error instanceof TimeoutError) {
    logStructured("warn", "api.timeout", { message: error.message });
    return fail("Upstream request timed out. Please try again.", 504);
  }
  if (error instanceof ZodError) {
    return fail("Validation failed", 400, error.flatten());
  }
  if (error && typeof error === "object" && "code" in error) {
    const pgCode = String((error as { code: unknown }).code);
    if (pgCode === "23505") return fail("A record with these unique details already exists", 409);
    if (pgCode === "23503") return fail("Referenced record does not exist", 400);
    if (pgCode === "22P02") return fail("Invalid identifier format", 400);
    if (pgCode === "57014") return fail("Database query timed out. Please narrow your filter and retry.", 504);
    if (pgCode === "P0001") {
      return fail(error instanceof Error ? error.message : "Database rule violation", 400);
    }
  }
  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : "";
  const message = error instanceof Error ? error.message : "Unknown error";
  const isPrerenderBailout =
    digest === "DYNAMIC_SERVER_USAGE" ||
    digest === "NEXT_PRERENDER_INTERRUPTED" ||
    message.includes("couldn't be rendered statically") ||
    message.includes("During prerendering");
  if (!isPrerenderBailout) {
    logStructured("error", "api.unhandled_error", { message });
  }
  return fail("Unexpected server error", 500);
}

// Lightweight per-instance sliding-window rate limiter with bounded eviction.
// Supplement with Redis/Upstash or edge WAF rules in scaled deployments.
const MAX_RATE_LIMIT_BUCKETS = 10_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function pruneBuckets(now: number) {
  if (buckets.size < MAX_RATE_LIMIT_BUCKETS) return;
  for (const [k, v] of buckets) {
    if (v.resetAt <= now) buckets.delete(k);
  }
  if (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) buckets.delete(oldestKey);
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
  return request.headers.get("x-real-ip")?.trim().slice(0, 64) ?? "unknown";
}

export function checkRateLimit(key: string, maxRequests = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  pruneBuckets(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

export function resetRateLimitBuckets() {
  buckets.clear();
}
