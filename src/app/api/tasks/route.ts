import { fail, handleApiError, ok, parsePagination } from "@/lib/api/response";
import { taskSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { evaluateDeadline } from "@/lib/domain/deadlines";

export { taskSchema };

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId");
    const status = url.searchParams.get("status");
    const { limit, offset } = parsePagination(request, 100, 200);

    const params: unknown[] = [session.organisationId, limit, offset];
    const filters = ["p.organization_id = $1"];
    if (projectId) {
      params.push(projectId);
      filters.push(`t.project_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      filters.push(`t.status = $${params.length}`);
    }

    const result = await query(
      `select t.id, t.project_id, p.name as project_name, t.title, t.description,
              t.status, t.stage_key, t.priority, t.position, t.start_date, t.due_date,
              t.estimated_hours, t.actual_hours, t.weight, t.labels, t.requires_approval,
              t.approved_at, t.completed_at, t.blocked_reason, t.version, t.created_at, t.updated_at
       from tasks t
       join projects p on p.id = t.project_id
       where ${filters.join(" and ")}
       order by t.position asc, t.created_at desc
       limit $2 offset $3`,
      params
    );

    const rows = result.rows.map((row) => ({
      ...row,
      schedule: evaluateDeadline({
        dueDate: row.due_date,
        completedAt: row.completed_at,
        isBlocked: Boolean(row.blocked_reason),
        timezone: session.timezone,
      }),
    }));

    return ok(rows, 200, { pagination: { limit, offset } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const parsed = taskSchema.parse(await request.json());
    const session = await requireOrgPermission("tasks.create", resolveOrgIdFromRequest(request));

    const projectRes = await query(
      `select id, archived_at from projects where id = $1 and organization_id = $2`,
      [parsed.projectId, session.organisationId]
    );
    const project = projectRes.rows[0];
    if (!project) return fail("Project not found in active organisation", 404);
    if (project.archived_at) return fail("Cannot add tasks to an archived project", 409);

    const result = await query(
      `insert into tasks (
        organisation_id, project_id, title, description, status, stage_key, priority,
        owner_id, parent_task_id, start_date, due_date, estimated_hours, weight,
        labels, requires_approval, blocked_reason
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      returning *`,
      [
        session.organisationId,
        parsed.projectId,
        parsed.title,
        parsed.description ?? null,
        parsed.status,
        parsed.stageKey,
        parsed.priority,
        session.userId,
        parsed.parentTaskId ?? null,
        parsed.startDate ?? null,
        parsed.dueDate ?? null,
        parsed.estimatedHours,
        parsed.weight,
        parsed.labels,
        parsed.requiresApproval,
        parsed.blockedReason ?? null,
      ]
    );

    return ok(result.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
