import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

const patchSettingsSchema = z.object({
  name: z.string().trim().min(2, "Organisation name must be at least 2 characters").max(120).optional(),
  storageQuotaBytes: z.number().int().min(10 * 1024 * 1024).max(10 * 1024 * 1024 * 1024 * 1024).optional(),
  retentionDays: z.number().int().min(30).max(3650).optional(),
  memberQuota: z.number().int().min(1).max(100000).optional(),
  externalSharingEnabled: z.boolean().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("admin.access", id);
    const res = await query(
      `select id, name, slug, storage_quota_bytes, storage_used_bytes, member_quota,
              external_sharing_enabled, coalesce(retention_days, 365) as retention_days
       from organisations where id = $1`,
      [session.organisationId]
    );
    if (!res.rows[0]) return fail("Organisation not found", 404);
    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("org.manage", id);
    const parsed = patchSettingsSchema.parse(await request.json());

    const res = await query(
      `update organisations set
         name = coalesce($2, name),
         storage_quota_bytes = coalesce($3, storage_quota_bytes),
         retention_days = coalesce($4, retention_days),
         member_quota = coalesce($5, member_quota),
         external_sharing_enabled = coalesce($6, external_sharing_enabled),
         updated_at = now()
       where id = $1
       returning id, name, storage_quota_bytes, storage_used_bytes, member_quota,
                 external_sharing_enabled, retention_days`,
      [
        session.organisationId,
        parsed.name ?? null,
        parsed.storageQuotaBytes ?? null,
        parsed.retentionDays ?? null,
        parsed.memberQuota ?? null,
        parsed.externalSharingEnabled ?? null,
      ]
    );
    if (!res.rows[0]) return fail("Organisation not found", 404);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "organisation.settings_updated",
      entityType: "organisation",
      entityId: session.organisationId,
      correlationId: request.headers.get("x-request-id"),
      newState: parsed,
    });

    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}
