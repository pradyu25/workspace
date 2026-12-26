import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { getSession } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { hashToken } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";

const acceptSchema = z.object({ token: z.string().min(16).max(256) });

export async function POST(request: Request) {
  try {
    const session = await getSession();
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
      if (session.email && invite.email.toLowerCase() !== session.email.toLowerCase()) {
        return { error: "Invitation email does not match the signed-in account", status: 403 as const };
      }

      await client.query(
        `insert into profiles (id, email, display_name)
         values ($1, $2, $3) on conflict (id) do nothing`,
        [session.userId, session.email, session.displayName]
      );

      await client.query(
        `insert into organisation_members (organisation_id, user_id, role, status, invited_by)
         values ($1, $2, $3, 'active', null)
         on conflict (organisation_id, user_id)
         do update set role = excluded.role, status = 'active', deactivated_at = null`,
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
      newState: { role: accepted.role },
    });

    return ok({ organisationId: accepted.organisationId, role: accepted.role });
  } catch (error) {
    return handleApiError(error);
  }
}
