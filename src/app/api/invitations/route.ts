import { handleApiError, ok, fail, checkRateLimit, getClientIp } from "@/lib/api/response";
import { invitationSchema } from "@/lib/api/schemas";
import { canAssignRole } from "@/lib/auth/permissions";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { generateSecureToken, hashToken } from "@/lib/domain/security";
import { getServerEnv, publicEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("members.read", resolveOrgIdFromRequest(request));
    const result = await query(
      `select id, email, role_key, expires_at, accepted_at, revoked_at, created_at
       from invitations
       where organisation_id = $1
       order by created_at desc
       limit 100`,
      [session.organisationId]
    );
    return ok(result.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("members.invite", resolveOrgIdFromRequest(request));
    if (!checkRateLimit(`invite:${session.organisationId}:${session.userId}:${getClientIp(request)}`, 20, 60_000)) {
      return fail("Too many invitation requests. Please wait a minute and try again.", 429);
    }

    const parsed = invitationSchema.parse(await request.json());

    if (!canAssignRole(session.role, parsed.roleKey)) {
      return fail("You cannot invite a member with a role equal to or higher than your own.", 403);
    }

    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken, getServerEnv().signingSecret);
    const expiresAt = new Date(Date.now() + parsed.expiresInHours * 3600_000).toISOString();

    const result = await query(
      `insert into invitations (organisation_id, email, role_key, token_hash, invited_by, expires_at)
       values ($1, lower($2), $3, $4, $5, $6)
       returning id, email, role_key, expires_at, created_at`,
      [session.organisationId, parsed.email, parsed.roleKey, tokenHash, session.userId, expiresAt]
    );

    const inviteUrl = `${publicEnv.appUrl.replace(/\/$/, "")}/invite/${rawToken}`;

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "invitation.created",
      entityType: "invitation",
      entityId: result.rows[0].id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { roleKey: parsed.roleKey, expiresAt },
    });

    return ok({ ...result.rows[0], inviteUrl }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireOrgPermission("members.manage", resolveOrgIdFromRequest(request));
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fail("Invitation id is required", 400);

    const result = await query(
      `update invitations set revoked_at = now()
       where id = $1 and organisation_id = $2 and accepted_at is null and revoked_at is null
       returning id, email, role_key, revoked_at`,
      [id, session.organisationId]
    );
    if (!result.rows[0]) return fail("Active invitation not found", 404);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "invitation.revoked",
      entityType: "invitation",
      entityId: id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { roleKey: result.rows[0].role_key },
    });

    return ok(result.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}
