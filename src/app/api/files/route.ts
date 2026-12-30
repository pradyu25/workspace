import { handleApiError, ok, parsePagination } from "@/lib/api/response";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { fail } from "@/lib/api/response";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("files.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const folderId = url.searchParams.get("folderId");
    const projectId = url.searchParams.get("projectId");
    const includeTrash = url.searchParams.get("includeTrash") === "true";
    const starredOnly = url.searchParams.get("starred") === "true";
    const { limit, offset } = parsePagination(request, 200, 500);

    if (projectId) {
      const accessible = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!accessible) return fail("Project not found or access denied", 404);
    }

    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const fileParams: unknown[] = [session.organisationId, session.userId, limit, offset, isPrivileged, session.role];
    const fileFilters = [
      "f.organisation_id = $1",
      includeTrash ? "f.deleted_at is not null" : "f.deleted_at is null",
      `(
        $5::boolean
        or f.uploaded_by = $2
        or (f.visibility = 'organisation' and $6 <> 'external_guest')
        or (f.visibility = 'project' and f.project_id is not null and exists (
          select 1 from project_members pm where pm.project_id = f.project_id and pm.user_id = $2
        ))
        or exists (select 1 from file_permissions fp where fp.file_id = f.id and fp.user_id = $2 and fp.can_view)
      )`,
    ];
    if (folderId && !includeTrash && !starredOnly) {
      fileParams.push(folderId);
      fileFilters.push(`f.folder_id = $${fileParams.length}`);
    }
    if (projectId) {
      fileParams.push(projectId);
      fileFilters.push(`f.project_id = $${fileParams.length}`);
    }
    if (starredOnly) {
      fileFilters.push("f.is_starred = true");
    }

    const folderParams: unknown[] = [session.organisationId, session.userId, isPrivileged, session.role];
    const folderFilters = [
      "fo.organisation_id = $1",
      includeTrash ? "fo.deleted_at is not null" : "fo.deleted_at is null",
      `(
        $3::boolean
        or fo.created_by = $2
        or (fo.visibility = 'organisation' and $4 <> 'external_guest')
        or (fo.visibility = 'project' and fo.project_id is not null and exists (
          select 1 from project_members pm where pm.project_id = fo.project_id and pm.user_id = $2
        ))
      )`,
    ];
    if (projectId) {
      folderParams.push(projectId);
      folderFilters.push(`fo.project_id = $${folderParams.length}`);
    }
    if (starredOnly) {
      folderFilters.push("fo.is_starred = true");
    }

    const [filesRes, foldersRes, quotaRes] = await Promise.all([
      query(
        `select f.id, f.project_id, f.folder_id, f.original_folder_id, f.name, f.mime_type, f.size_bytes,
                f.checksum_sha256, f.current_version, f.scan_status, f.locked_by, f.locked_at,
                f.visibility, f.is_starred, f.uploaded_by, f.deleted_at, f.created_at, f.updated_at,
                p.display_name as uploader_name
         from files f
         left join profiles p on p.id = f.uploaded_by
         where ${fileFilters.join(" and ")}
         order by f.updated_at desc
         limit $3 offset $4`,
        fileParams
      ),
      query(
        `select fo.id, fo.project_id, fo.parent_folder_id, fo.original_parent_folder_id,
                fo.name, fo.visibility, fo.is_starred, fo.deleted_at, fo.created_at, fo.updated_at
         from folders fo
         where ${folderFilters.join(" and ")}
         order by fo.name asc`,
        folderParams
      ),
      query(
        `select storage_quota_bytes, storage_used_bytes from organisations where id = $1`,
        [session.organisationId]
      ),
    ]);

    return ok({
      files: filesRes.rows,
      folders: foldersRes.rows,
      quota: quotaRes.rows[0] ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
