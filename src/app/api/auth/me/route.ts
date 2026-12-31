import { z } from "zod";
import { handleApiError, ok } from "@/lib/api/response";
import { getSession } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  jobTitle: z.string().trim().max(120).optional().nullable(),
});

export async function GET() {
  try {
    const session = await getSession();
    const [orgsRes, profileRes] = await Promise.all([
      query(
        `select o.id, o.name, o.slug, o.brand_primary_color, o.default_timezone,
                o.storage_quota_bytes, o.storage_used_bytes, om.role, om.status
         from organisation_members om
         join organisations o on o.id = om.organisation_id
         where om.user_id = $1 and om.status = 'active'
         order by om.joined_at asc`,
        [session.userId]
      ),
      query<{ display_name: string | null; job_title: string | null }>(
        `select display_name, job_title from profiles where id = $1 limit 1`,
        [session.userId]
      ),
    ]);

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

    const profile = profileRes.rows[0];

    return ok({
      user: {
        id: session.userId,
        email: session.email,
        displayName: profile?.display_name ?? session.displayName,
        jobTitle: profile?.job_title ?? null,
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

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    const parsed = updateProfileSchema.parse(await request.json());

    const res = await query<{ display_name: string; job_title: string | null }>(
      `insert into profiles (id, email, display_name, job_title)
       values ($1, $2, $3, $4)
       on conflict (id) do update set
         display_name = excluded.display_name,
         job_title = coalesce($4, profiles.job_title)
       returning display_name, job_title`,
      [session.userId, session.email, parsed.displayName, parsed.jobTitle ?? null]
    );

    // Best-effort sync to Supabase Auth user_metadata so auth sessions stay aligned
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.auth.admin
        .updateUserById(session.userId, {
          user_metadata: { display_name: parsed.displayName },
        })
        .catch(() => {});
    }

    if (session.organisationId) {
      await recordAuditEvent({
        organisationId: session.organisationId,
        actorId: session.userId,
        action: "profile.updated",
        entityType: "profile",
        entityId: session.userId,
        correlationId: request.headers.get("x-request-id"),
        newState: {
          displayName: res.rows[0].display_name,
          jobTitle: res.rows[0].job_title,
        },
      });
    }

    return ok({
      id: session.userId,
      displayName: res.rows[0].display_name,
      jobTitle: res.rows[0].job_title,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
