import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { sanitizeFileName } from "@/lib/domain/security";
import { recordAuditEvent } from "@/lib/repositories/audit";

const patchFileSchema = z.object({
  name: z.string().trim().min(1).max(180).optional(),
  folderId: z.string().uuid().nullable().optional(),
  visibility: z.enum(["organisation", "project", "private"]).optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.upload", resolveOrgIdFromRequest(request));
    const parsed = patchFileSchema.parse(await request.json());

    if (parsed.folderId) {
      const okFolder = await assertResourceInOrg("folders", parsed.folderId, session.organisationId);
      if (!okFolder) return fail("Target folder not found", 404);
    }

    const res = await query(
      `update files set
         name = coalesce($3, name),
         folder_id = case when $4::boolean then $5 else folder_id end,
         visibility = coalesce($6, visibility),
         updated_at = now()
       where id = $1 and organisation_id = $2 and deleted_at is null
       returning id, name, folder_id, visibility, updated_at`,
      [
        id,
        session.organisationId,
        parsed.name ? sanitizeFileName(parsed.name) : null,
        parsed.folderId !== undefined,
        parsed.folderId ?? null,
        parsed.visibility ?? null,
      ]
    );
    if (!res.rows[0]) return fail("File not found", 404);
    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.delete", resolveOrgIdFromRequest(request));

    const result = await withTransaction(async (client) => {
      const res = await client.query<{ id: string; name: string; size_bytes: string }>(
        `update files set deleted_at = now(), updated_at = now()
         where id = $1 and organisation_id = $2 and deleted_at is null
         returning id, name, size_bytes`,
        [id, session.organisationId]
      );
      const file = res.rows[0];
      if (!file) return null;
      await client.query(
        `update organisations set storage_used_bytes = greatest(0, storage_used_bytes - $2) where id = $1`,
        [session.organisationId, Number(file.size_bytes ?? 0)]
      );
      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "file.deleted",
          entityType: "file",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          previousState: { name: file.name },
        },
        client
      );
      return file;
    });

    if (!result) return fail("File not found", 404);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
