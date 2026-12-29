import { fail, handleApiError, ok } from "@/lib/api/response";
import { taskUpdateSchema } from "@/lib/api/schemas";
import { hasPermission } from "@/lib/auth/permissions";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

function normalizeDueDate(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T23:59:59.000Z`;
  }
  return value;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = taskUpdateSchema.parse(await request.json());

    if (
      parsed.assigneeIds !== undefined &&
      !hasPermission(
        {
          userId: session.userId,
          organisationId: session.organisationId,
          memberStatus: session.memberStatus,
          role: session.role,
          customPermissions: session.customPermissions,
        },
        "tasks.assign"
      )
    ) {
      return fail("Missing required permission: tasks.assign", 403);
    }

    if (parsed.projectId) {
      const okProject = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!okProject) return fail("Project not found in active organisation", 404);
      const projectRes = await query(
        `select id, archived_at from projects where id = $1 and organization_id = $2`,
        [parsed.projectId, session.organisationId]
      );
      if (projectRes.rows[0]?.archived_at) return fail("Cannot assign task to an archived project", 409);
    }

    if (parsed.teamId) {
      const teamRes = await query(
        `select id from teams where id = $1 and organisation_id = $2`,
        [parsed.teamId, session.organisationId]
      );
      if (!teamRes.rows[0]) return fail("Team not found in active organisation", 404);
    }

    const dueDate = normalizeDueDate(parsed.dueDate);

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `select t.*, p.archived_at as project_archived_at
         from tasks t
         left join projects p on p.id = t.project_id
         where t.id = $1 and coalesce(t.organisation_id, p.organization_id) = $2
         for update of t`,
        [id, session.organisationId]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Task not found", status: 404 as const };
      if (existing.project_archived_at) {
        return { error: "Archived project tasks are read-only", status: 409 as const };
      }

      if (
        parsed.status === "done" &&
        existing.requires_approval &&
        !existing.approved_at
      ) {
        return {
          error: "Approval is required before completing this task",
          status: 409 as const,
        };
      }

      if (parsed.version !== undefined && parsed.version !== existing.version) {
        return {
          error: "Task was modified by another user. Refresh and retry.",
          status: 409 as const,
        };
      }

      const updated = await client.query(
        `update tasks set
           title = coalesce($3, title),
           description = coalesce($4, description),
           status = coalesce($5, status),
           stage_key = coalesce($6, stage_key),
           priority = coalesce($7, priority),
           position = coalesce($8, position),
           due_date = case when $9::boolean then $10 else due_date end,
           start_date = case when $11::boolean then $12 else start_date end,
           blocked_reason = case when $13::boolean then $14 else blocked_reason end,
           project_id = case when $15::boolean then $16 else project_id end,
           team_id = case when $17::boolean then $18 else team_id end,
           is_daily = coalesce($19, is_daily),
           completed_at = case
             when $5 = 'done' and completed_at is null then now()
             when $5 is not null and $5 <> 'done' then null
             else completed_at
           end,
           version = version + 1
         where id = $1
           and coalesce(organisation_id, (select organization_id from projects where id = tasks.project_id)) = $2
           and ($20::int is null or version = $20)
         returning *`,
        [
          id,
          session.organisationId,
          parsed.title ?? null,
          parsed.description ?? null,
          parsed.status ?? null,
          parsed.stageKey ?? null,
          parsed.priority ?? null,
          parsed.position ?? null,
          dueDate !== undefined,
          dueDate ?? null,
          parsed.startDate !== undefined,
          parsed.startDate ?? null,
          parsed.blockedReason !== undefined,
          parsed.blockedReason ?? null,
          parsed.projectId !== undefined,
          parsed.projectId ?? null,
          parsed.teamId !== undefined,
          parsed.teamId ?? null,
          parsed.isDaily ?? null,
          parsed.version ?? null,
        ]
      );

      if (!updated.rows[0]) {
        return {
          error: "Task was modified by another user. Refresh and retry.",
          status: 409 as const,
        };
      }

      if (parsed.assigneeIds !== undefined) {
        await client.query(`delete from task_assignments where task_id = $1`, [id]);
        const uniqueAssignees = Array.from(new Set(parsed.assigneeIds));
        if (uniqueAssignees.length > 0) {
          await client.query(
            `insert into task_assignments (task_id, user_id)
             select $1, om.user_id from organisation_members om
             where om.organisation_id = $2 and om.status = 'active' and om.user_id = any($3::uuid[])
             on conflict do nothing`,
            [id, session.organisationId, uniqueAssignees]
          );
        }
      }

      if (parsed.status && parsed.status !== existing.status) {
        await client.query(
          `insert into task_status_history (organisation_id, task_id, previous_status, new_status, previous_stage, new_stage, changed_by)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [
            session.organisationId,
            id,
            existing.status,
            parsed.status,
            existing.stage_key,
            parsed.stageKey ?? existing.stage_key,
            session.userId,
          ]
        );
      }

      return { task: updated.rows[0] };
    });

    if ("error" in result) return fail(result.error ?? "Task update failed", result.status);
    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "task.updated",
      entityType: "task",
      entityId: id,
      correlationId: request.headers.get("x-request-id"),
      newState: { status: result.task.status, stageKey: result.task.stage_key },
    });
    return ok(result.task);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.delete", resolveOrgIdFromRequest(request));
    const res = await query(
      `delete from tasks t
       where t.id = $1
         and (
           t.organisation_id = $2
           or exists (
             select 1 from projects p where p.id = t.project_id and p.organization_id = $2
           )
         )
       returning t.id, t.title`,
      [id, session.organisationId]
    );
    if (!res.rows[0]) return fail("Task not found", 404);
    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "task.deleted",
      entityType: "task",
      entityId: id,
      correlationId: request.headers.get("x-request-id"),
      previousState: { title: res.rows[0].title },
    });
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
