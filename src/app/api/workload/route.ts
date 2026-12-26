import { handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const [membersRes, allocRes, hoursRes] = await Promise.all([
      query(
        `select om.user_id, om.role, om.weekly_capacity_hours, p.display_name, p.email
         from organisation_members om
         join profiles p on p.id = om.user_id
         where om.organisation_id = $1 and om.status = 'active'
         order by p.display_name asc`,
        [session.organisationId]
      ),
      query(
        `select wa.user_id, wa.project_id, pr.name as project_name, wa.week_start, wa.allocated_hours
         from workload_allocations wa
         join projects pr on pr.id = wa.project_id
         where wa.organisation_id = $1
         order by wa.week_start desc limit 200`,
        [session.organisationId]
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
