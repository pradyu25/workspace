import { fail, handleApiError, ok, parsePagination } from "@/lib/api/response";
import { taskSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { evaluateDeadline } from "@/lib/domain/deadlines";
import { recordAuditEvent } from "@/lib/repositories/audit";

export { taskSchema };

function normalizeDueDate(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T23:59:59.000Z`;
  }
  return value;
}

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId");
    const teamId = url.searchParams.get("teamId");
    const scope = url.searchParams.get("scope"); // "project" | "independent" | "all"
    const daily = url.searchParams.get("daily");
    const assigneeId = url.searchParams.get("assigneeId");
    const status = url.searchParams.get("status");
    const { limit, offset } = parsePagination(request, 100, 200);

    const params: unknown[] = [session.organisationId, limit, offset];
    const filters = ["coalesce(t.organisation_id, p.organization_id) = $1"];

    if (projectId) {
      params.push(projectId);
      filters.push(`t.project_id = $${params.length}`);
    }
    if (teamId) {
      params.push(teamId);
      filters.push(`t.team_id = $${params.length}`);
    }
    if (scope === "independent") {
      filters.push("t.project_id is null");
    } else if (scope === "project") {
      filters.push("t.project_id is not null");
    }
    if (daily === "true") {
      filters.push("t.is_daily = true");
    }
    if (assigneeId) {
      const targetUserId = assigneeId === "me" ? session.userId : assigneeId;
      params.push(targetUserId);
      filters.push(
        `exists (select 1 from task_assignments ta where ta.task_id = t.id and ta.user_id = $${params.length})`
      );
    }
    if (status) {
      params.push(status);
      filters.push(`t.status = $${params.length}`);
    }

    const result = await query(
      `select t.id, t.project_id, p.name as project_name,
              t.team_id, tm.name as team_name, t.is_daily,
              t.title, t.description,
              t.status, t.stage_key, t.priority, t.position, t.start_date, t.due_date,
              t.estimated_hours, t.actual_hours, t.weight, t.labels, t.requires_approval,
              t.approved_at, t.completed_at, t.blocked_reason, t.version, t.created_at, t.updated_at,
              coalesce(
                (
                  select json_agg(
                    json_build_object(
                      'user_id', ta.user_id,
                      'display_name', pr.display_name,
                      'email', pr.email
                    )
                    order by pr.display_name asc nulls last
                  )
                  from task_assignments ta
                  join profiles pr on pr.id = ta.user_id
                  where ta.task_id = t.id
                ),
                '[]'::json
              ) as assignees
       from tasks t
       left join projects p on p.id = t.project_id
       left join teams tm on tm.id = t.team_id
       where ${filters.join(" and ")}
       order by t.is_daily desc, t.position asc, t.created_at desc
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

    if (parsed.projectId) {
      const projectRes = await query(
        `select id, archived_at from projects where id = $1 and organization_id = $2`,
        [parsed.projectId, session.organisationId]
      );
      const project = projectRes.rows[0];
      if (!project) return fail("Project not found in active organisation", 404);
      if (project.archived_at) return fail("Cannot add tasks to an archived project", 409);
    }

    if (parsed.teamId) {
      const teamRes = await query(
        `select id from teams where id = $1 and organisation_id = $2`,
        [parsed.teamId, session.organisationId]
      );
      if (!teamRes.rows[0]) return fail("Team not found in active organisation", 404);
    }

    const dueDate = normalizeDueDate(parsed.dueDate);
    const uniqueAssignees = Array.from(new Set(parsed.assigneeIds));

    const created = await withTransaction(async (client) => {
      const result = await client.query(
        `insert into tasks (
          organisation_id, project_id, team_id, is_daily, title, description, status, stage_key, priority,
          owner_id, parent_task_id, start_date, due_date, estimated_hours, weight,
          labels, requires_approval, blocked_reason
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
        returning *`,
        [
          session.organisationId,
          parsed.projectId ?? null,
          parsed.teamId ?? null,
          parsed.isDaily,
          parsed.title,
          parsed.description ?? null,
          parsed.status,
          parsed.stageKey,
          parsed.priority,
          session.userId,
          parsed.parentTaskId ?? null,
          parsed.startDate ?? null,
          dueDate,
          parsed.estimatedHours,
          parsed.weight,
          parsed.labels,
          parsed.requiresApproval,
          parsed.blockedReason ?? null,
        ]
      );
      const task = result.rows[0];

      if (uniqueAssignees.length > 0) {
        const validUsers = await client.query<{ user_id: string }>(
          `select user_id from organisation_members
           where organisation_id = $1 and status = 'active' and user_id = any($2::uuid[])`,
          [session.organisationId, uniqueAssignees]
        );
        for (const row of validUsers.rows) {
          await client.query(
            `insert into task_assignments (task_id, user_id) values ($1, $2) on conflict do nothing`,
            [task.id, row.user_id]
          );
        }
      }

      return task;
    });

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: created.project_id ? "task.created" : "task.independent_created",
      entityType: "task",
      entityId: created.id,
      newState: {
        title: created.title,
        projectId: created.project_id,
        teamId: created.team_id,
        isDaily: created.is_daily,
      },
    });

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
