import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { generateSecureToken, hashToken } from "@/lib/domain/security";
import { getServerEnv, publicEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";

const createShareSchema = z.object({
  expiresInHours: z.number().int().min(1).max(720).default(72),
  maxDownloads: z.number().int().min(1).max(1000).nullable().optional(),
  allowDownload: z.boolean().default(true),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.share", resolveOrgIdFromRequest(request));
    const res = await query(
      `select id, allow_download, max_downloads, download_count, expires_at, revoked_at, created_at
       from file_share_links
       where file_id = $1 and organisation_id = $2
       order by created_at desc limit 50`,
      [id, session.organisationId]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.share", resolveOrgIdFromRequest(request));
    const parsed = createShareSchema.parse(await request.json());

    const fileRes = await query(
      `select id, name from files where id = $1 and organisation_id = $2 and deleted_at is null`,
      [id, session.organisationId]
    );
    if (!fileRes.rows[0]) return fail("File not found", 404);

    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken, getServerEnv().signingSecret);
    const expiresAt = new Date(Date.now() + parsed.expiresInHours * 3600_000).toISOString();

    const res = await query(
      `insert into file_share_links (
        organisation_id, file_id, token_hash, allow_download, max_downloads, expires_at, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7)
      returning id, allow_download, max_downloads, download_count, expires_at, created_at`,
      [
        session.organisationId,
        id,
        tokenHash,
        parsed.allowDownload,
        parsed.maxDownloads ?? null,
        expiresAt,
        session.userId,
      ]
    );

    const shareUrl = `${publicEnv.appUrl.replace(/\/$/, "")}/files?share=${rawToken}`;
    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "file.share_link_created",
      entityType: "file",
      entityId: id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { expiresAt, maxDownloads: parsed.maxDownloads ?? null },
    });

    return ok({ ...res.rows[0], shareUrl }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("files.share", resolveOrgIdFromRequest(request));
    const linkId = new URL(request.url).searchParams.get("linkId");
    if (!linkId) return fail("linkId is required", 400);

    const res = await query(
      `update file_share_links set revoked_at = now()
       where id = $1 and file_id = $2 and organisation_id = $3 and revoked_at is null
       returning id, revoked_at`,
      [linkId, id, session.organisationId]
    );
    if (!res.rows[0]) return fail("Share link not found", 404);
    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}
