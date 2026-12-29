import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireAnyOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const patchEventSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().max(4000).nullable().optional(),
  eventType: z.enum(["meeting", "deadline", "milestone", "holiday", "personal"]).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  timezone: z.string().min(1).max(64).optional(),
  agenda: z.string().max(4000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireAnyOrgPermission(
      ["tasks.create", "projects.edit", "deadlines.manage"],
      resolveOrgIdFromRequest(request)
    );
    const parsed = patchEventSchema.parse(await request.json());

    const existingRes = await query<{
      starts_at: string;
      ends_at: string;
      created_by: string | null;
      project_id: string | null;
    }>(
      `select starts_at, ends_at, created_by, project_id from calendar_events
       where id = $1 and organisation_id = $2`,
      [id, session.organisationId]
    );
    const existing = existingRes.rows[0];
    if (!existing) return fail("Calendar event not found", 404);

    const nextStart = parsed.startsAt ? new Date(parsed.startsAt).getTime() : new Date(existing.starts_at).getTime();
    const nextEnd = parsed.endsAt ? new Date(parsed.endsAt).getTime() : new Date(existing.ends_at).getTime();
    if (nextEnd <= nextStart) {
      return fail("Event end time must be after start time", 400);
    }

    const updated = await query(
      `update calendar_events set
         title = coalesce($3, title),
         description = case when $4::boolean then $5 else description end,
         event_type = coalesce($6, event_type),
         starts_at = coalesce($7::timestamptz, starts_at),
         ends_at = coalesce($8::timestamptz, ends_at),
         timezone = coalesce($9, timezone),
         agenda = case when $10::boolean then $11 else agenda end,
         notes = case when $12::boolean then $13 else notes end
       where id = $1 and organisation_id = $2
       returning *`,
      [
        id,
        session.organisationId,
        parsed.title ?? null,
        parsed.description !== undefined,
        parsed.description ?? null,
        parsed.eventType ?? null,
        parsed.startsAt ?? null,
        parsed.endsAt ?? null,
        parsed.timezone ?? null,
        parsed.agenda !== undefined,
        parsed.agenda ?? null,
        parsed.notes !== undefined,
        parsed.notes ?? null,
      ]
    );
    return ok(updated.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireAnyOrgPermission(
      ["tasks.create", "projects.edit", "deadlines.manage"],
      resolveOrgIdFromRequest(request)
    );
    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const res = await query(
      `delete from calendar_events
       where id = $1 and organisation_id = $2
         and ($3::boolean or created_by = $4)
       returning id`,
      [id, session.organisationId, isPrivileged, session.userId]
    );
    if (!res.rows[0]) return fail("Calendar event not found or access denied", 404);
    return ok({ id: res.rows[0].id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
