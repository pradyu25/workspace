import { describe, expect, it } from "vitest";
import { countWorkingDaysBetween, evaluateDeadline } from "@/lib/domain/deadlines";
import { calculateProjectProgress } from "@/lib/domain/progress";
import { computeCriticalPath, wouldCreateCycle } from "@/lib/domain/dependencies";
import { evaluateApprovalDecision } from "@/lib/domain/approvals";
import {
  buildAutomationIdempotencyKey,
  evaluateConditions,
  shouldBlockAutomationLoop,
} from "@/lib/domain/automations";
import { generateRecurrenceDates } from "@/lib/domain/recurrence";
import { buildNotificationDedupKey, shouldDeliverNotification } from "@/lib/domain/notifications";
import {
  buildSafeDownloadHeaders,
  buildTenantStoragePath,
  hashToken,
  isBlockedUploadExtension,
  sanitizeFileName,
  sanitizeRichTextHtml,
  validateUploadPolicy,
} from "@/lib/domain/security";
import {
  computeRetentionCutoff,
  isOptionalAnalyticsEnabled,
  requiresPolicyReacceptance,
} from "@/lib/domain/privacy";
import { sanitizeAnalyticsProperties } from "@/lib/domain/analytics";
import {
  canAccessPrivateChannel,
  canAccessProject,
  canAssignRole,
  hasPermission,
} from "@/lib/auth/permissions";
import { buildCsv, escapeCsvCell } from "@/lib/utils";

describe("deadline engine", () => {
  it("classifies overdue, due_today, upcoming, on_track, blocked, and completed states", () => {
    const now = new Date("2026-05-10T10:00:00Z");

    expect(evaluateDeadline({ dueDate: "2026-05-08", now }).health).toBe("overdue");
    expect(evaluateDeadline({ dueDate: "2026-05-10", now }).health).toBe("due_today");
    expect(evaluateDeadline({ dueDate: "2026-05-12", now }).health).toBe("upcoming");
    expect(evaluateDeadline({ dueDate: "2026-05-30", now }).health).toBe("on_track");
    expect(evaluateDeadline({ dueDate: "2026-05-30", isBlocked: true, now }).health).toBe("blocked");
    expect(
      evaluateDeadline({ dueDate: "2026-05-08", completedAt: "2026-05-07T09:00:00Z", now }).health
    ).toBe("completed_on_time");
    expect(
      evaluateDeadline({ dueDate: "2026-05-08", completedAt: "2026-05-09T09:00:00Z", now }).health
    ).toBe("completed_late");
  });

  it("never counts completed tasks as overdue", () => {
    const result = evaluateDeadline({
      dueDate: "2026-01-01",
      completedAt: "2026-01-02T00:00:00Z",
      now: new Date("2026-05-10T00:00:00Z"),
    });
    expect(result.isOverdue).toBe(false);
  });

  it("flags forecast-based at_risk only when actual vs expected progress is supplied", () => {
    const now = new Date("2026-05-10T00:00:00Z");
    expect(
      evaluateDeadline({ dueDate: "2026-05-30", now, progressPercent: 20, expectedProgressPercent: 60 }).health
    ).toBe("at_risk");
    expect(evaluateDeadline({ dueDate: "2026-05-30", now }).health).toBe("on_track");
  });

  it("counts working days excluding weekends and holidays", () => {
    expect(countWorkingDaysBetween("2026-05-08", "2026-05-15", [1, 2, 3, 4, 5], ["2026-05-11"])).toBe(4);
  });
});

describe("progress engine", () => {
  it("supports task_based, weighted, and milestone_based progress", () => {
    const tasks = [
      { id: "1", status: "done" as const, weight: 1 },
      { id: "2", status: "in_progress" as const, weight: 3 },
      { id: "3", status: "cancelled" as const, weight: 10 },
    ];
    expect(calculateProjectProgress({ method: "task_based", tasks }).percent).toBe(50);
    expect(calculateProjectProgress({ method: "weighted", tasks }).percent).toBe(25);
    expect(
      calculateProjectProgress({
        method: "milestone_based",
        tasks: [],
        milestones: [
          { id: "m1", weight: 2, completedAt: "2026-05-01", requiresApproval: true, approvedAt: "2026-05-02" },
          { id: "m2", weight: 2, completedAt: "2026-05-03", requiresApproval: true, approvedAt: null },
        ],
      }).percent
    ).toBe(50);
  });

  it("blocks project completion when mandatory closure approval is outstanding", () => {
    const result = calculateProjectProgress({
      method: "task_based",
      tasks: [{ id: "1", status: "done" }],
      requiresClosureApproval: true,
      closureApprovedAt: null,
    });
    expect(result.percent).toBe(100);
    expect(result.canMarkProjectComplete).toBe(false);
    expect(result.blockers.length).toBeGreaterThan(0);
  });
});

