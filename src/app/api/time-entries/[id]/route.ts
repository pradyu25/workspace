import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const patchTimeSchema = z.object({
  stop: z.boolean().optional(),
  durationMinutes: z.number().int().min(0).max(1440).optional(),
  note: z.string().trim().max(500).nullable().optional(),
  isBillable: z.boolean().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const parsed = patchTimeSchema.parse(await request.json());

    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const existingRes = await query(
      `select * from time_entries where id = $1 and organisation_id = $2`,
      [id, session.organisationId]
    );
    const existing = existingRes.rows[0];
    if (!existing) return fail("Time entry not found", 404);
    if (existing.user_id !== session.userId && !isPrivileged) {
      return fail("You can only edit your own time entries", 403);
    }

    if (parsed.stop) {
      const stopped = await query(
        `update time_entries
         set ended_at = coalesce(ended_at, now()),
             duration_minutes = case
               when ended_at is null then greatest(1, round(extract(epoch from (now() - started_at)) / 60)::int)
               else duration_minutes
             end,
             updated_at = now()
         where id = $1 and organisation_id = $2
         returning *`,
        [id, session.organisationId]
      );
      return ok(stopped.rows[0]);
    }

    const updated = await query(
      `update time_entries set
         duration_minutes = coalesce($3, duration_minutes),
         note = case when $4::boolean then $5 else note end,
         is_billable = coalesce($6, is_billable),
         updated_at = now()
       where id = $1 and organisation_id = $2
       returning *`,
      [
        id,
        session.organisationId,
        parsed.durationMinutes ?? null,
        parsed.note !== undefined,
        parsed.note ?? null,
        parsed.isBillable ?? null,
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
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const del = await query(
      `delete from time_entries
       where id = $1 and organisation_id = $2 and (user_id = $3 or $4::boolean)
       returning id`,
      [id, session.organisationId, session.userId, isPrivileged]
    );
    if (!del.rows[0]) return fail("Time entry not found or access denied", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
