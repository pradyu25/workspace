import { describe, expect, it, vi, beforeEach } from "vitest";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  handleApiError,
  resetRateLimitBuckets,
} from "@/lib/api/response";
import { calendarEventSchema } from "@/lib/api/schemas";
import { AuthError } from "@/lib/auth/session";
import { DatabaseNotConfiguredError } from "@/lib/db";

describe("handleApiError", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("maps DatabaseNotConfiguredError to 503", async () => {
    const res = handleApiError(new DatabaseNotConfiguredError());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.details).toEqual({ code: "configuration_required" });
  });

  it("preserves AuthError status and message", async () => {
    const res = handleApiError(new AuthError("Forbidden", 403));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Forbidden");
  });

  it("formats ZodError as 400 validation failure", async () => {
    const result = z.object({ title: z.string().min(3) }).safeParse({ title: "a" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const res = handleApiError(result.error);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("Validation failed");
    }
  });

  it("maps common Postgres error codes without leaking internal messages", async () => {
    expect(handleApiError({ code: "23505" }).status).toBe(409);
    expect(handleApiError({ code: "23503" }).status).toBe(400);
    expect(handleApiError({ code: "22P02" }).status).toBe(400);
  });

  it("hides raw 500 error messages and logs real unexpected errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = handleApiError(new Error("password authentication failed for user secret"));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Unexpected server error");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("suppresses console.error for Next.js DYNAMIC_SERVER_USAGE prerender bailouts", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const bailout = Object.assign(new Error("Dynamic server usage"), {
      digest: "DYNAMIC_SERVER_USAGE",
    });
    const res = handleApiError(bailout);
    expect(res.status).toBe(500);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("checkRateLimit and getClientIp", () => {
  beforeEach(() => {
    resetRateLimitBuckets();
  });

  it("enforces sliding-window limit per key", () => {
    expect(checkRateLimit("user:1", 2, 60_000)).toBe(true);
    expect(checkRateLimit("user:1", 2, 60_000)).toBe(true);
    expect(checkRateLimit("user:1", 2, 60_000)).toBe(false);
    expect(checkRateLimit("user:2", 2, 60_000)).toBe(true);
  });

  it("extracts first IP from x-forwarded-for", () => {
    const req = new Request("https://example.com", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(req)).toBe("203.0.113.10");
  });
});

describe("calendarEventSchema", () => {
  it("accepts all database-supported event types and rejects unsupported values", () => {
    for (const eventType of ["meeting", "deadline", "milestone", "holiday", "personal"]) {
      const parsed = calendarEventSchema.safeParse({
        title: "Sprint Review",
        eventType,
        startsAt: "2026-12-30T10:00:00.000Z",
        endsAt: "2026-12-30T11:00:00.000Z",
      });
      expect(parsed.success).toBe(true);
    }
    const invalid = calendarEventSchema.safeParse({
      title: "Bad event",
      eventType: "review",
      startsAt: "2026-12-30T10:00:00.000Z",
      endsAt: "2026-12-30T11:00:00.000Z",
    });
    expect(invalid.success).toBe(false);
  });
});
