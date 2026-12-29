import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

const triageSchema = z.object({
  decision: z.enum(["accepted", "declined", "duplicate", "triage"]),
  decisionNote: z.string().trim().max(500).optional(),
  convertToTask: z.boolean().optional(),
  projectId: z.string().uuid().nullable().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.create", resolveOrgIdFromRequest(request));
    const parsed = triageSchema.parse(await request.json());

    const result = await withTransaction(async (client) => {
      const itemRes = await client.query(
        `select * from intake_items where id = $1 and organisation_id = $2 for update`,
        [id, session.organisationId]
      );
      const item = itemRes.rows[0];
      if (!item) return { error: "Intake item not found", status: 404 as const };

      let convertedTaskId: string | null = item.converted_task_id ?? null;
      if (parsed.decision === "accepted" && parsed.convertToTask && !convertedTaskId) {
        const targetProjectId = parsed.projectId ?? item.project_id ?? null;
        if (targetProjectId) {
          const pCheck = await client.query(
            `select id from projects where id = $1 and organization_id = $2`,
            [targetProjectId, session.organisationId]
          );
          if (!pCheck.rows[0]) {
            return { error: "Target project not found in organisation", status: 404 as const };
          }
        }
        const taskRes = await client.query(
          `insert into tasks (organisation_id, project_id, title, description, priority, status, stage_key, created_by)
           values ($1,$2,$3,$4,$5,'todo','todo',$6) returning id`,
          [
            session.organisationId,
            targetProjectId,
            item.title,
            item.description ?? null,
            item.priority,
            session.userId,
          ]
        );
        convertedTaskId = taskRes.rows[0].id;
      }

      const upd = await client.query(
        `update intake_items set
           status = $3,
           decision_note = coalesce($4, decision_note),
           converted_task_id = $5,
           triaged_by = $6,
           triaged_at = now(),
           updated_at = now()
         where id = $1 and organisation_id = $2 returning *`,
        [
          id,
          session.organisationId,
          parsed.decision,
          parsed.decisionNote ?? null,
          convertedTaskId,
          session.userId,
        ]
      );

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: `intake.${parsed.decision}`,
          entityType: "intake_item",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          newState: { convertedTaskId },
        },
        client
      );

      return { item: upd.rows[0], convertedTaskId };
    });

    if ("error" in result) return fail(result.error ?? "Triage failed", result.status);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.delete", resolveOrgIdFromRequest(request));
    const del = await query(`delete from intake_items where id = $1 and organisation_id = $2 returning id`, [
      id,
      session.organisationId,
    ]);
    if (!del.rows[0]) return fail("Intake item not found", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
