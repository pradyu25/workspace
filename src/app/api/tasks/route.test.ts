import { describe, expect, it } from "vitest";
import { taskSchema, teamSchema, teamUpdateSchema } from "@/lib/api/schemas";

describe("taskSchema (project & independent daily tasks)", () => {
  it("accepts an independent daily task without projectId", () => {
    const parsed = taskSchema.parse({
      title: "Review daily stand-up notes",
      isDaily: true,
      dueDate: "2026-12-29",
    });
    expect(parsed.projectId).toBeUndefined();
    expect(parsed.isDaily).toBe(true);
    expect(parsed.dueDate).toBe("2026-12-29");
    expect(parsed.assigneeIds).toEqual([]);
  });

  it("accepts a project-related task assigned to a team and members", () => {
    const projectId = "11111111-1111-4111-8111-111111111111";
    const teamId = "22222222-2222-4222-8222-222222222222";
    const memberId = "33333333-3333-4333-8333-333333333333";
    const parsed = taskSchema.parse({
      title: "Ship Peerup landing page",
      projectId,
      teamId,
      isDaily: true,
      assigneeIds: [memberId],
      dueDate: "2026-12-29T18:00:00.000Z",
    });
    expect(parsed.projectId).toBe(projectId);
    expect(parsed.teamId).toBe(teamId);
    expect(parsed.assigneeIds).toEqual([memberId]);
  });

  it("rejects an invalid due date format", () => {
    expect(
      taskSchema.safeParse({
        title: "Bad date",
        dueDate: "29/12/2026",
      }).success
    ).toBe(false);
  });
});

describe("teamSchema", () => {
  it("accepts creating a team with initial memberIds", () => {
    const leadId = "44444444-4444-4444-8444-444444444444";
    const parsed = teamSchema.parse({
      name: "Operations",
      description: "Daily execution team",
      leadUserId: leadId,
      memberIds: [leadId],
    });
    expect(parsed.name).toBe("Operations");
    expect(parsed.memberIds).toEqual([leadId]);
  });

  it("allows partial updates via teamUpdateSchema", () => {
    expect(teamUpdateSchema.parse({ description: "Updated scope" }).description).toBe(
      "Updated scope"
    );
  });
});
