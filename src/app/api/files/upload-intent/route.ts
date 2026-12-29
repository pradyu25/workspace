import { checkRateLimit, fail, getClientIp, handleApiError, ok } from "@/lib/api/response";
import { uploadIntentSchema } from "@/lib/api/schemas";
import { assertResourceInOrg, isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { buildTenantStoragePath, sanitizeFileName, validateUploadPolicy } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("files.upload", resolveOrgIdFromRequest(request));
    if (!checkRateLimit(`upload-intent:${session.organisationId}:${session.userId}:${getClientIp(request)}`, 40, 60_000)) {
      return fail("Too many upload requests. Please wait a moment and try again.", 429);
    }

    const parsed = uploadIntentSchema.parse(await request.json());
    const env = getServerEnv();

    if (parsed.projectId) {
      const okProject = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!okProject) return fail("Project not found or access denied", 404);
    }

    if (parsed.folderId) {
      const okFolder = await assertResourceInOrg("folders", parsed.folderId, session.organisationId);
      if (!okFolder) return fail("Folder not found in active organisation", 404);
    }

    const txResult = await withTransaction(async (client) => {
      const orgRes = await client.query<{ storage_quota_bytes: string; storage_used_bytes: string }>(
        `select storage_quota_bytes, storage_used_bytes from organisations where id = $1 for update`,
        [session.organisationId]
      );
      const org = orgRes.rows[0];
      if (!org) return { error: "Organisation not found", status: 404 as const };

      const policy = validateUploadPolicy({
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        sizeBytes: parsed.sizeBytes,
        maxUploadBytes: env.maxUploadBytes,
        storageUsedBytes: Number(org.storage_used_bytes ?? 0),
        storageQuotaBytes: Number(org.storage_quota_bytes ?? env.defaultStorageQuotaBytes),
      });
      if (!policy.allowed) return { error: policy.error ?? "Upload rejected by policy", status: 400 as const };

      let version = 1;
      const fileId = parsed.fileId ?? crypto.randomUUID();
      if (parsed.fileId) {
        const existingFile = await client.query<{ current_version: number; locked_by: string | null; deleted_at: string | null }>(
          `select current_version, locked_by, deleted_at from files
           where id = $1 and organisation_id = $2 for update`,
          [parsed.fileId, session.organisationId]
        );
        const target = existingFile.rows[0];
        if (!target || target.deleted_at) {
          return { error: "Target file not found in active organisation", status: 404 as const };
        }
        if (target.locked_by && target.locked_by !== session.userId) {
          return { error: "File is currently locked by another user", status: 423 as const };
        }
        version = target.current_version + 1;
      }

      const safeName = sanitizeFileName(parsed.fileName);
      const storagePath = buildTenantStoragePath({
        organisationId: session.organisationId,
        fileId,
        version,
        fileName: safeName,
      });
      const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

      const intentRes = await client.query(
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

      return { intent: intentRes.rows[0], storagePath };
    });

    if ("error" in txResult) return fail(txResult.error ?? "Upload rejected", txResult.status);

    const admin = createSupabaseAdminClient();
    let signedUploadUrl: string | null = null;
    if (admin) {
      const { data, error } = await admin.storage
        .from(env.storageBucket)
        .createSignedUploadUrl(txResult.storagePath);
      if (error || !data?.signedUrl) {
        return fail("Unable to initialize private storage upload URL", 503);
      }
      signedUploadUrl = data.signedUrl;
    }

    return ok(
      {
        intent: txResult.intent,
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
