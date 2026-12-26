import { fail, handleApiError, ok } from "@/lib/api/response";
import { taskUpdateSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = taskUpdateSchema.parse(await request.json());

    const existingRes = await query(
      `select t.*, p.archived_at as project_archived_at
       from tasks t join projects p on p.id = t.project_id
       where t.id = $1 and p.organization_id = $2`,
      [id, session.organisationId]
    );
    const existing = existingRes.rows[0];
    if (!existing) return fail("Task not found", 404);
    if (existing.project_archived_at) return fail("Archived project tasks are read-only", 409);

    // Optimistic concurrency guard
    if (parsed.version && parsed.version !== existing.version) {
      return fail("Task was modified by another user. Refresh and retry.", 409);
    }

    const updated = await query(
      `update tasks set
         title = coalesce($3, title),
         description = coalesce($4, description),
         status = coalesce($5, status),
         stage_key = coalesce($6, stage_key),
         priority = coalesce($7, priority),
         position = coalesce($8, position),
         due_date = coalesce($9, due_date),
         start_date = coalesce($10, start_date),
         blocked_reason = coalesce($11, blocked_reason),
         completed_at = case
           when $5 = 'done' and completed_at is null then now()
           when $5 is not null and $5 <> 'done' then null
           else completed_at
         end,
         version = version + 1
       where id = $1 and organisation_id = $2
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
        parsed.dueDate ?? null,
        parsed.startDate ?? null,
        parsed.blockedReason ?? null,
      ]
    );

    if (parsed.status && parsed.status !== existing.status) {
      await query(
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

    return ok(updated.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.delete", resolveOrgIdFromRequest(request));
    const res = await query(
      `delete from tasks t using projects p
       where t.project_id = p.id and t.id = $1 and p.organization_id = $2
       returning t.id`,
      [id, session.organisationId]
    );
    if (!res.rows[0]) return fail("Task not found", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
