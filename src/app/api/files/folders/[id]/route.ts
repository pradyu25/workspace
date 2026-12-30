import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

const patchFolderSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  parentFolderId: z.string().uuid().nullable().optional(),
  visibility: z.enum(["organisation", "team", "department", "private"]).optional(),
  isStarred: z.boolean().optional(),
  restore: z.boolean().optional(),
});

async function isDescendant(orgId: string, candidateParentId: string, folderId: string): Promise<boolean> {
  const res = await query<{ hit: boolean }>(
    `with recursive tree as (
       select id, parent_folder_id from folders where id = $1 and organisation_id = $2
       union all
       select f.id, f.parent_folder_id from folders f
       join tree t on f.id = t.parent_folder_id
       where f.organisation_id = $2
     )
     select exists (select 1 from tree where id = $3) as hit`,
    [candidateParentId, orgId, folderId]
  );
  return Boolean(res.rows[0]?.hit);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.upload", resolveOrgIdFromRequest(request));
    const parsed = patchFolderSchema.parse(await request.json());

    if (parsed.parentFolderId) {
      if (parsed.parentFolderId === id) {
        return fail("Cannot move a folder into itself", 400);
      }
      const okParent = await assertResourceInOrg("folders", parsed.parentFolderId, session.organisationId);
      if (!okParent) return fail("Target parent folder not found", 404);
      const cyclic = await isDescendant(session.organisationId, parsed.parentFolderId, id);
      if (cyclic) return fail("Cannot move a folder into one of its subfolders", 400);
    }

    const res = await query(
      `update folders set
         name = coalesce($3, name),
         parent_folder_id = case
           when $4::boolean then original_parent_folder_id
           when $5::boolean then $6
           else parent_folder_id
         end,
         visibility = coalesce($7, visibility),
         is_starred = coalesce($8, is_starred),
         deleted_at = case when $4::boolean then null else deleted_at end,
         original_parent_folder_id = case when $4::boolean then null else original_parent_folder_id end,
         updated_at = now()
       where id = $1 and organisation_id = $2
       returning *`,
      [
        id,
        session.organisationId,
        parsed.name ?? null,
        Boolean(parsed.restore),
        parsed.parentFolderId !== undefined,
        parsed.parentFolderId ?? null,
        parsed.visibility ?? null,
        parsed.isStarred ?? null,
      ]
    );
    if (!res.rows[0]) return fail("Folder not found", 404);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: parsed.restore ? "folder.restored" : "folder.updated",
      entityType: "folder",
      entityId: id,
      correlationId: request.headers.get("x-request-id"),
      newState: { name: res.rows[0].name, parent_folder_id: res.rows[0].parent_folder_id },
    });

    return ok(res.rows[0]);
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
        const res = await client.query<{ id: string; name: string }>(
          `delete from folders where id = $1 and organisation_id = $2 returning id, name`,
          [id, session.organisationId]
        );
        return res.rows[0] ?? null;
      }

      const res = await client.query<{ id: string; name: string }>(
        `update folders set
           original_parent_folder_id = parent_folder_id,
           deleted_at = now(),
           updated_at = now()
         where id = $1 and organisation_id = $2 and deleted_at is null
         returning id, name`,
        [id, session.organisationId]
      );
      if (!res.rows[0]) return null;

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "folder.deleted",
          entityType: "folder",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          previousState: { name: res.rows[0].name },
        },
        client
      );
      return res.rows[0];
    });

    if (!result) return fail("Folder not found", 404);
    return ok({ id, deleted: true, permanent });
  } catch (error) {
    return handleApiError(error);
  }
}
