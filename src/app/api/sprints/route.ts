import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

const createSprintSchema = z.object({
  name: z.string().trim().min(2).max(120),
  goal: z.string().trim().max(1000).optional(),
  projectId: z.string().uuid().nullable().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  capacityPoints: z.number().int().min(0).max(2000).default(0),
});

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const projectId = new URL(request.url).searchParams.get("projectId");
    const params: unknown[] = [session.organisationId];
    let projectFilter = "";
    if (projectId) {
      params.push(projectId);
      projectFilter = `and s.project_id = $${params.length}`;
    }

    const res = await query(
      `select s.*,
              p.name as project_name,
              count(st.task_id)::int as task_count,
              coalesce(sum(st.story_points), 0)::int as committed_points,
              coalesce(sum(st.story_points) filter (where t.status = 'done'), 0)::int as completed_points,
              count(st.task_id) filter (where t.status = 'done')::int as completed_task_count
       from sprints s
       left join projects p on p.id = s.project_id
       left join sprint_tasks st on st.sprint_id = s.id
       left join tasks t on t.id = st.task_id
       where s.organisation_id = $1 ${projectFilter}
       group by s.id, p.name
       order by
         case s.status when 'active' then 0 when 'planned' then 1 when 'completed' then 2 else 3 end,
         s.start_date desc`,
      params
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("tasks.create", resolveOrgIdFromRequest(request));
    const parsed = createSprintSchema.parse(await request.json());

    if (parsed.endDate < parsed.startDate) {
      return fail("Sprint end date must be on or after start date", 400);
    }

    if (parsed.projectId) {
      const okProject = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!okProject) return fail("Project not found or access denied", 404);
    }

    const res = await query(
      `insert into sprints (
        organisation_id, project_id, name, goal, start_date, end_date, capacity_points, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8)
      returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.name,
        parsed.goal ?? null,
        parsed.startDate,
        parsed.endDate,
        parsed.capacityPoints,
        session.userId,
      ]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "sprint.created",
      entityType: "sprint",
      entityId: res.rows[0].id,
      correlationId: request.headers.get("x-request-id"),
      newState: { name: parsed.name, startDate: parsed.startDate, endDate: parsed.endDate },
    });

    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
