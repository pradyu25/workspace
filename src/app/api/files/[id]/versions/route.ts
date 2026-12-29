import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.read", resolveOrgIdFromRequest(request));
    const fileRes = await query(
      `select id, name from files where id = $1 and organisation_id = $2 and deleted_at is null`,
      [id, session.organisationId]
    );
    if (!fileRes.rows[0]) return fail("File not found", 404);

    const versions = await query(
      `select fv.id, fv.version_number, fv.mime_type, fv.size_bytes, fv.checksum_sha256,
              fv.created_at, p.display_name as uploaded_by_name
       from file_versions fv
       left join profiles p on p.id = fv.uploaded_by
       where fv.file_id = $1 and fv.organisation_id = $2
       order by fv.version_number desc
       limit 50`,
      [id, session.organisationId]
    );
    return ok({ file: fileRes.rows[0], versions: versions.rows });
  } catch (error) {
    return handleApiError(error);
  }
}
