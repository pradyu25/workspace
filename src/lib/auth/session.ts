import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DatabaseNotConfiguredError, isDatabaseConfigured, query } from "@/lib/db";
import { hasPermission, type AuthzContext, type Permission } from "@/lib/auth/permissions";

export interface AuthenticatedSession {
  userId: string;
  email: string | null;
  displayName: string | null;
  organisationId: string | null;
  role: string | null;
  memberStatus: AuthzContext["memberStatus"] | null;
  timezone: string;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public status: 401 | 403 | 503
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export async function getSession(requestedOrgId?: string | null): Promise<AuthenticatedSession> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConfiguredError();
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    throw new AuthError("Authentication service is not configured", 503);
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthError("Authentication required", 401);
  }

  const profileRes = await query<{ display_name: string | null; timezone: string }>(
    `select display_name, coalesce(timezone, 'UTC') as timezone from profiles where id = $1`,
    [user.id]
  );
  const profile = profileRes.rows[0];

  const memberRes = requestedOrgId
    ? await query<{ organisation_id: string; role: string; status: AuthzContext["memberStatus"] }>(
        `select organisation_id, role, status
         from organisation_members
         where user_id = $1 and organisation_id = $2 and status = 'active'
         limit 1`,
        [user.id, requestedOrgId]
      )
    : await query<{ organisation_id: string; role: string; status: AuthzContext["memberStatus"] }>(
        `select organisation_id, role, status
         from organisation_members
         where user_id = $1 and status = 'active'
         order by joined_at asc
         limit 1`,
        [user.id]
      );

  const membership = memberRes.rows[0];
  return {
    userId: user.id,
    email: user.email ?? null,
    displayName: profile?.display_name ?? user.email ?? null,
    organisationId: membership?.organisation_id ?? null,
    role: membership?.role ?? null,
    memberStatus: membership?.status ?? null,
    timezone: profile?.timezone ?? "UTC",
  };
}

export async function requireOrgPermission(
  permission: Permission,
  requestedOrgId?: string | null
): Promise<AuthenticatedSession & { organisationId: string; role: string; memberStatus: "active" }> {
  const session = await getSession(requestedOrgId);

  if (!session.organisationId || !session.role || session.memberStatus !== "active") {
    throw new AuthError("Active organisation membership required", 403);
  }

  const allowed = hasPermission(
    {
      userId: session.userId,
      organisationId: session.organisationId,
      memberStatus: session.memberStatus,
      role: session.role,
    },
    permission
  );

  if (!allowed) {
    throw new AuthError(`Missing required permission: ${permission}`, 403);
  }

  return session as AuthenticatedSession & {
    organisationId: string;
    role: string;
    memberStatus: "active";
  };
}

export async function requireAnyOrgPermission(
  permissions: Permission[],
  requestedOrgId?: string | null
): Promise<AuthenticatedSession & { organisationId: string; role: string; memberStatus: "active" }> {
  const session = await getSession(requestedOrgId);

  if (!session.organisationId || !session.role || session.memberStatus !== "active") {
    throw new AuthError("Active organisation membership required", 403);
  }

  const ctx: AuthzContext = {
    userId: session.userId,
    organisationId: session.organisationId,
    memberStatus: session.memberStatus,
    role: session.role,
  };

  if (!permissions.some((p) => hasPermission(ctx, p))) {
    throw new AuthError(`Missing required permission: ${permissions.join(" or ")}`, 403);
  }

  return session as AuthenticatedSession & {
    organisationId: string;
    role: string;
    memberStatus: "active";
  };
}

export function resolveOrgIdFromRequest(request: Request): string | null {
  const url = new URL(request.url);
  return request.headers.get("x-organisation-id") ?? url.searchParams.get("organisationId");
}
