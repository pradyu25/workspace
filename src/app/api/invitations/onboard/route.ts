import { z } from "zod";
import { checkRateLimit, fail, getClientIp, handleApiError, ok } from "@/lib/api/response";
import { query, withTransaction } from "@/lib/db";
import { hashToken } from "@/lib/domain/security";
import { getServerEnv, publicEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const onboardSchema = z.object({
  token: z.string().min(16).max(256),
  displayName: z.string().trim().min(2, "Please enter your full name").max(120),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128),
  termsAccepted: z.literal(true, {
    message: "You must accept the Terms and Conditions and Privacy Policy",
  }),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`invite-onboard:${ip}`, 10, 60_000)) {
      return fail("Too many attempts. Please wait a minute and try again.", 429);
    }

    const parsed = onboardSchema.parse(await request.json());
    const tokenHash = hashToken(parsed.token, getServerEnv().signingSecret);

    // Pre-check invitation validity before creating an Auth user
    const preCheck = await query<{
      id: string;
      organisation_id: string;
      organisation_name: string;
      email: string;
      role_key: string;
      invited_by: string | null;
      expires_at: string;
      accepted_at: string | null;
      revoked_at: string | null;
    }>(
      `select i.id, i.organisation_id, o.name as organisation_name, i.email, i.role_key,
              i.invited_by, i.expires_at, i.accepted_at, i.revoked_at
       from invitations i
       join organisations o on o.id = i.organisation_id
       where i.token_hash = $1
       limit 1`,
      [tokenHash]
    );

    const preInvite = preCheck.rows[0];
    if (!preInvite) return fail("Invitation not found or invalid.", 404);
    if (preInvite.revoked_at) return fail("This invitation has been revoked.", 410);
    if (preInvite.accepted_at) return fail("This invitation has already been accepted.", 409);
    if (new Date(preInvite.expires_at).getTime() <= Date.now()) {
      return fail("This invitation has expired.", 410);
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return fail("Account provisioning is not configured in this environment.", 503);
    }

    // Create new Supabase Auth user bound strictly to the invited email (never client-supplied).
    // email_confirm: true because the user proved inbox ownership via the high-entropy signed invite token.
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: preInvite.email.toLowerCase(),
      password: parsed.password,
      email_confirm: true,
      user_metadata: {
        display_name: parsed.displayName,
        terms_version: publicEnv.termsVersion,
        privacy_version: publicEnv.privacyPolicyVersion,
        invited_organisation_id: preInvite.organisation_id,
      },
    });

    if (createError || !created?.user) {
      const msg = (createError?.message ?? "").toLowerCase();
      if (msg.includes("already") || msg.includes("registered") || msg.includes("exists")) {
        return fail(
          "An account already exists for this email. Please sign in with your existing password to accept this invitation.",
          409
        );
      }
      return fail("Could not create your account right now. Please try again.", 500);
    }

    const newUserId = created.user.id;

    // Atomically lock the invitation, create profile & membership, and mark accepted.
    const result = await withTransaction(async (client) => {
      const lockRes = await client.query(
        `select id, organisation_id, email, role_key, invited_by, expires_at, accepted_at, revoked_at
         from invitations
         where token_hash = $1
         for update`,
        [tokenHash]
      );
      const invite = lockRes.rows[0];
      if (!invite || invite.revoked_at || invite.accepted_at || new Date(invite.expires_at).getTime() <= Date.now()) {
        return { error: "This invitation is no longer available.", status: 409 as const };
      }

      await client.query(
        `insert into profiles (id, email, display_name)
         values ($1, lower($2), $3)
         on conflict (id) do update set display_name = excluded.display_name`,
        [newUserId, invite.email, parsed.displayName]
      );

      await client.query(
        `insert into organisation_members (organisation_id, user_id, role, status, invited_by)
         values ($1, $2, $3, 'active', $4)
         on conflict (organisation_id, user_id) do nothing`,
        [invite.organisation_id, newUserId, invite.role_key, invite.invited_by]
      );

      await client.query(
        `update invitations set accepted_at = now(), accepted_by = $2 where id = $1`,
        [invite.id, newUserId]
      );

      return {
        organisationId: invite.organisation_id,
        organisationName: preInvite.organisation_name,
        email: invite.email.toLowerCase(),
        role: invite.role_key,
        inviteId: invite.id,
      };
    });

    if ("error" in result) {
      // Best-effort rollback of the freshly created auth user if the invite lost a race
      await admin.auth.admin.deleteUser(newUserId).catch(() => {});
      return fail(result.error ?? "Invitation could not be accepted", result.status);
    }

    await recordAuditEvent({
      organisationId: result.organisationId,
      actorId: newUserId,
      action: "invitation.accepted_onboarded",
      entityType: "invitation",
      entityId: result.inviteId,
      correlationId: request.headers.get("x-request-id"),
      newState: { role: result.role },
    });

    return ok(
      {
        email: result.email,
        organisationName: result.organisationName,
        role: result.role,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
