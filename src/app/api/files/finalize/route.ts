import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { getServerEnv } from "@/lib/env";

const finalizeSchema = z.object({
  intentId: z.string().uuid(),
  checksumSha256: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("files.upload", resolveOrgIdFromRequest(request));
    const parsed = finalizeSchema.parse(await request.json());
    const env = getServerEnv();

    const result = await withTransaction(async (client) => {
      const intentRes = await client.query(
        `select * from upload_intents where id = $1 and organisation_id = $2 for update`,
        [parsed.intentId, session.organisationId]
      );
      const intent = intentRes.rows[0];
      if (!intent) return { error: "Upload intent not found", status: 404 as const };
      if (intent.status === "finalized") return { error: "Upload intent already finalized", status: 409 as const };
      if (new Date(intent.expires_at).getTime() < Date.now()) {
        return { error: "Upload intent expired", status: 410 as const };
      }

      const scanStatus = env.clamavScanUrl ? "pending" : "unscanned";
      let fileRecord;

      if (intent.file_id) {
        const existingRes = await client.query(
          `select * from files where id = $1 and organisation_id = $2 for update`,
          [intent.file_id, session.organisationId]
        );
        const existing = existingRes.rows[0];
        if (!existing) return { error: "Target file not found", status: 404 as const };
        const nextVersion = existing.current_version + 1;
        const updated = await client.query(
          `update files set storage_path = $3, mime_type = $4, size_bytes = $5,
                            checksum_sha256 = $6, current_version = $7, scan_status = $8
           where id = $1 and organisation_id = $2 returning *`,
          [
            existing.id,
            session.organisationId,
            intent.storage_path,
            intent.mime_type,
            intent.expected_size_bytes,
            parsed.checksumSha256 ?? null,
            nextVersion,
            scanStatus,
          ]
        );
        fileRecord = updated.rows[0];
      } else {
        const inserted = await client.query(
          `insert into files (
            organisation_id, project_id, folder_id, name, storage_path, mime_type,
            size_bytes, checksum_sha256, current_version, scan_status, uploaded_by
          ) values ($1,$2,$3,$4,$5,$6,$7,$8,1,$9,$10) returning *`,
          [
            session.organisationId,
            intent.project_id,
            intent.folder_id,
            intent.file_name,
            intent.storage_path,
            intent.mime_type,
            intent.expected_size_bytes,
            parsed.checksumSha256 ?? null,
            scanStatus,
            session.userId,
          ]
        );
        fileRecord = inserted.rows[0];
      }

      await client.query(
        `insert into file_versions (
          organisation_id, file_id, version_number, storage_path, mime_type, size_bytes, checksum_sha256, uploaded_by
        ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          session.organisationId,
          fileRecord.id,
          fileRecord.current_version,
          intent.storage_path,
          intent.mime_type,
          intent.expected_size_bytes,
          parsed.checksumSha256 ?? null,
          session.userId,
        ]
      );

      await client.query(
        `update upload_intents set status = 'finalized', finalized_at = now(), file_id = $2 where id = $1`,
        [intent.id, fileRecord.id]
      );

      await client.query(
        `update organisations set storage_used_bytes = storage_used_bytes + $2 where id = $1`,
        [session.organisationId, intent.expected_size_bytes]
      );

      return { file: fileRecord };
    });

    if ("error" in result) return fail(result.error ?? "Upload finalisation failed", result.status);
    return ok(result.file, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
