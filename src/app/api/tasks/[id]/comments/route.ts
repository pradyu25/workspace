import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const okTask = await assertResourceInOrg("tasks", id, session.organisationId);
    if (!okTask) return fail("Task not found", 404);

    const res = await query(
      `select tc.id, tc.author_id, tc.body, tc.edited_at, tc.created_at,
              p.display_name as author_name
       from task_comments tc
       join profiles p on p.id = tc.author_id
       where tc.task_id = $1 and tc.organisation_id = $2
       order by tc.created_at asc
       limit 200`,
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
    const session = await requireOrgPermission("messages.send", resolveOrgIdFromRequest(request));
    const okTask = await assertResourceInOrg("tasks", id, session.organisationId);
    if (!okTask) return fail("Task not found", 404);
    const parsed = createCommentSchema.parse(await request.json());

    const res = await query(
      `insert into task_comments (organisation_id, task_id, author_id, body)
       values ($1,$2,$3,$4) returning *`,
      [session.organisationId, id, session.userId, parsed.body]
    );
    return ok({ ...res.rows[0], author_name: session.displayName ?? session.email }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
