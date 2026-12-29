import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { buildSafeDownloadHeaders, sanitizeFileName } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.download", resolveOrgIdFromRequest(request));
    const env = getServerEnv();

    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const res = await query(
      `select f.*
       from files f
       left join projects p on p.id = f.project_id
       where f.id = $1
         and f.organisation_id = $2
         and f.deleted_at is null
         and (
           $4::boolean
           or f.uploaded_by = $3
           or exists (
             select 1 from file_permissions fp
             where fp.file_id = f.id and fp.user_id = $3 and fp.can_download = true
           )
           or (
             f.visibility = 'organisation' and $5 <> 'external_guest'
           )
           or (
             f.visibility = 'project' and f.project_id is not null and (
               p.owner_id = $3 or p.manager_id = $3
               or exists (select 1 from project_members pm where pm.project_id = f.project_id and pm.user_id = $3)
             )
           )
         )`,
      [id, session.organisationId, session.userId, isPrivileged, session.role]
    );
    const file = res.rows[0];
    if (!file) return fail("File not found or access denied", 404);

    if (file.scan_status === "quarantined" || file.scan_status === "blocked") {
      return fail("File is quarantined or blocked by security policy", 403);
    }
    if (
      (file.scan_status === "unscanned" || file.scan_status === "pending") &&
      !env.allowUnscannedDownloads
    ) {
      return fail(
        file.scan_status === "pending"
          ? "File is still awaiting malware scanning"
          : "File has not been malware-scanned and policy blocks unscanned downloads",
        423
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return fail("Private storage signing is not configured on the server", 503);
    }

    const inline = new URL(request.url).searchParams.get("inline") === "true";
    const safeName = sanitizeFileName(file.name);
    const { data, error } = await admin.storage
      .from(env.storageBucket)
      .createSignedUrl(file.storage_path, 60, inline ? undefined : { download: safeName });

    if (error || !data?.signedUrl) {
      return fail("Unable to issue short-lived download link", 503);
    }

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "file.downloaded",
      entityType: "file",
      entityId: file.id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { version: file.current_version, scanStatus: file.scan_status, inline },
    });

    return ok(
      {
        downloadUrl: data.signedUrl,
        expiresInSeconds: 60,
        scanStatus: file.scan_status,
        headers: buildSafeDownloadHeaders(file.name, file.mime_type, inline),
      },
      200
    );
  } catch (error) {
    return handleApiError(error);
  }
}
