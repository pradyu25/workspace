import { fail, handleApiError, ok } from "@/lib/api/response";
import { calendarEventSchema } from "@/lib/api/schemas";
import {
  isProjectAccessible,
  requireAnyOrgPermission,
  requireOrgPermission,
  resolveOrgIdFromRequest,
} from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId");
    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const baseParams: unknown[] = [session.organisationId, session.userId, isPrivileged, session.role];
    let projectFilter = "";
    let projectIdSelfFilter = "";
    if (projectId) {
      baseParams.push(projectId);
      projectFilter = `and e.project_id = $${baseParams.length}`;
      projectIdSelfFilter = `and p.id = $${baseParams.length}`;
    }

    const visibilityClause = `(
      p.id is null or $3::boolean
      or p.owner_id = $2 or p.manager_id = $2
      or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $2)
      or (p.visibility = 'organisation' and $4 <> 'external_guest')
    )`;

    const [eventsRes, milestonesRes, deadlinesRes] = await Promise.all([
      query(
        `select e.id, e.project_id, e.title, e.description, e.event_type, e.starts_at, e.ends_at, e.timezone, e.agenda, e.notes
         from calendar_events e
         left join projects p on p.id = e.project_id
         where e.organisation_id = $1 ${projectFilter} and ${visibilityClause}
         order by e.starts_at asc limit 300`,
        baseParams
      ),
      query(
        `select e.id, e.project_id, e.title, e.due_date, e.completed_at
         from milestones e
         left join projects p on p.id = e.project_id
         where e.organisation_id = $1 ${projectFilter} and ${visibilityClause}
         order by e.due_date asc limit 200`,
        baseParams
      ),
      query(
        `select p.id, p.name as title, p.due_date, p.status, p.completed_at
         from projects p
         where p.organization_id = $1 and p.due_date is not null and p.archived_at is null
           ${projectIdSelfFilter}
           and (
             $3::boolean
             or p.owner_id = $2 or p.manager_id = $2
             or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $2)
             or (p.visibility = 'organisation' and $4 <> 'external_guest')
           )
         order by p.due_date asc limit 200`,
        baseParams
      ),
    ]);

    return ok({
      events: eventsRes.rows,
      milestones: milestonesRes.rows,
      projectDeadlines: deadlinesRes.rows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAnyOrgPermission(
      ["tasks.create", "projects.edit", "deadlines.manage"],
      resolveOrgIdFromRequest(request)
    );
    const parsed = calendarEventSchema.parse(await request.json());

    if (new Date(parsed.endsAt).getTime() <= new Date(parsed.startsAt).getTime()) {
      return fail("Event end time must be after start time", 400);
    }

    if (parsed.projectId) {
      const accessible = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!accessible) return fail("Project not found or access denied", 404);
    }

    const res = await query(
      `insert into calendar_events (
        organisation_id, project_id, title, description, event_type,
        starts_at, ends_at, timezone, agenda, notes, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.title,
        parsed.description ?? null,
        parsed.eventType,
        parsed.startsAt,
        parsed.endsAt,
        parsed.timezone,
        parsed.agenda ?? null,
        parsed.notes ?? null,
        session.userId,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
