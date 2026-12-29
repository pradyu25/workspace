import { handleApiError, ok, parsePagination } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("files.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const folderId = url.searchParams.get("folderId");
    const projectId = url.searchParams.get("projectId");
    const { limit, offset } = parsePagination(request, 50, 100);

    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const params: unknown[] = [session.organisationId, session.userId, limit, offset, isPrivileged, session.role];
    const filters = [
      "f.organisation_id = $1",
      "f.deleted_at is null",
      `($5::boolean or f.uploaded_by = $2 or (f.visibility = 'organisation' and $6 <> 'external_guest') or exists (select 1 from file_permissions fp where fp.file_id = f.id and fp.user_id = $2 and fp.can_view))`,
    ];
    if (folderId) {
      params.push(folderId);
      filters.push(`f.folder_id = $${params.length}`);
    }
    if (projectId) {
      params.push(projectId);
      filters.push(`f.project_id = $${params.length}`);
    }

    const [filesRes, foldersRes, quotaRes] = await Promise.all([
      query(
        `select f.id, f.project_id, f.folder_id, f.name, f.mime_type, f.size_bytes,
                f.current_version, f.scan_status, f.locked_by, f.visibility, f.created_at, f.updated_at
         from files f where ${filters.join(" and ")}
         order by f.updated_at desc limit $3 offset $4`,
        params
      ),
      query(
        `select id, project_id, parent_folder_id, name, visibility, created_at
         from folders
         where organisation_id = $1 and deleted_at is null
           and ($3::boolean or created_by = $2 or (visibility = 'organisation' and $4 <> 'external_guest'))
         order by name asc`,
        [session.organisationId, session.userId, isPrivileged, session.role]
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
