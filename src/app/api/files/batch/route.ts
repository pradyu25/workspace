import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

const batchSchema = z.object({
  action: z.enum(["move", "copy", "delete", "restore", "permanent_delete", "star", "unstar"]),
  fileIds: z.array(z.string().uuid()).max(100).default([]),
  folderIds: z.array(z.string().uuid()).max(100).default([]),
  targetFolderId: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const parsed = batchSchema.parse(await request.json());
    if (parsed.fileIds.length === 0 && parsed.folderIds.length === 0) {
      return fail("Select at least one file or folder", 400);
    }

    const needDelete = parsed.action === "delete" || parsed.action === "permanent_delete";
    const session = await requireOrgPermission(
      needDelete ? "files.delete" : "files.upload",
      resolveOrgIdFromRequest(request)
    );

    if ((parsed.action === "move" || parsed.action === "copy") && parsed.targetFolderId) {
      const okFolder = await assertResourceInOrg("folders", parsed.targetFolderId, session.organisationId);
      if (!okFolder) return fail("Target folder not found", 404);
    }

    const result = await withTransaction(async (client) => {
      let affected = 0;

      if (parsed.action === "move") {
        if (parsed.fileIds.length > 0) {
          const r = await client.query(
            `update files set folder_id = $3, updated_at = now()
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is null`,
            [session.organisationId, parsed.fileIds, parsed.targetFolderId ?? null]
          );
          affected += r.rowCount ?? 0;
        }
        if (parsed.folderIds.length > 0) {
          const r = await client.query(
            `update folders set parent_folder_id = $3, updated_at = now()
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is null
               and ($3::uuid is null or id <> $3::uuid)`,
            [session.organisationId, parsed.folderIds, parsed.targetFolderId ?? null]
          );
          affected += r.rowCount ?? 0;
        }
      } else if (parsed.action === "copy") {
        if (parsed.fileIds.length > 0) {
          const r = await client.query(
            `insert into files (
               organisation_id, project_id, folder_id, name, storage_path,
               mime_type, size_bytes, checksum_sha256, current_version, scan_status, visibility, uploaded_by
             )
             select organisation_id, project_id, $3, 'Copy of ' || name, storage_path,
                    mime_type, size_bytes, checksum_sha256, 1, scan_status, visibility, $4
             from files
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is null
             returning size_bytes`,
            [session.organisationId, parsed.fileIds, parsed.targetFolderId ?? null, session.userId]
          );
          affected += r.rowCount ?? 0;
          const addedBytes = r.rows.reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0);
          if (addedBytes > 0) {
            await client.query(
              `update organisations set storage_used_bytes = storage_used_bytes + $2 where id = $1`,
              [session.organisationId, addedBytes]
            );
          }
        }
      } else if (parsed.action === "delete") {
        if (parsed.fileIds.length > 0) {
          const r = await client.query(
            `update files set original_folder_id = folder_id, deleted_at = now(), updated_at = now()
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is null
             returning size_bytes`,
            [session.organisationId, parsed.fileIds]
          );
          affected += r.rowCount ?? 0;
          const refunded = r.rows.reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0);
          if (refunded > 0) {
            await client.query(
              `update organisations set storage_used_bytes = greatest(0, storage_used_bytes - $2) where id = $1`,
              [session.organisationId, refunded]
            );
          }
        }
        if (parsed.folderIds.length > 0) {
          const r = await client.query(
            `update folders set original_parent_folder_id = parent_folder_id, deleted_at = now(), updated_at = now()
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is null`,
            [session.organisationId, parsed.folderIds]
          );
          affected += r.rowCount ?? 0;
        }
      } else if (parsed.action === "restore") {
        if (parsed.fileIds.length > 0) {
          const r = await client.query(
            `update files set folder_id = original_folder_id, original_folder_id = null, deleted_at = null, updated_at = now()
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is not null
             returning size_bytes`,
            [session.organisationId, parsed.fileIds]
          );
          affected += r.rowCount ?? 0;
          const added = r.rows.reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0);
          if (added > 0) {
            await client.query(
              `update organisations set storage_used_bytes = storage_used_bytes + $2 where id = $1`,
              [session.organisationId, added]
            );
          }
        }
        if (parsed.folderIds.length > 0) {
          const r = await client.query(
            `update folders set parent_folder_id = original_parent_folder_id, original_parent_folder_id = null, deleted_at = null, updated_at = now()
             where organisation_id = $1 and id = any($2::uuid[]) and deleted_at is not null`,
            [session.organisationId, parsed.folderIds]
          );
          affected += r.rowCount ?? 0;
        }
      } else if (parsed.action === "permanent_delete") {
        if (parsed.fileIds.length > 0) {
          const r = await client.query(
            `delete from files where organisation_id = $1 and id = any($2::uuid[]) returning size_bytes, deleted_at`,
            [session.organisationId, parsed.fileIds]
          );
          affected += r.rowCount ?? 0;
          const refund = r.rows
            .filter((row) => !row.deleted_at)
            .reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0);
          if (refund > 0) {
            await client.query(
              `update organisations set storage_used_bytes = greatest(0, storage_used_bytes - $2) where id = $1`,
              [session.organisationId, refund]
            );
          }
        }
        if (parsed.folderIds.length > 0) {
          const r = await client.query(
            `delete from folders where organisation_id = $1 and id = any($2::uuid[])`,
            [session.organisationId, parsed.folderIds]
          );
          affected += r.rowCount ?? 0;
        }
      } else if (parsed.action === "star" || parsed.action === "unstar") {
        const starVal = parsed.action === "star";
        if (parsed.fileIds.length > 0) {
          const r = await client.query(
            `update files set is_starred = $3 where organisation_id = $1 and id = any($2::uuid[])`,
            [session.organisationId, parsed.fileIds, starVal]
          );
          affected += r.rowCount ?? 0;
        }
        if (parsed.folderIds.length > 0) {
          const r = await client.query(
            `update folders set is_starred = $3 where organisation_id = $1 and id = any($2::uuid[])`,
            [session.organisationId, parsed.folderIds, starVal]
          );
          affected += r.rowCount ?? 0;
        }
      }

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: `files.batch_${parsed.action}`,
          entityType: "file",
          entityId: parsed.fileIds[0] ?? parsed.folderIds[0] ?? session.organisationId,
          correlationId: request.headers.get("x-request-id"),
          metadata: {
            affected,
            fileCount: parsed.fileIds.length,
            folderCount: parsed.folderIds.length,
            targetFolderId: parsed.targetFolderId ?? null,
          },
        },
        client
      );

      return { affected };
    });

    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
