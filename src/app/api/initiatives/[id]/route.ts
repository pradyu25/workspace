import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const patchSchema = z.object({
  kind: z.enum(["initiative", "key_result"]).default("initiative"),
  status: z.enum(["planned", "on_track", "at_risk", "off_track", "completed"]).optional(),
  progressPercent: z.number().min(0).max(100).optional(),
  currentValue: z.number().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.edit", resolveOrgIdFromRequest(request));
    const parsed = patchSchema.parse(await request.json());

    if (parsed.kind === "key_result") {
      const upd = await query(
        `update key_results set current_value = coalesce($3, current_value), updated_at = now()
         where id = $1 and organisation_id = $2 returning *`,
        [id, session.organisationId, parsed.currentValue ?? null]
      );
      if (!upd.rows[0]) return fail("Key result not found", 404);
      return ok(upd.rows[0]);
    }

    const upd = await query(
      `update initiatives set
         status = coalesce($3, status),
         progress_percent = coalesce($4, progress_percent),
         updated_at = now()
       where id = $1 and organisation_id = $2 returning *`,
      [id, session.organisationId, parsed.status ?? null, parsed.progressPercent ?? null]
    );
    if (!upd.rows[0]) return fail("Initiative not found", 404);
    return ok(upd.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.edit", resolveOrgIdFromRequest(request));
    const kind = new URL(request.url).searchParams.get("kind");
    const table = kind === "key_result" ? "key_results" : "initiatives";
    const del = await query(`delete from ${table} where id = $1 and organisation_id = $2 returning id`, [
      id,
      session.organisationId,
    ]);
    if (!del.rows[0]) return fail("Record not found", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
