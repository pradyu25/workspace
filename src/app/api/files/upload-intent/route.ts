import { fail, handleApiError, ok } from "@/lib/api/response";
import { uploadIntentSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { buildTenantStoragePath, sanitizeFileName, validateUploadPolicy } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("files.upload", resolveOrgIdFromRequest(request));
    const parsed = uploadIntentSchema.parse(await request.json());
    const env = getServerEnv();

    const orgRes = await query(
      `select storage_quota_bytes, storage_used_bytes from organisations where id = $1`,
      [session.organisationId]
    );
    const org = orgRes.rows[0];
    if (!org) return fail("Organisation not found", 404);

    const policy = validateUploadPolicy({
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      sizeBytes: parsed.sizeBytes,
      maxUploadBytes: env.maxUploadBytes,
      storageUsedBytes: Number(org.storage_used_bytes ?? 0),
      storageQuotaBytes: Number(org.storage_quota_bytes ?? env.defaultStorageQuotaBytes),
    });

    if (!policy.allowed) return fail(policy.error ?? "Upload rejected by policy", 400);

    const fileId = parsed.fileId ?? crypto.randomUUID();
    const version = parsed.fileId ? Date.now() : 1;
    const safeName = sanitizeFileName(parsed.fileName);
    const storagePath = buildTenantStoragePath({
      organisationId: session.organisationId,
      fileId,
      version,
      fileName: safeName,
    });
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

    const intentRes = await query(
      `insert into upload_intents (
        organisation_id, project_id, folder_id, file_id, file_name, mime_type,
        expected_size_bytes, storage_path, created_by, expires_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      returning id, storage_path, expires_at, status`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.folderId ?? null,
        parsed.fileId ?? null,
        safeName,
        parsed.mimeType,
        parsed.sizeBytes,
        storagePath,
        session.userId,
        expiresAt,
      ]
    );

    const admin = createSupabaseAdminClient();
    let signedUploadUrl: string | null = null;
    if (admin) {
      const { data } = await admin.storage.from(env.storageBucket).createSignedUploadUrl(storagePath);
      signedUploadUrl = data?.signedUrl ?? null;
    }

    return ok(
      {
        intent: intentRes.rows[0],
        signedUploadUrl,
        scannerConfigured: Boolean(env.clamavScanUrl),
        scanPolicyNotice: env.clamavScanUrl
          ? "File will be queued for malware scanning after upload finalisation."
          : "No malware scanner is configured. Uploaded files will be marked unscanned.",
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
