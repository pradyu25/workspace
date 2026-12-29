import { z } from "zod";
import { checkRateLimit, fail, getClientIp, handleApiError, ok } from "@/lib/api/response";
import { getSession } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { hashToken } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";

const acceptSchema = z.object({ token: z.string().min(16).max(256) });

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!checkRateLimit(`invite-accept:${session.userId}:${getClientIp(request)}`, 15, 60_000)) {
      return fail("Too many invitation attempts. Please wait a minute and try again.", 429);
    }

    if (!session.email) {
      return fail("A verified account email is required to accept an invitation", 403);
    }

    const { token } = acceptSchema.parse(await request.json());
    const tokenHash = hashToken(token, getServerEnv().signingSecret);

    const accepted = await withTransaction(async (client) => {
      const invRes = await client.query(
        `select id, organisation_id, email, role_key, expires_at, accepted_at, revoked_at
         from invitations
         where token_hash = $1
         for update`,
        [tokenHash]
      );
      const invite = invRes.rows[0];
      if (!invite) return { error: "Invitation not found", status: 404 as const };
      if (invite.revoked_at) return { error: "Invitation has been revoked", status: 410 as const };
      if (invite.accepted_at) return { error: "Invitation has already been used", status: 409 as const };
      if (new Date(invite.expires_at).getTime() < Date.now()) {
        return { error: "Invitation has expired", status: 410 as const };
      }
      if (!session.email || invite.email.toLowerCase() !== session.email.toLowerCase()) {
        return { error: "Invitation email does not match the signed-in account", status: 403 as const };
      }
      if (!session.emailConfirmedAt) {
        return { error: "Please verify your email address before accepting this invitation", status: 403 as const };
      }

      const existingMember = await client.query<{ status: string; role: string }>(
        `select status, role from organisation_members
         where organisation_id = $1 and user_id = $2 for update`,
        [invite.organisation_id, session.userId]
      );
      if (existingMember.rows[0]) {
        const status = existingMember.rows[0].status;
        if (status === "suspended" || status === "deactivated") {
          return {
            error: "Your membership in this organisation is suspended or deactivated. Contact an administrator.",
            status: 403 as const,
          };
        }
        return {
          error: "You are already a member of this organisation.",
          status: 409 as const,
        };
      }

      await client.query(
        `insert into profiles (id, email, display_name)
         values ($1, $2, $3) on conflict (id) do nothing`,
        [session.userId, session.email, session.displayName]
      );

      await client.query(
        `insert into organisation_members (organisation_id, user_id, role, status, invited_by)
         values ($1, $2, $3, 'active', null)`,
        [invite.organisation_id, session.userId, invite.role_key]
      );

      await client.query(
        `update invitations set accepted_at = now(), accepted_by = $2 where id = $1`,
        [invite.id, session.userId]
      );

      return { organisationId: invite.organisation_id, role: invite.role_key, inviteId: invite.id };
    });

    if ("error" in accepted) {
      return fail(accepted.error ?? "Invitation could not be accepted", accepted.status);
    }

    await recordAuditEvent({
      organisationId: accepted.organisationId,
      actorId: session.userId,
      action: "invitation.accepted",
      entityType: "invitation",
      entityId: accepted.inviteId,
      correlationId: request.headers.get("x-request-id"),
      newState: { role: accepted.role },
    });

    return ok({ organisationId: accepted.organisationId, role: accepted.role });
  } catch (error) {
    return handleApiError(error);
  }
}
