import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { buildSafeDownloadHeaders } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.download", resolveOrgIdFromRequest(request));
    const env = getServerEnv();

    const res = await query(
      `select * from files where id = $1 and organisation_id = $2 and deleted_at is null`,
      [id, session.organisationId]
    );
    const file = res.rows[0];
    if (!file) return fail("File not found", 404);

    if (file.scan_status === "quarantined" || file.scan_status === "blocked") {
      return fail("File is quarantined or blocked by security policy", 403);
    }
    if (file.scan_status === "unscanned" && !env.allowUnscannedDownloads && env.clamavScanUrl) {
      return fail("File has not yet completed malware scanning", 423);
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return fail("Private storage signing is not configured on the server", 503);
    }

    const { data, error } = await admin.storage
      .from(env.storageBucket)
      .createSignedUrl(file.storage_path, 60);

    if (error || !data?.signedUrl) {
      return fail("Unable to issue short-lived download link", 503);
    }

    const inline = new URL(request.url).searchParams.get("inline") === "true";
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
