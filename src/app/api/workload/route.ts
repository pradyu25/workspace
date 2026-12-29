import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("members.read", resolveOrgIdFromRequest(request));
    if (session.role === "external_guest") {
      return fail("External guests cannot access organisation workload data", 403);
    }
    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const [membersRes, allocRes, hoursRes] = await Promise.all([
      query(
        `select om.user_id, om.role, om.weekly_capacity_hours, p.display_name,
                case when $2::boolean then p.email else null end as email
         from organisation_members om
         join profiles p on p.id = om.user_id
         where om.organisation_id = $1 and om.status = 'active'
         order by p.display_name asc`,
        [session.organisationId, session.role !== "read_only"]
      ),
      query(
        `select wa.user_id, wa.project_id, pr.name as project_name, wa.week_start, wa.allocated_hours
         from workload_allocations wa
         join projects pr on pr.id = wa.project_id
         where wa.organisation_id = $1
           and (
             $3::boolean
             or pr.owner_id = $2 or pr.manager_id = $2
             or exists (select 1 from project_members pm where pm.project_id = pr.id and pm.user_id = $2)
             or pr.visibility = 'organisation'
           )
         order by wa.week_start desc limit 500`,
        [session.organisationId, session.userId, isPrivileged]
      ),
      query(
        `select user_id, coalesce(sum(duration_minutes), 0) as total_minutes
         from time_entries where organisation_id = $1
         group by user_id`,
        [session.organisationId]
      ),
    ]);

    return ok({
      members: membersRes.rows,
      allocations: allocRes.rows,
      loggedMinutesByUser: hoursRes.rows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
