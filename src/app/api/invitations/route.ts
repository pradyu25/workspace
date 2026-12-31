import { handleApiError, ok, fail, checkRateLimit, getClientIp } from "@/lib/api/response";
import { invitationSchema } from "@/lib/api/schemas";
import { canAssignRole, ROLE_LABELS } from "@/lib/auth/permissions";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { generateSecureToken, hashToken } from "@/lib/domain/security";
import { sendInvitationEmail } from "@/lib/email/mailer";
import { getServerEnv, publicEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { z } from "zod";

const resendSchema = z.object({
  id: z.string().uuid(),
  expiresInHours: z.number().int().min(1).max(24 * 30).optional().default(168),
});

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

    const orgRes = await query<{ name: string }>(
      `select name from organisations where id = $1 limit 1`,
      [session.organisationId]
    );
    const orgName = orgRes.rows[0]?.name ?? "Peerup Collective";
    const inviteUrl = `${publicEnv.appUrl.replace(/\/$/, "")}/invite/${rawToken}`;

    const emailResult = await sendInvitationEmail({
      to: parsed.email,
      organisationName: orgName,
      roleLabel: ROLE_LABELS[parsed.roleKey as keyof typeof ROLE_LABELS] ?? parsed.roleKey.replace(/_/g, " "),
      inviteUrl,
      expiresAt,
      inviterName: session.displayName,
    });

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "invitation.created",
      entityType: "invitation",
      entityId: result.rows[0].id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { roleKey: parsed.roleKey, expiresAt, emailSent: emailResult.sent },
    });

    return ok({ ...result.rows[0], inviteUrl, emailSent: emailResult.sent }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireOrgPermission("members.invite", resolveOrgIdFromRequest(request));
    if (!checkRateLimit(`invite-resend:${session.organisationId}:${session.userId}`, 20, 60_000)) {
      return fail("Too many resend requests. Please wait a minute.", 429);
    }

    const parsed = resendSchema.parse(await request.json());
    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken, getServerEnv().signingSecret);
    const expiresAt = new Date(Date.now() + parsed.expiresInHours * 3600_000).toISOString();

    const updated = await query<{ id: string; email: string; role_key: string; expires_at: string }>(
      `update invitations
       set token_hash = $1, expires_at = $2
       where id = $3 and organisation_id = $4 and accepted_at is null and revoked_at is null
       returning id, email, role_key, expires_at`,
      [tokenHash, expiresAt, parsed.id, session.organisationId]
    );
    if (!updated.rows[0]) {
      return fail("Active invitation not found", 404);
    }

    const orgRes = await query<{ name: string }>(
      `select name from organisations where id = $1 limit 1`,
      [session.organisationId]
    );
    const inviteUrl = `${publicEnv.appUrl.replace(/\/$/, "")}/invite/${rawToken}`;
    const emailResult = await sendInvitationEmail({
      to: updated.rows[0].email,
      organisationName: orgRes.rows[0]?.name ?? "Peerup Collective",
      roleLabel:
        ROLE_LABELS[updated.rows[0].role_key as keyof typeof ROLE_LABELS] ??
        updated.rows[0].role_key.replace(/_/g, " "),
      inviteUrl,
      expiresAt,
      inviterName: session.displayName,
    });

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "invitation.resent",
      entityType: "invitation",
      entityId: updated.rows[0].id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { expiresAt, emailSent: emailResult.sent },
    });

    return ok({ ...updated.rows[0], inviteUrl, emailSent: emailResult.sent });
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
