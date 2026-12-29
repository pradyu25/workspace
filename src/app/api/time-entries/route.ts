import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createTimeEntrySchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid().nullable().optional(),
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().nullable().optional(),
  durationMinutes: z.number().int().min(0).max(1440).optional(),
  note: z.string().trim().max(500).optional(),
  isManual: z.boolean().default(false),
  isBillable: z.boolean().default(true),
});

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") ?? "mine";
    const canSeeAll =
      scope === "org" &&
      (session.role === "owner" ||
        session.role === "super_admin" ||
        session.role === "executive" ||
        session.role === "department_manager" ||
        session.role === "project_manager");

    const params: unknown[] = [session.organisationId];
    const filters = ["te.organisation_id = $1"];
    if (!canSeeAll) {
      params.push(session.userId);
      filters.push(`te.user_id = $${params.length}`);
    }

    const [entriesRes, activeRes] = await Promise.all([
      query(
        `select te.id, te.project_id, te.task_id, te.user_id, te.started_at, te.ended_at,
                te.duration_minutes, te.note, te.is_manual,
                coalesce(te.is_billable, true) as is_billable,
                p.name as project_name,
                t.title as task_title,
                pr.display_name as user_name
         from time_entries te
         join projects p on p.id = te.project_id
         left join tasks t on t.id = te.task_id
         join profiles pr on pr.id = te.user_id
         where ${filters.join(" and ")}
         order by te.started_at desc
         limit 200`,
        params
      ),
      query(
        `select te.id, te.project_id, te.task_id, te.started_at, te.note,
                coalesce(te.is_billable, true) as is_billable,
                p.name as project_name, t.title as task_title
         from time_entries te
         join projects p on p.id = te.project_id
         left join tasks t on t.id = te.task_id
         where te.organisation_id = $1 and te.user_id = $2 and te.ended_at is null
         order by te.started_at desc limit 1`,
        [session.organisationId, session.userId]
      ),
    ]);

    const entries = entriesRes.rows;
    const totalMinutes = entries.reduce((sum, e) => sum + Number(e.duration_minutes ?? 0), 0);
    const billableMinutes = entries
      .filter((e) => e.is_billable)
      .reduce((sum, e) => sum + Number(e.duration_minutes ?? 0), 0);

    return ok({
      entries,
      activeTimer: activeRes.rows[0] ?? null,
      summary: {
        totalMinutes,
        billableMinutes,
        nonBillableMinutes: totalMinutes - billableMinutes,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("tasks.edit", resolveOrgIdFromRequest(request));
    const parsed = createTimeEntrySchema.parse(await request.json());

    const okProject = await isProjectAccessible({
      organisationId: session.organisationId,
      projectId: parsed.projectId,
      userId: session.userId,
      role: session.role,
    });
    if (!okProject) return fail("Project not found or access denied", 404);

    if (parsed.taskId) {
      const okTask = await assertResourceInOrg("tasks", parsed.taskId, session.organisationId);
      if (!okTask) return fail("Task not found in active organisation", 404);
    }

    // Stop any currently running timer for this user when starting a new live timer
    if (!parsed.isManual && !parsed.endedAt) {
      await query(
        `update time_entries
         set ended_at = now(),
             duration_minutes = greatest(1, round(extract(epoch from (now() - started_at)) / 60)::int),
             updated_at = now()
         where organisation_id = $1 and user_id = $2 and ended_at is null`,
        [session.organisationId, session.userId]
      );
    }

    const startedAt = parsed.startedAt ?? new Date().toISOString();
    const endedAt = parsed.isManual
      ? parsed.endedAt ?? new Date(new Date(startedAt).getTime() + (parsed.durationMinutes ?? 0) * 60_000).toISOString()
      : parsed.endedAt ?? null;
    const durationMinutes =
      parsed.durationMinutes ??
      (endedAt
        ? Math.max(0, Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000))
        : 0);

    const res = await query(
      `insert into time_entries (
        organisation_id, project_id, task_id, user_id, started_at, ended_at,
        duration_minutes, note, is_manual, is_billable
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      returning *`,
      [
        session.organisationId,
        parsed.projectId,
        parsed.taskId ?? null,
        session.userId,
        startedAt,
        endedAt,
        durationMinutes,
        parsed.note ?? null,
        parsed.isManual,
        parsed.isBillable,
      ]
    );

    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
