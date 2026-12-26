import { fail, handleApiError, ok } from "@/lib/api/response";
import { dependencySchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { wouldCreateCycle } from "@/lib/domain/dependencies";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = dependencySchema.parse({ ...(await request.json()), successorTaskId: id });

    const taskRes = await query(
      `select t.project_id from tasks t join projects p on p.id = t.project_id
       where t.id = $1 and p.organization_id = $2`,
      [parsed.successorTaskId, session.organisationId]
    );
    const project = taskRes.rows[0];
    if (!project) return fail("Task not found", 404);

    const existingEdgesRes = await query(
      `select predecessor_task_id, successor_task_id, lag_days
       from task_dependencies where project_id = $1`,
      [project.project_id]
    );

    const createsCycle = wouldCreateCycle(
      existingEdgesRes.rows.map((e) => ({
        predecessorTaskId: e.predecessor_task_id,
        successorTaskId: e.successor_task_id,
        lagDays: e.lag_days,
      })),
      {
        predecessorTaskId: parsed.predecessorTaskId,
        successorTaskId: parsed.successorTaskId,
        lagDays: parsed.lagDays,
      }
    );

    if (createsCycle) {
      return fail("Circular dependency detected between tasks", 400);
    }

    const inserted = await query(
      `insert into task_dependencies (organisation_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days)
       values ($1,$2,$3,$4,$5,$6) returning *`,
      [
        session.organisationId,
        project.project_id,
        parsed.predecessorTaskId,
        parsed.successorTaskId,
        parsed.dependencyType,
        parsed.lagDays,
      ]
    );
    return ok(inserted.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
