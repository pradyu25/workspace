import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { BUILT_IN_ROLES } from "@/lib/auth/permissions";
import { recordAuditEvent } from "@/lib/repositories/audit";

const updateMemberSchema = z.object({
  userId: z.string().uuid(),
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

    const prev = await query(
      `select role, status from organisation_members where organisation_id = $1 and user_id = $2`,
      [session.organisationId, parsed.userId]
    );
    if (!prev.rows[0]) return fail("Member not found", 404);

    const updated = await query(
      `update organisation_members set
         role = coalesce($3, role),
         status = coalesce($4, status),
         weekly_capacity_hours = coalesce($5, weekly_capacity_hours),
         deactivated_at = case when $4 = 'deactivated' then now() else null end
       where organisation_id = $1 and user_id = $2
       returning user_id, role, status, weekly_capacity_hours`,
      [session.organisationId, parsed.userId, parsed.role ?? null, parsed.status ?? null, parsed.weeklyCapacityHours ?? null]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: parsed.status === "deactivated" ? "member.deactivated" : "member.updated",
      entityType: "organisation_member",
      entityId: parsed.userId,
      previousState: prev.rows[0],
      newState: updated.rows[0],
    });

    return ok(updated.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}
