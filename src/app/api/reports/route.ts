import { handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { evaluateDeadline } from "@/lib/domain/deadlines";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("reports.read", resolveOrgIdFromRequest(request));
    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const canViewAudit =
      isPrivileged ||
      session.role === "executive" ||
      session.customPermissions.includes("security.logs");

    const [projectsRes, tasksRes, approvalsRes, orgRes, auditRes] = await Promise.all([
      query(
        `select id, name, status, due_date, original_due_date, completed_at, progress_percent
         from projects p
         where p.organization_id = $1 and p.archived_at is null
           and (
             $3::boolean
             or p.owner_id = $2 or p.manager_id = $2
             or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $2)
             or (p.visibility = 'organisation' and $4 <> 'external_guest')
           )`,
        [session.organisationId, session.userId, isPrivileged, session.role]
      ),
      query(
        `select t.id, t.status, t.due_date, t.completed_at, t.estimated_hours, t.actual_hours, t.blocked_reason
         from tasks t left join projects p on p.id = t.project_id
         where coalesce(t.organisation_id, p.organization_id) = $1
           and (
             p.id is null
             or (
               p.archived_at is null and (
                 $3::boolean
                 or p.owner_id = $2 or p.manager_id = $2
                 or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $2)
                 or (p.visibility = 'organisation' and $4 <> 'external_guest')
               )
             )
           )`,
        [session.organisationId, session.userId, isPrivileged, session.role]
      ),
      query(
        `select status, count(*)::int as count from approval_requests
         where organisation_id = $1 group by status`,
        [session.organisationId]
      ),
      query(
        `select storage_quota_bytes, storage_used_bytes, member_quota from organisations where id = $1`,
        [session.organisationId]
      ),
      canViewAudit
        ? query(
            `select id, action, entity_type, outcome, created_at from audit_events
             where organisation_id = $1 order by created_at desc limit 10`,
            [session.organisationId]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const scheduleBreakdown: Record<string, number> = {
      on_track: 0,
      upcoming: 0,
      due_today: 0,
      at_risk: 0,
      overdue: 0,
      blocked: 0,
      completed_on_time: 0,
      completed_late: 0,
    };

    for (const p of projectsRes.rows) {
      const result = evaluateDeadline({
        dueDate: p.due_date,
        originalDueDate: p.original_due_date,
        completedAt: p.completed_at,
        timezone: session.timezone,
        progressPercent: Number(p.progress_percent ?? 0),
      });
      scheduleBreakdown[result.health] = (scheduleBreakdown[result.health] ?? 0) + 1;
    }

    const totalTasks = tasksRes.rows.filter((t) => t.status !== "cancelled").length;
    const completedTasks = tasksRes.rows.filter((t) => t.status === "done").length;
    const plannedHours = tasksRes.rows.reduce((sum, t) => sum + Number(t.estimated_hours ?? 0), 0);
    const actualHours = tasksRes.rows.reduce((sum, t) => sum + Number(t.actual_hours ?? 0), 0);

    return ok({
      summary: {
        totalProjects: projectsRes.rows.length,
        activeProjects: projectsRes.rows.filter((p) => p.status === "active").length,
        completedProjects: projectsRes.rows.filter((p) => p.status === "completed").length,
        overdueProjects: scheduleBreakdown.overdue,
        atRiskProjects: scheduleBreakdown.at_risk,
        totalTasks,
        completedTasks,
        pendingApprovals: approvalsRes.rows.find((r) => r.status === "pending")?.count ?? 0,
        plannedHours,
        actualHours,
        storage: orgRes.rows[0] ?? null,
      },
      scheduleBreakdown,
      recentActivity: auditRes.rows,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
