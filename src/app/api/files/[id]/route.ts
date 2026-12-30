import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { sanitizeFileName } from "@/lib/domain/security";
import { recordAuditEvent } from "@/lib/repositories/audit";

const patchFileSchema = z.object({
  name: z.string().trim().min(1).max(180).optional(),
  folderId: z.string().uuid().nullable().optional(),
  visibility: z.enum(["organisation", "team", "department", "private"]).optional(),
  isStarred: z.boolean().optional(),
  locked: z.boolean().optional(),
  restore: z.boolean().optional(),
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

    const result = await withTransaction(async (client) => {
      const curRes = await client.query<{
        id: string;
        size_bytes: string;
        locked_by: string | null;
        deleted_at: string | null;
      }>(
        `select id, size_bytes, locked_by, deleted_at from files
         where id = $1 and organisation_id = $2 for update`,
        [id, session.organisationId]
      );
      const cur = curRes.rows[0];
      if (!cur) return { error: "File not found", status: 404 as const };

      const isPrivileged = session.role === "owner" || session.role === "super_admin";
      if (parsed.locked === false && cur.locked_by && cur.locked_by !== session.userId && !isPrivileged) {
        return { error: "Only the lock holder or an admin can unlock this file", status: 403 as const };
      }

      if (cur.locked_by && cur.locked_by !== session.userId && !isPrivileged && (parsed.name || parsed.folderId !== undefined)) {
        return { error: "This file is locked by another teammate", status: 423 as const };
      }

      const upd = await client.query(
        `update files set
           name = coalesce($3, name),
           folder_id = case
             when $4::boolean then original_folder_id
             when $5::boolean then $6
             else folder_id
           end,
           visibility = coalesce($7, visibility),
           is_starred = coalesce($8, is_starred),
           locked_by = case
             when $9::boolean and $10::boolean then $11
             when $9::boolean and not $10::boolean then null
             else locked_by
           end,
           locked_at = case
             when $9::boolean and $10::boolean then now()
             when $9::boolean and not $10::boolean then null
             else locked_at
           end,
           deleted_at = case when $4::boolean then null else deleted_at end,
           original_folder_id = case when $4::boolean then null else original_folder_id end,
           updated_at = now()
         where id = $1 and organisation_id = $2
         returning id, name, folder_id, visibility, is_starred, locked_by, locked_at, deleted_at, updated_at`,
        [
          id,
          session.organisationId,
          parsed.name ? sanitizeFileName(parsed.name) : null,
          Boolean(parsed.restore),
          parsed.folderId !== undefined,
          parsed.folderId ?? null,
          parsed.visibility ?? null,
          parsed.isStarred ?? null,
          parsed.locked !== undefined,
          Boolean(parsed.locked),
          session.userId,
        ]
      );

      if (parsed.restore && cur.deleted_at) {
        await client.query(
          `update organisations set storage_used_bytes = storage_used_bytes + $2 where id = $1`,
          [session.organisationId, Number(cur.size_bytes ?? 0)]
        );
      }

      return { file: upd.rows[0] };
    });

    if ("error" in result) return fail(result.error ?? "Update failed", result.status);
    return ok(result.file);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.delete", resolveOrgIdFromRequest(request));
    const permanent = new URL(request.url).searchParams.get("permanent") === "true";

    const result = await withTransaction(async (client) => {
      if (permanent) {
        const res = await client.query<{ id: string; name: string; size_bytes: string; deleted_at: string | null }>(
          `delete from files where id = $1 and organisation_id = $2
           returning id, name, size_bytes, deleted_at`,
          [id, session.organisationId]
        );
        const file = res.rows[0];
        if (!file) return null;
        if (!file.deleted_at) {
          await client.query(
            `update organisations set storage_used_bytes = greatest(0, storage_used_bytes - $2) where id = $1`,
            [session.organisationId, Number(file.size_bytes ?? 0)]
          );
        }
        await recordAuditEvent(
          {
            organisationId: session.organisationId,
            actorId: session.userId,
            action: "file.permanently_deleted",
            entityType: "file",
            entityId: id,
            correlationId: request.headers.get("x-request-id"),
            previousState: { name: file.name },
          },
          client
        );
        return file;
      }

      const res = await client.query<{ id: string; name: string; size_bytes: string }>(
        `update files set
           original_folder_id = folder_id,
           deleted_at = now(),
           updated_at = now()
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
    return ok({ deleted: true, permanent, id });
  } catch (error) {
    return handleApiError(error);
  }
}
