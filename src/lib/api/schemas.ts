import { z } from "zod";
import { BUILT_IN_ROLES, PERMISSIONS } from "@/lib/auth/permissions";

export const organisationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  defaultTimezone: z.string().trim().min(1).max(64).default("UTC"),
  brandPrimaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#3455DB"),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  headUserId: z.string().uuid().optional().nullable(),
});

export const teamSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  departmentId: z.string().uuid().optional().nullable(),
  leadUserId: z.string().uuid().optional().nullable(),
  memberIds: z.array(z.string().uuid()).max(100).default([]),
});

export const teamUpdateSchema = teamSchema.partial();

export const customRoleSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2)
    .max(48)
    .regex(/^[a-z0-9_]+$/),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
  permissions: z.array(z.enum(PERMISSIONS)).min(1),
});

export const invitationSchema = z.object({
  email: z.string().trim().email().max(255),
  roleKey: z.enum(BUILT_IN_ROLES).default("team_member"),
  expiresInHours: z.number().int().min(1).max(720).default(72),
});

export const projectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  organizationId: z.string().uuid().optional(),
  projectCode: z.string().trim().max(32).optional(),
  clientName: z.string().trim().max(120).optional(),
  departmentId: z.string().uuid().optional().nullable(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  status: z.enum(["planned", "active", "on_hold", "completed", "cancelled"]).default("planned"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  budget: z.number().nonnegative().max(1_000_000_000).optional().nullable(),
  estimatedHours: z.number().nonnegative().max(100_000).default(0),
  progressMethod: z.enum(["task_based", "weighted", "milestone_based"]).default("task_based"),
  visibility: z.enum(["private", "team", "department", "organisation"]).default("organisation"),
  requiresClosureApproval: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
});

const dateOrDatetimeSchema = z.union([
  z.string().datetime(),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
]);

export const taskSchema = z.object({
  projectId: z.string().uuid().optional().nullable(),
  teamId: z.string().uuid().optional().nullable(),
  isDaily: z.boolean().default(false),
  assigneeIds: z.array(z.string().uuid()).max(50).default([]),
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]).default("todo"),
  stageKey: z.string().trim().min(1).max(64).default("todo"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  dueDate: dateOrDatetimeSchema.optional().nullable(),
  estimatedHours: z.number().nonnegative().max(10_000).default(0),
  weight: z.number().positive().max(100).default(1),
  labels: z.array(z.string().trim().min(1).max(32)).max(15).default([]),
  requiresApproval: z.boolean().default(false),
  parentTaskId: z.string().uuid().optional().nullable(),
  blockedReason: z.string().trim().max(500).optional().nullable(),
});

export const taskUpdateSchema = taskSchema.partial().extend({
  position: z.number().int().nonnegative().optional(),
  version: z.number().int().positive().optional(),
});

export const dependencySchema = z.object({
  predecessorTaskId: z.string().uuid(),
  successorTaskId: z.string().uuid(),
  dependencyType: z
    .enum(["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"])
    .default("finish_to_start"),
  lagDays: z.number().int().min(-365).max(365).default(0),
});

export const channelSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  kind: z.enum(["public", "private", "project", "department", "announcement", "dm", "group"]),
  projectId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  memberIds: z.array(z.string().uuid()).max(100).default([]),
});

export const messageSchema = z.object({
  channelId: z.string().uuid(),
  body: z.string().trim().min(1).max(10_000),
  clientMessageId: z.string().trim().min(1).max(128).optional(),
  parentMessageId: z.string().uuid().optional().nullable(),
  mentions: z.array(z.string().uuid()).max(50).default([]),
  linkedProjectId: z.string().uuid().optional().nullable(),
  linkedTaskId: z.string().uuid().optional().nullable(),
});

export const uploadIntentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(128),
  sizeBytes: z.number().int().positive(),
  projectId: z.string().uuid().optional().nullable(),
  folderId: z.string().uuid().optional().nullable(),
  fileId: z.string().uuid().optional().nullable(),
});

export const documentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z
    .enum(["note", "meeting_minutes", "knowledge_base", "project_doc", "template"])
    .default("note"),
  projectId: z.string().uuid().optional().nullable(),
  contentHtml: z.string().max(500_000).default(""),
  contentText: z.string().max(200_000).default(""),
  visibility: z.enum(["private", "team", "department", "organisation"]).default("organisation"),
});

export const approvalRequestSchema = z.object({
  entityType: z.enum(["project", "deadline_extension", "file", "task", "budget_change", "external_share", "project_completion"]),
  entityId: z.string().uuid(),
  title: z.string().trim().min(2).max(200),
  summary: z.string().trim().max(2000).optional(),
  mode: z.enum(["single", "sequential", "parallel", "conditional"]).default("single"),
  reviewerIds: z.array(z.string().uuid()).min(1).max(20),
  segregationOfDuties: z.boolean().default(true),
  dueAt: z.string().datetime().optional().nullable(),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected", "delegated"]),
  reason: z.string().trim().max(2000).optional(),
  delegateToUserId: z.string().uuid().optional(),
});

export const automationRuleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  projectId: z.string().uuid().optional().nullable(),
  triggerEvent: z.enum([
    "project_created",
    "task_assigned",
    "task_status_changed",
    "deadline_approaching",
    "deadline_missed",
    "file_uploaded",
    "review_submitted",
    "approval_rejected",
    "project_completed",
  ]),
  conditions: z
    .array(
      z.object({
        field: z.string().trim().min(1).max(64),
        operator: z.enum(["equals", "not_equals", "contains", "gt", "lt"]),
        value: z.union([z.string(), z.number(), z.boolean()]),
      })
    )
    .max(10)
    .default([]),
  actions: z
    .array(
      z.object({
        type: z.enum([
          "create_task",
          "assign_member",
          "send_notification",
          "change_priority",
          "request_approval",
          "create_project_folders",
          "create_project_channel",
          "update_field",
        ]),
        params: z.record(z.string(), z.unknown()).default({}),
      })
    )
    .min(1)
    .max(10),
  isEnabled: z.boolean().default(true),
  maxRunsPerHour: z.number().int().min(1).max(500).default(60),
});

export const calendarEventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  eventType: z.enum(["meeting", "deadline", "milestone", "holiday", "personal"]).default("meeting"),
  projectId: z.string().uuid().optional().nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
  agenda: z.string().trim().max(5000).optional(),
  notes: z.string().trim().max(5000).optional(),
});

export const consentSchema = z.object({
  purpose: z.enum([
    "terms_acceptance",
    "privacy_acknowledgement",
    "optional_analytics",
    "optional_preferences",
  ]),
  policySlug: z.string().trim().min(1).max(64),
  policyVersion: z.string().trim().min(1).max(64),
  granted: z.boolean(),
});

export const privacyRequestSchema = z.object({
  requesterEmail: z.string().trim().email().max(255),
  requestType: z.enum([
    "access",
    "export",
    "rectification",
    "erasure",
    "restriction",
    "objection",
    "copyright_report",
  ]),
  details: z.string().trim().min(10).max(5000),
});
