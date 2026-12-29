import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const patchRuleSchema = z.object({
  isEnabled: z.boolean().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  maxRunsPerHour: z.number().int().min(1).max(600).optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("automations.manage", resolveOrgIdFromRequest(request));
    const parsed = patchRuleSchema.parse(await request.json());

    const res = await query(
      `update automation_rules set
         is_enabled = coalesce($3, is_enabled),
         name = coalesce($4, name),
         max_runs_per_hour = coalesce($5, max_runs_per_hour),
         updated_at = now()
       where id = $1 and organisation_id = $2
       returning *`,
      [id, session.organisationId, parsed.isEnabled ?? null, parsed.name ?? null, parsed.maxRunsPerHour ?? null]
    );
    if (!res.rows[0]) return fail("Automation rule not found", 404);
    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("automations.manage", resolveOrgIdFromRequest(request));
    const res = await query(
      `delete from automation_rules where id = $1 and organisation_id = $2 returning id`,
      [id, session.organisationId]
    );
    if (!res.rows[0]) return fail("Automation rule not found", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
