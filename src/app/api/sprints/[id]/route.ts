import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const patchSprintSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  goal: z.string().trim().max(1000).nullable().optional(),
  status: z.enum(["planned", "active", "completed", "cancelled"]).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  capacityPoints: z.number().int().min(0).max(2000).optional(),
  addTaskId: z.string().uuid().optional(),
  storyPoints: z.number().int().min(0).max(100).default(1).optional(),
  removeTaskId: z.string().uuid().optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const [sprintRes, tasksRes] = await Promise.all([
      query(`select * from sprints where id = $1 and organisation_id = $2`, [id, session.organisationId]),
      query(
        `select t.id, t.title, t.status, t.stage_key, t.priority, t.position, t.due_date, t.version,
                t.project_id, st.story_points, st.added_at
         from sprint_tasks st
         join tasks t on t.id = st.task_id
         where st.sprint_id = $1 and st.organisation_id = $2
         order by t.position asc, st.added_at asc`,
        [id, session.organisationId]
      ),
    ]);
    if (!sprintRes.rows[0]) return fail("Sprint not found", 404);
    return ok({ sprint: sprintRes.rows[0], tasks: tasksRes.rows });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = patchSprintSchema.parse(await request.json());

    const existingRes = await query(`select * from sprints where id = $1 and organisation_id = $2`, [
      id,
      session.organisationId,
    ]);
    if (!existingRes.rows[0]) return fail("Sprint not found", 404);

    if (parsed.addTaskId) {
      const okTask = await assertResourceInOrg("tasks", parsed.addTaskId, session.organisationId);
      if (!okTask) return fail("Task not found in active organisation", 404);
      await query(
        `insert into sprint_tasks (organisation_id, sprint_id, task_id, story_points)
         values ($1,$2,$3,$4)
         on conflict (sprint_id, task_id) do update set story_points = excluded.story_points`,
        [session.organisationId, id, parsed.addTaskId, parsed.storyPoints ?? 1]
      );
      return ok({ added: true, taskId: parsed.addTaskId });
    }

    if (parsed.removeTaskId) {
      await query(
        `delete from sprint_tasks where sprint_id = $1 and task_id = $2 and organisation_id = $3`,
        [id, parsed.removeTaskId, session.organisationId]
      );
      return ok({ removed: true, taskId: parsed.removeTaskId });
    }

    const updated = await query(
      `update sprints set
         name = coalesce($3, name),
         goal = case when $4::boolean then $5 else goal end,
         status = coalesce($6, status),
         start_date = coalesce($7, start_date),
         end_date = coalesce($8, end_date),
         capacity_points = coalesce($9, capacity_points),
         updated_at = now()
       where id = $1 and organisation_id = $2
       returning *`,
      [
        id,
        session.organisationId,
        parsed.name ?? null,
        parsed.goal !== undefined,
        parsed.goal ?? null,
        parsed.status ?? null,
        parsed.startDate ?? null,
        parsed.endDate ?? null,
        parsed.capacityPoints ?? null,
      ]
    );
    return ok(updated.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.edit", resolveOrgIdFromRequest(request));
    const del = await query(`delete from sprints where id = $1 and organisation_id = $2 returning id`, [
      id,
      session.organisationId,
    ]);
    if (!del.rows[0]) return fail("Sprint not found", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
