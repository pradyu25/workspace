import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { projectSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { calculateProjectProgress } from "@/lib/domain/progress";
import { evaluateDeadline } from "@/lib/domain/deadlines";
import { recordAuditEvent } from "@/lib/repositories/audit";

const patchSchema = projectSchema.partial().extend({
  deadlineRevisionReason: z.string().trim().min(3).max(500).optional(),
  archived: z.boolean().optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));

    const projectRes = await query(
      `select * from projects where id = $1 and organization_id = $2`,
      [id, session.organisationId]
    );
    const project = projectRes.rows[0];
    if (!project) return fail("Project not found", 404);

    const [tasksRes, milestonesRes, membersRes, risksRes] = await Promise.all([
      query(
        `select id, title, status, stage_key, priority, position, start_date, due_date,
                estimated_hours, actual_hours, weight, requires_approval, approved_at, blocked_reason, version
         from tasks where project_id = $1 order by position asc, created_at asc`,
        [id]
      ),
      query(
        `select id, title, description, due_date, original_due_date, weight, requires_approval, approved_at, completed_at
         from milestones where project_id = $1 order by due_date asc`,
        [id]
      ),
      query(
        `select pm.user_id, pm.project_role, p.display_name, p.email
         from project_members pm
         join profiles p on p.id = pm.user_id
         where pm.project_id = $1`,
        [id]
      ),
      query(
        `select id, title, description, severity, status, owner_id, created_at
         from project_risks where project_id = $1 order by created_at desc`,
        [id]
      ),
    ]);

    const progress = calculateProjectProgress({
      method: project.progress_method,
      tasks: tasksRes.rows.map((t) => ({
        id: t.id,
        status: t.status,
        weight: Number(t.weight ?? 1),
        requiresApproval: Boolean(t.requires_approval),
        approvedAt: t.approved_at,
      })),
      milestones: milestonesRes.rows.map((m) => ({
        id: m.id,
        weight: Number(m.weight ?? 1),
        requiresApproval: Boolean(m.requires_approval),
        approvedAt: m.approved_at,
        completedAt: m.completed_at,
      })),
      requiresClosureApproval: Boolean(project.requires_closure_approval),
      closureApprovedAt: project.closure_approved_at,
    });

    const schedule = evaluateDeadline({
      dueDate: project.due_date,
      originalDueDate: project.original_due_date,
      completedAt: project.completed_at,
      timezone: session.timezone,
      progressPercent: progress.percent,
    });

    return ok({
      project,
      progress,
      schedule,
      tasks: tasksRes.rows,
      milestones: milestonesRes.rows,
      members: membersRes.rows,
      risks: risksRes.rows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.edit", resolveOrgIdFromRequest(request));
    const parsed = patchSchema.parse(await request.json());

    const existingRes = await query(
      `select * from projects where id = $1 and organization_id = $2`,
      [id, session.organisationId]
    );
    const existing = existingRes.rows[0];
    if (!existing) return fail("Project not found", 404);

    if (existing.archived_at && parsed.archived !== false) {
      return fail("Archived projects are read-only until restored", 409);
    }

    if (parsed.dueDate && existing.due_date && parsed.dueDate !== String(existing.due_date).slice(0, 10)) {
      if (!parsed.deadlineRevisionReason) {
        return fail("A reason is required when revising a project deadline", 400);
      }
      await query(
        `insert into project_deadline_revisions (organisation_id, project_id, previous_date, new_date, reason, changed_by)
         values ($1, $2, $3, $4, $5, $6)`,
        [session.organisationId, id, existing.due_date, parsed.dueDate, parsed.deadlineRevisionReason, session.userId]
      );
    }

    const updatedRes = await query(
      `update projects set
         name = coalesce($3, name),
         description = coalesce($4, description),
         status = coalesce($5, status),
         priority = coalesce($6, priority),
         start_date = coalesce($7, start_date),
         due_date = coalesce($8, due_date),
         progress_method = coalesce($9, progress_method),
         archived_at = case
           when $10::boolean is true then now()
           when $10::boolean is false then null
           else archived_at
         end,
         completed_at = case when $5 = 'completed' and completed_at is null then now() else completed_at end,
         version = version + 1
       where id = $1 and organization_id = $2
       returning *`,
      [
        id,
        session.organisationId,
        parsed.name ?? null,
        parsed.description ?? null,
        parsed.status ?? null,
        parsed.priority ?? null,
        parsed.startDate ?? null,
        parsed.dueDate ?? null,
        parsed.progressMethod ?? null,
        parsed.archived ?? null,
      ]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: parsed.archived === true ? "project.archived" : parsed.archived === false ? "project.restored" : "project.updated",
      entityType: "project",
      entityId: id,
      previousState: { status: existing.status, due_date: existing.due_date },
      newState: { status: updatedRes.rows[0].status, due_date: updatedRes.rows[0].due_date },
      reason: parsed.deadlineRevisionReason ?? null,
    });

    return ok(updatedRes.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.delete", resolveOrgIdFromRequest(request));
    const deleted = await query(
      `delete from projects where id = $1 and organization_id = $2 returning id, name`,
      [id, session.organisationId]
    );
    if (!deleted.rows[0]) return fail("Project not found", 404);
    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "project.deleted",
      entityType: "project",
      entityId: id,
      previousState: deleted.rows[0],
    });
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