describe("dependency graph & critical path", () => {
  it("prevents direct and indirect circular dependencies", () => {
    const edges = [
      { predecessorTaskId: "a", successorTaskId: "b" },
      { predecessorTaskId: "b", successorTaskId: "c" },
    ];
    expect(wouldCreateCycle(edges, { predecessorTaskId: "a", successorTaskId: "a" })).toBe(true);
    expect(wouldCreateCycle(edges, { predecessorTaskId: "c", successorTaskId: "a" })).toBe(true);
    expect(wouldCreateCycle(edges, { predecessorTaskId: "a", successorTaskId: "c" })).toBe(false);
  });

  it("computes topological order and critical path correctly", () => {
    const res = computeCriticalPath(
      [
        { id: "a", durationDays: 3 },
        { id: "b", durationDays: 5 },
        { id: "c", durationDays: 2 },
      ],
      [
        { predecessorTaskId: "a", successorTaskId: "b" },
        { predecessorTaskId: "a", successorTaskId: "c" },
      ]
    );
    expect(res.projectDurationDays).toBe(8);
    expect(res.criticalTaskIds).toEqual(["a", "b"]);
    expect(res.schedule.c.slack).toBe(3);
  });
});

describe("approvals & segregation of duties", () => {
  it("blocks self-approval when segregation of duties is enabled", () => {
    const out = evaluateApprovalDecision({
      mode: "single",
      requestedBy: "u1",
      reviewerIds: ["u1"],
      currentActorId: "u1",
      decision: "approved",
      segregationOfDuties: true,
      existingDecisions: [],
      currentStep: 0,
    });
    expect(out.allowed).toBe(false);
  });

  it("requires a reason on rejection", () => {
    const out = evaluateApprovalDecision({
      mode: "single",
      requestedBy: "u1",
      reviewerIds: ["u2"],
      currentActorId: "u2",
      decision: "rejected",
      reason: "",
      segregationOfDuties: true,
      existingDecisions: [],
      currentStep: 0,
    });
    expect(out.allowed).toBe(false);
  });

  it("advances sequential approvals step by step", () => {
    const step1 = evaluateApprovalDecision({
      mode: "sequential",
      requestedBy: "u0",
      reviewerIds: ["u1", "u2"],
      currentActorId: "u1",
      decision: "approved",
      segregationOfDuties: true,
      existingDecisions: [],
      currentStep: 0,
    });
    expect(step1.allowed).toBe(true);
    expect(step1.nextStatus).toBe("pending");
    expect(step1.nextStep).toBe(1);

    const outOfOrder = evaluateApprovalDecision({
      mode: "sequential",
      requestedBy: "u0",
      reviewerIds: ["u1", "u2"],
      currentActorId: "u2",
      decision: "approved",
      segregationOfDuties: true,
      existingDecisions: [],
      currentStep: 0,
    });
    expect(outOfOrder.allowed).toBe(false);
  });
});

describe("automations, recurrence, notifications", () => {
  it("evaluates conditions, idempotency keys, and loop guards", () => {
    expect(
      evaluateConditions([{ field: "priority", operator: "equals", value: "urgent" }], { priority: "urgent" })
    ).toBe(true);
    expect(
      buildAutomationIdempotencyKey({ ruleId: "r1", triggerEvent: "task_assigned", entityId: "t1", eventFingerprint: "f1" })
    ).toBe("auto:r1:task_assigned:t1:f1");
    expect(
      shouldBlockAutomationLoop({
        depth: 3,
        visitedRuleIds: [],
        currentRuleId: "r1",
        runsInLastHour: 1,
        maxRunsPerHour: 10,
      }).blocked
    ).toBe(true);
  });

  it("generates bounded recurring dates", () => {
    expect(generateRecurrenceDates("2026-05-01", { frequency: "weekly", interval: 1, count: 3 })).toEqual([
      "2026-05-01",
      "2026-05-08",
      "2026-05-15",
    ]);
  });

  it("builds notification dedup keys and respects mentionsOnly", () => {
    expect(
      buildNotificationDedupKey({ recipientId: "u1", category: "deadline", entityType: "task", entityId: "t1", bucket: "2026-05-10" })
    ).toBe("deadline:task:t1:u1:2026-05-10");
    expect(shouldDeliverNotification({ inAppEnabled: true, mentionsOnly: true, category: "task", isMention: false })).toBe(false);
    expect(shouldDeliverNotification({ inAppEnabled: true, mentionsOnly: true, category: "security", isMention: false })).toBe(true);
  });
});

