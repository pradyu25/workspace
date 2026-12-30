import { checkRateLimit, fail, getClientIp, handleApiError, ok } from "@/lib/api/response";
import { query } from "@/lib/db";
import { hashToken } from "@/lib/domain/security";
import { getServerEnv } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "•••";
  if (local.length <= 2) return `${local[0] ?? "•"}•••@${domain}`;
  return `${local[0]}${"•".repeat(Math.min(4, local.length - 1))}${local[local.length - 1]}@${domain}`;
}

export async function GET(request: Request) {
  try {
    if (!checkRateLimit(`invite-preview:${getClientIp(request)}`, 40, 60_000)) {
      return fail("Too many requests. Please wait a moment and try again.", 429);
    }

    const token = new URL(request.url).searchParams.get("token")?.trim();
    if (!token || token.length < 16) {
      return fail("Invalid invitation link", 400);
    }

    const tokenHash = hashToken(token, getServerEnv().signingSecret);
    const invRes = await query<{
      email: string;
      role_key: string;
      expires_at: string;
      accepted_at: string | null;
      revoked_at: string | null;
      organisation_name: string;
    }>(
      `select i.email, i.role_key, i.expires_at, i.accepted_at, i.revoked_at,
              o.name as organisation_name
       from invitations i
       join organisations o on o.id = i.organisation_id
       where i.token_hash = $1
       limit 1`,
      [tokenHash]
    );

    const inv = invRes.rows[0];
    if (!inv) {
      return fail("This invitation link is invalid or no longer exists.", 404);
    }

    const now = Date.now();
    const status = inv.revoked_at
      ? "revoked"
      : inv.accepted_at
      ? "accepted"
      : new Date(inv.expires_at).getTime() <= now
      ? "expired"
      : "valid";

    let signedIn = false;
    let currentEmail: string | null = null;
    let emailMatches = false;

    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        signedIn = true;
        currentEmail = user.email;
        emailMatches = user.email.toLowerCase() === inv.email.toLowerCase();
      }
    }

    return ok({
      status,
      organisationName: inv.organisation_name,
      roleKey: inv.role_key,
      maskedEmail: maskEmail(inv.email),
      expiresAt: inv.expires_at,
      signedIn,
      emailMatches,
      currentEmail,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
