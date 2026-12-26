import { describe, expect, it } from "vitest";
import { projectSchema } from "./route";

describe("projectSchema", () => {
  it("accepts a valid project", () => {
    expect(projectSchema.parse({ name: "Website launch", description: "Launch work" }).name).toBe("Website launch");
  });

  it("rejects a short project name", () => {
    expect(projectSchema.safeParse({ name: "A" }).success).toBe(false);
  });
});
