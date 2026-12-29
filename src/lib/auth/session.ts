import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DatabaseNotConfiguredError, isDatabaseConfigured, query } from "@/lib/db";
import { hasPermission, type AuthzContext, type Permission } from "@/lib/auth/permissions";

export interface AuthenticatedSession {
  userId: string;
  email: string | null;
  emailConfirmedAt: string | null;
  displayName: string | null;
  organisationId: string | null;
  role: string | null;
  memberStatus: AuthzContext["memberStatus"] | null;
  customPermissions: Permission[];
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

  const memberQuery = requestedOrgId
    ? query<{ organisation_id: string; role: string; status: AuthzContext["memberStatus"] }>(
        `select organisation_id, role, status
         from organisation_members
         where user_id = $1 and organisation_id = $2 and status = 'active'
         limit 1`,
        [user.id, requestedOrgId]
      )
    : query<{ organisation_id: string; role: string; status: AuthzContext["memberStatus"] }>(
        `select organisation_id, role, status
         from organisation_members
         where user_id = $1 and status = 'active'
         order by joined_at asc
         limit 1`,
        [user.id]
      );

  const [profileRes, memberRes] = await Promise.all([
    query<{ display_name: string | null; timezone: string }>(
      `select display_name, coalesce(timezone, 'UTC') as timezone from profiles where id = $1`,
      [user.id]
    ),
    memberQuery,
  ]);
  const profile = profileRes.rows[0];
  const membership = memberRes.rows[0];
  let customPermissions: Permission[] = [];
  if (membership?.organisation_id && membership.status === "active") {
    try {
      const permRes = await query<{ permission_key: Permission }>(
        `select distinct rp.permission_key
         from user_role_assignments ura
         join roles r on r.id = ura.role_id and r.organisation_id = ura.organisation_id
         join role_permissions rp on rp.role_id = r.id
         where ura.organisation_id = $1 and ura.user_id = $2`,
        [membership.organisation_id, user.id]
      );
      customPermissions = permRes.rows.map((r) => r.permission_key);
    } catch {
      // Custom role tables may not be migrated in minimal dev setups.
    }
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    emailConfirmedAt: user.email_confirmed_at ?? null,
    displayName: profile?.display_name ?? user.email ?? null,
    organisationId: membership?.organisation_id ?? null,
    role: membership?.role ?? null,
    memberStatus: membership?.status ?? null,
    customPermissions,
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
      customPermissions: session.customPermissions,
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
    customPermissions: session.customPermissions,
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

export async function isActiveOrgMember(organisationId: string, userId: string): Promise<boolean> {
  const res = await query(
    `select 1 from organisation_members where organisation_id = $1 and user_id = $2 and status = 'active' limit 1`,
    [organisationId, userId]
  );
  return Boolean(res.rows[0]);
}

export async function isProjectAccessible(params: {
  organisationId: string;
  projectId: string;
  userId: string;
  role: string;
}): Promise<boolean> {
  if (params.role === "owner" || params.role === "super_admin") {
    const res = await query(
      `select 1 from projects where id = $1 and organization_id = $2 limit 1`,
      [params.projectId, params.organisationId]
    );
    return Boolean(res.rows[0]);
  }
  const res = await query(
    `select 1 from projects p
     where p.id = $1 and p.organization_id = $2
       and (
         p.owner_id = $3
         or p.manager_id = $3
         or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $3)
         or (p.visibility = 'organisation' and $4 <> 'external_guest')
       )
     limit 1`,
    [params.projectId, params.organisationId, params.userId, params.role]
  );
  return Boolean(res.rows[0]);
}

export async function assertResourceInOrg(
  table: "departments" | "teams" | "projects" | "folders" | "files" | "documents" | "tasks",
  id: string,
  organisationId: string
): Promise<boolean> {
  if (table === "projects") {
    const res = await query(`select 1 from projects where id = $1 and organization_id = $2 limit 1`, [id, organisationId]);
    return Boolean(res.rows[0]);
  }
  if (table === "tasks") {
    const res = await query(
      `select 1 from tasks t left join projects p on p.id = t.project_id
       where t.id = $1 and coalesce(t.organisation_id, p.organization_id) = $2 limit 1`,
      [id, organisationId]
    );
    return Boolean(res.rows[0]);
  }
  const res = await query(`select 1 from ${table} where id = $1 and organisation_id = $2 limit 1`, [id, organisationId]);
  return Boolean(res.rows[0]);
}
