import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

const completeSchema = z.object({
  rolloverToSprintId: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = completeSchema.parse(await request.json().catch(() => ({})));

    const result = await withTransaction(async (client) => {
      const sprintRes = await client.query(
        `select * from sprints where id = $1 and organisation_id = $2 for update`,
        [id, session.organisationId]
      );
      const sprint = sprintRes.rows[0];
      if (!sprint) return { error: "Sprint not found", status: 404 as const };
      if (sprint.status === "completed") return { error: "Sprint is already completed", status: 409 as const };

      if (parsed.rolloverToSprintId) {
        const targetRes = await client.query(
          `select id from sprints where id = $1 and organisation_id = $2 and status <> 'completed'`,
          [parsed.rolloverToSprintId, session.organisationId]
        );
        if (!targetRes.rows[0]) {
          return { error: "Rollover sprint not found or already completed", status: 404 as const };
        }
      }

      const velocityRes = await client.query<{ completed_points: string }>(
        `select coalesce(sum(st.story_points), 0)::text as completed_points
         from sprint_tasks st
         join tasks t on t.id = st.task_id
         where st.sprint_id = $1 and st.organisation_id = $2 and t.status = 'done'`,
        [id, session.organisationId]
      );
      const velocityPoints = Number(velocityRes.rows[0]?.completed_points ?? 0);

      let rolledOverCount = 0;
      if (parsed.rolloverToSprintId) {
        const moved = await client.query(
          `insert into sprint_tasks (organisation_id, sprint_id, task_id, story_points)
           select st.organisation_id, $3, st.task_id, st.story_points
           from sprint_tasks st
           join tasks t on t.id = st.task_id
           where st.sprint_id = $1 and st.organisation_id = $2 and t.status <> 'done' and t.status <> 'cancelled'
           on conflict (sprint_id, task_id) do nothing`,
          [id, session.organisationId, parsed.rolloverToSprintId]
        );
        rolledOverCount = moved.rowCount ?? 0;
      }

      const updated = await client.query(
        `update sprints set status = 'completed', velocity_points = $3, completed_at = now(), updated_at = now()
         where id = $1 and organisation_id = $2 returning *`,
        [id, session.organisationId, velocityPoints]
      );

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "sprint.completed",
          entityType: "sprint",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          newState: { velocityPoints, rolledOverCount, rolloverToSprintId: parsed.rolloverToSprintId ?? null },
        },
        client
      );

      return { sprint: updated.rows[0], velocityPoints, rolledOverCount };
    });

    if ("error" in result) return fail(result.error ?? "Failed to complete sprint", result.status);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
