import { handleApiError, ok } from "@/lib/api/response";
import { departmentSchema } from "@/lib/api/schemas";
import { requireOrgPermission } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("org.read", id);
    const res = await query(
      `select id, name, description, head_user_id, created_at from departments where organisation_id = $1 order by name asc`,
      [session.organisationId]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("org.manage", id);
    const parsed = departmentSchema.parse(await request.json());
    const res = await query(
      `insert into departments (organisation_id, name, description, head_user_id)
       values ($1,$2,$3,$4) returning *`,
      [session.organisationId, parsed.name, parsed.description ?? null, parsed.headUserId ?? null]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
