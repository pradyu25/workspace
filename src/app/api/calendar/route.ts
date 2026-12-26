import { handleApiError, ok } from "@/lib/api/response";
import { calendarEventSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId");

    const params: unknown[] = [session.organisationId];
    let projectFilter = "";
    if (projectId) {
      params.push(projectId);
      projectFilter = `and project_id = $${params.length}`;
    }

    const [eventsRes, milestonesRes, deadlinesRes] = await Promise.all([
      query(
        `select id, project_id, title, description, event_type, starts_at, ends_at, timezone, agenda, notes
         from calendar_events where organisation_id = $1 ${projectFilter} order by starts_at asc limit 300`,
        params
      ),
      query(
        `select id, project_id, title, due_date, completed_at from milestones
         where organisation_id = $1 ${projectFilter} order by due_date asc limit 200`,
        params
      ),
      query(
        `select id, name as title, due_date, status, completed_at from projects
         where organization_id = $1 and due_date is not null and archived_at is null
         order by due_date asc limit 200`,
        [session.organisationId]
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
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const parsed = calendarEventSchema.parse(await request.json());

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
