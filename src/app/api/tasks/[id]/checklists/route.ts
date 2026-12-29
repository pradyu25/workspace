import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createChecklistSchema = z.object({
  title: z.string().trim().min(1).max(240),
});

const patchChecklistSchema = z.object({
  itemId: z.string().uuid(),
  isCompleted: z.boolean().optional(),
  title: z.string().trim().min(1).max(240).optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const okTask = await assertResourceInOrg("tasks", id, session.organisationId);
    if (!okTask) return fail("Task not found", 404);

    const res = await query(
      `select id, title, is_completed, position, completed_at, created_at
       from task_checklists
       where task_id = $1 and organisation_id = $2
       order by position asc, created_at asc`,
      [id, session.organisationId]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const okTask = await assertResourceInOrg("tasks", id, session.organisationId);
    if (!okTask) return fail("Task not found", 404);
    const parsed = createChecklistSchema.parse(await request.json());

    const res = await query(
      `insert into task_checklists (organisation_id, task_id, title, position)
       values ($1,$2,$3,(select coalesce(max(position), -1) + 1 from task_checklists where task_id = $2))
       returning *`,
      [session.organisationId, id, parsed.title]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = patchChecklistSchema.parse(await request.json());

    const res = await query(
      `update task_checklists set
         is_completed = coalesce($4, is_completed),
         title = coalesce($5, title),
         completed_by = case when $4 is true then $6 when $4 is false then null else completed_by end,
         completed_at = case when $4 is true then now() when $4 is false then null else completed_at end
       where id = $1 and task_id = $2 and organisation_id = $3
       returning *`,
      [parsed.itemId, id, session.organisationId, parsed.isCompleted ?? null, parsed.title ?? null, session.userId]
    );
    if (!res.rows[0]) return fail("Checklist item not found", 404);
    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const itemId = new URL(request.url).searchParams.get("itemId");
    if (!itemId) return fail("itemId is required", 400);
    const del = await query(
      `delete from task_checklists where id = $1 and task_id = $2 and organisation_id = $3 returning id`,
      [itemId, id, session.organisationId]
    );
    if (!del.rows[0]) return fail("Checklist item not found", 404);
    return ok({ deleted: true, id: itemId });
  } catch (error) {
    return handleApiError(error);
  }
}
