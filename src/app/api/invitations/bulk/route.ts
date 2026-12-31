import { z } from "zod";
import { checkRateLimit, fail, getClientIp, handleApiError, ok } from "@/lib/api/response";
import { canAssignRole, ROLE_LABELS } from "@/lib/auth/permissions";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { generateSecureToken, hashToken } from "@/lib/domain/security";
import { sendInvitationEmail } from "@/lib/email/mailer";
import { getServerEnv, publicEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";

const bulkInviteSchema = z.object({
  emails: z.array(z.string().trim().email()).min(1).max(50),
  roleKey: z.enum(["team_member", "manager", "department_head", "client_guest", "viewer", "admin", "org_admin"]).default("team_member"),
  expiresInHours: z.number().int().min(1).max(24 * 30).optional().default(168),
});

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("members.invite", resolveOrgIdFromRequest(request));
    if (!checkRateLimit(`invite-bulk:${session.organisationId}:${getClientIp(request)}`, 8, 60_000)) {
      return fail("Too many bulk invite requests. Please wait a minute.", 429);
    }

    const parsed = bulkInviteSchema.parse(await request.json());
    if (!canAssignRole(session.role, parsed.roleKey)) {
      return fail("You cannot invite members with a role equal to or higher than your own.", 403);
    }

    const uniqueEmails = Array.from(new Set(parsed.emails.map((e) => e.toLowerCase())));
    const orgRes = await query<{ name: string }>(
      `select name from organisations where id = $1 limit 1`,
      [session.organisationId]
    );
    const orgName = orgRes.rows[0]?.name ?? "Peerup Collective";
    const expiresAt = new Date(Date.now() + parsed.expiresInHours * 3600_000).toISOString();
    const roleLabel = ROLE_LABELS[parsed.roleKey as keyof typeof ROLE_LABELS] ?? parsed.roleKey.replace(/_/g, " ");
    const secret = getServerEnv().signingSecret;

    const created: Array<{ id: string; email: string; inviteUrl: string; emailSent: boolean }> = [];
    const failed: Array<{ email: string; reason: string }> = [];

    for (const email of uniqueEmails) {
      try {
        const rawToken = generateSecureToken(32);
        const tokenHash = hashToken(rawToken, secret);
        const invRes = await query<{ id: string }>(
          `insert into invitations (organisation_id, email, role_key, token_hash, invited_by, expires_at)
           values ($1, $2, $3, $4, $5, $6)
           returning id`,
          [session.organisationId, email, parsed.roleKey, tokenHash, session.userId, expiresAt]
        );
        const inviteUrl = `${publicEnv.appUrl.replace(/\/$/, "")}/invite/${rawToken}`;
        const emailRes = await sendInvitationEmail({
          to: email,
          organisationName: orgName,
          roleLabel,
          inviteUrl,
          expiresAt,
          inviterName: session.displayName,
        });
        created.push({ id: invRes.rows[0].id, email, inviteUrl, emailSent: emailRes.sent });
      } catch {
        failed.push({ email, reason: "Could not create invitation" });
      }
    }

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "invitation.bulk_created",
      entityType: "invitation",
      entityId: session.organisationId,
      correlationId: request.headers.get("x-request-id"),
      metadata: { count: created.length, failed: failed.length, roleKey: parsed.roleKey },
    });

    return ok({
      created,
      failed,
      emailConfigured: Boolean(process.env.RESEND_API_KEY),
    }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
