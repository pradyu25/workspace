import { describe, expect, it, vi } from "vitest";
import { logStructured, measureLatency, TimeoutError, withTimeout } from "@/lib/observability/logger";

describe("observability helpers", () => {
  it("emits valid structured JSON logs", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    logStructured("info", "api.request", { route: "/api/health", durationMs: 12.5 });
    expect(spy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(spy.mock.calls[0][0] as string);
    expect(parsed.level).toBe("info");
    expect(parsed.event).toBe("api.request");
    expect(parsed.route).toBe("/api/health");
    expect(parsed.durationMs).toBe(12.5);
    spy.mockRestore();
  });

  it("resolves fast operations and rejects timed-out operations with TimeoutError", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 100, "Fast op")).resolves.toBe("ok");
    await expect(
      withTimeout(new Promise(() => {}), 20, "Slow upstream")
    ).rejects.toBeInstanceOf(TimeoutError);
  });

  it("measures elapsed duration in milliseconds", async () => {
    const { result, durationMs } = await measureLatency(async () => 42);
    expect(result).toBe(42);
    expect(durationMs).toBeGreaterThanOrEqual(0);
  });
});