describe("RBAC, tenant isolation & private DM protection", () => {
  it("revokes all permissions for deactivated members", () => {
    expect(
      hasPermission(
        { userId: "u1", organisationId: "org1", memberStatus: "deactivated", role: "owner" },
        "projects.read"
      )
    ).toBe(false);
  });

  it("prevents administrators from reading private DMs or private channels by role alone", () => {
    expect(
      canAccessPrivateChannel({
        ctx: { userId: "admin1", organisationId: "org1", memberStatus: "active", role: "super_admin" },
        channelOrgId: "org1",
        channelKind: "dm",
        isChannelMember: false,
      })
    ).toBe(false);
    expect(
      canAccessPrivateChannel({
        ctx: { userId: "m1", organisationId: "org1", memberStatus: "active", role: "team_member" },
        channelOrgId: "org1",
        channelKind: "dm",
        isChannelMember: true,
      })
    ).toBe(true);
  });

  it("blocks cross-tenant project access", () => {
    expect(
      canAccessProject({
        ctx: { userId: "u1", organisationId: "org1", memberStatus: "active", role: "owner" },
        projectOrgId: "org2",
        visibility: "organisation",
        isProjectMember: false,
        ownerId: null,
        managerId: null,
      })
    ).toBe(false);
  });
});

describe("security, privacy & analytics sanitizers", () => {
  it("blocks dangerous file extensions and enforces quota", () => {
    expect(isBlockedUploadExtension("payload.exe")).toBe(true);
    expect(isBlockedUploadExtension("report.pdf")).toBe(false);
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(
      buildTenantStoragePath({ organisationId: "org-1", fileId: "f-1", version: 2, fileName: "spec.pdf" })
    ).toBe("org/org-1/files/f-1/v2/spec.pdf");
    expect(
      validateUploadPolicy({
        fileName: "big.pdf",
        mimeType: "application/pdf",
        sizeBytes: 200,
        maxUploadBytes: 1000,
        storageUsedBytes: 900,
        storageQuotaBytes: 1000,
      }).allowed
    ).toBe(false);
  });

  it("sanitizes XSS vectors and sets sandboxed download headers", () => {
    const clean = sanitizeRichTextHtml('<p onclick="alert(1)">Hello</p><script>alert(2)</script>');
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("onclick");
    expect(buildSafeDownloadHeaders("page.html", "text/html", true)["Content-Disposition"]).toContain("attachment");
  });

  it("neutralizes CSV formula injection", () => {
    expect(escapeCsvCell("=cmd|'/C calc'!A0")).toBe("'=cmd|'/C calc'!A0");
    expect(buildCsv(["Name"], [["=SUM(A1:A2)"]])).toContain("'=SUM(A1:A2)");
  });

  it("keeps optional analytics disabled by default and strips sensitive keys", () => {
    expect(isOptionalAnalyticsEnabled([])).toBe(false);
    expect(
      requiresPolicyReacceptance({
        records: [{ purpose: "terms_acceptance", policySlug: "terms", policyVersion: "1.0", granted: true, recordedAt: "2026-01-01T00:00:00Z" }],
        purpose: "terms_acceptance",
        currentVersion: "2.0",
      })
    ).toBe(true);
    expect(computeRetentionCutoff(30, new Date("2026-05-31T00:00:00Z")).toISOString().slice(0, 10)).toBe("2026-05-01");
    expect(
      sanitizeAnalyticsProperties({ event: "click", password: "secret", message: "private dm", count: 2 })
    ).toEqual({ event: "click", count: 2 });
  });

  it("enforces role hierarchy and blocks privilege escalation", () => {
    expect(canAssignRole("department_manager", "owner")).toBe(false);
    expect(canAssignRole("department_manager", "super_admin")).toBe(false);
    expect(canAssignRole("department_manager", "department_manager")).toBe(false);
    expect(canAssignRole("department_manager", "project_manager")).toBe(true);
    expect(canAssignRole("super_admin", "owner")).toBe(false);
    expect(canAssignRole("owner", "super_admin")).toBe(true);
  });

  it("blocks disguised double extensions, trailing dots, and unquoted/entity XSS vectors", () => {
    expect(isBlockedUploadExtension("report.html.txt")).toBe(true);
    expect(isBlockedUploadExtension("shell.php. ")).toBe(true);
    expect(isBlockedUploadExtension("vector.svgz")).toBe(true);
    expect(isBlockedUploadExtension("macro.xlsm")).toBe(true);
    expect(isBlockedUploadExtension("brief.docx")).toBe(false);

    const xss = sanitizeRichTextHtml(
      '<a href=javascript:alert(1)>bad</a><a href="&#106;avascript:alert(2)">ent</a><img/onerror=alert(3)/src=x><a href="https://peerup.in">ok</a>'
    );
    expect(xss).not.toContain("javascript:");
    expect(xss).not.toContain("onerror");
    expect(xss).not.toContain("<img");
    expect(xss).toContain('href="https://peerup.in"');
    expect(xss).toContain('rel="noopener noreferrer nofollow"');

    const h1 = hashToken("tok-123", "secret-a");
    const h2 = hashToken("tok-123", "secret-b");
    expect(h1).toHaveLength(64);
    expect(h1).not.toBe(h2);
  });
});
