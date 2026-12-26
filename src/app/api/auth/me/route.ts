import { handleApiError, ok } from "@/lib/api/response";
import { getSession } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { getEffectivePermissions } from "@/lib/auth/permissions";

export async function GET() {
  try {
    const session = await getSession();
    const orgsRes = await query(
      `select o.id, o.name, o.slug, o.brand_primary_color, o.default_timezone,
              o.storage_quota_bytes, o.storage_used_bytes, om.role, om.status
       from organisation_members om
       join organisations o on o.id = om.organisation_id
       where om.user_id = $1 and om.status = 'active'
       order by om.joined_at asc`,
      [session.userId]
    );

    const permissions =
      session.organisationId && session.role && session.memberStatus
        ? Array.from(
            getEffectivePermissions({
              userId: session.userId,
              organisationId: session.organisationId,
              memberStatus: session.memberStatus,
              role: session.role,
            })
          )
        : [];

    return ok({
      user: {
        id: session.userId,
        email: session.email,
        displayName: session.displayName,
        timezone: session.timezone,
      },
      activeOrganisationId: session.organisationId,
      activeRole: session.role,
      permissions,
      organisations: orgsRes.rows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
