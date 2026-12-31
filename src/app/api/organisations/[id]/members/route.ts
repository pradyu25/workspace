import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { BUILT_IN_ROLES, canAssignRole } from "@/lib/auth/permissions";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const updateMemberSchema = z.object({
  userId: z.string().uuid(),
  displayName: z.string().trim().min(2, "Name must be at least 2 characters").max(120).optional(),
  jobTitle: z.string().trim().max(120).optional().nullable(),
  role: z.enum(BUILT_IN_ROLES).optional(),
  status: z.enum(["active", "suspended", "deactivated"]).optional(),
  weeklyCapacityHours: z.number().min(0).max(80).optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("members.read", id);
    const [membersRes, deptsRes, teamsRes] = await Promise.all([
      query(
        `select om.user_id, om.role, om.status, om.weekly_capacity_hours, om.joined_at,
                p.display_name, p.email, p.job_title, p.timezone
         from organisation_members om
         join profiles p on p.id = om.user_id
         where om.organisation_id = $1
         order by p.display_name asc`,
        [session.organisationId]
      ),
      query(`select id, name, description, head_user_id from departments where organisation_id = $1 order by name asc`, [
        session.organisationId,
      ]),
      query(`select id, name, description, department_id, lead_user_id from teams where organisation_id = $1 order by name asc`, [
        session.organisationId,
      ]),
    ]);
    return ok({ members: membersRes.rows, departments: deptsRes.rows, teams: teamsRes.rows });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("members.manage", id);
    const parsed = updateMemberSchema.parse(await request.json());

    if (parsed.role && !canAssignRole(session.role, parsed.role)) {
      return fail("You cannot assign a role equal to or higher than your own.", 403);
    }

    const result = await withTransaction(async (client) => {
      const prevRes = await client.query<{ role: string; status: string }>(
        `select role, status from organisation_members
         where organisation_id = $1 and user_id = $2 for update`,
        [session.organisationId, parsed.userId]
      );
      const prev = prevRes.rows[0];
      if (!prev) return { error: "Member not found", status: 404 as const };

      if (prev.role === "owner" && session.role !== "owner") {
        return { error: "Only an organisation owner can modify another owner.", status: 403 as const };
      }

      if (
        prev.role === "owner" &&
        prev.status === "active" &&
        ((parsed.role && parsed.role !== "owner") || (parsed.status && parsed.status !== "active"))
      ) {
        const ownersRes = await client.query<{ count: string }>(
          `select count(*)::text as count from organisation_members
           where organisation_id = $1 and role = 'owner' and status = 'active'`,
          [session.organisationId]
        );
        if (Number(ownersRes.rows[0]?.count ?? 0) <= 1) {
          return {
            error: "Cannot demote or deactivate the last active organisation owner.",
            status: 409 as const,
          };
        }
      }

      const updated = await client.query(
        `update organisation_members set
           role = coalesce($3, role),
           status = coalesce($4, status),
           weekly_capacity_hours = coalesce($5, weekly_capacity_hours),
           deactivated_at = case
             when $4 is null then deactivated_at
             when $4 = 'deactivated' then now()
             else null
           end
         where organisation_id = $1 and user_id = $2
         returning user_id, role, status, weekly_capacity_hours, deactivated_at`,
        [
          session.organisationId,
          parsed.userId,
          parsed.role ?? null,
          parsed.status ?? null,
          parsed.weeklyCapacityHours ?? null,
        ]
      );

      let updatedProfile: { display_name: string | null; job_title: string | null } | null = null;
      if (parsed.displayName !== undefined || parsed.jobTitle !== undefined) {
        const profRes = await client.query<{ display_name: string | null; job_title: string | null }>(
          `update profiles set
             display_name = coalesce($2, display_name),
             job_title = case when $3::boolean then $4 else job_title end
           where id = $1
           returning display_name, job_title`,
          [
            parsed.userId,
            parsed.displayName ?? null,
            parsed.jobTitle !== undefined,
            parsed.jobTitle ?? null,
          ]
        );
        updatedProfile = profRes.rows[0] ?? null;
      }

      return { prev, updated: { ...updated.rows[0], ...(updatedProfile ?? {}) } };
    });

    if ("error" in result) return fail(result.error ?? "Member update failed", result.status);

    if (parsed.displayName) {
      const admin = createSupabaseAdminClient();
      if (admin) {
        await admin.auth.admin
          .updateUserById(parsed.userId, {
            user_metadata: { display_name: parsed.displayName },
          })
          .catch(() => {});
      }
    }

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: parsed.status === "deactivated" ? "member.deactivated" : "member.updated",
      entityType: "organisation_member",
      entityId: parsed.userId,
      correlationId: request.headers.get("x-request-id"),
      previousState: result.prev,
      newState: result.updated,
    });

    return ok(result.updated);
  } catch (error) {
    return handleApiError(error);
  }
}
