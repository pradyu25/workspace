import { fail, handleApiError, ok } from "@/lib/api/response";
import { teamUpdateSchema } from "@/lib/api/schemas";
import { requireAnyOrgPermission, requireOrgPermission } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; teamId: string }> }
) {
  try {
    const { id, teamId } = await context.params;
    const session = await requireOrgPermission("org.read", id);

    const res = await query(
      `select t.id, t.organisation_id, t.department_id, d.name as department_name,
              t.name, t.description, t.lead_user_id, t.created_at, t.updated_at,
              coalesce(
                (
                  select json_agg(
                    json_build_object(
                      'user_id', tm.user_id,
                      'display_name', p.display_name,
                      'email', p.email
                    )
                    order by p.display_name asc nulls last
                  )
                  from team_memberships tm
                  join profiles p on p.id = tm.user_id
                  where tm.team_id = t.id
                ),
                '[]'::json
              ) as members
       from teams t
       left join departments d on d.id = t.department_id
       where t.organisation_id = $1 and t.id = $2`,
      [session.organisationId, teamId]
    );

    if (!res.rows[0]) return fail("Team not found", 404);
    return ok(res.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; teamId: string }> }
) {
  try {
    const { id, teamId } = await context.params;
    const session = await requireAnyOrgPermission(
      ["org.manage", "members.manage", "members.invite"],
      id
    );
    const parsed = teamUpdateSchema.parse(await request.json());

    const updated = await withTransaction(async (client) => {
      const existing = await client.query(
        `select * from teams where id = $1 and organisation_id = $2 for update`,
        [teamId, session.organisationId]
      );
      if (!existing.rows[0]) return null;

      const rowRes = await client.query(
        `update teams set
           name = coalesce($3, name),
           description = case when $4::boolean then $5 else description end,
           department_id = case when $6::boolean then $7 else department_id end,
           lead_user_id = case when $8::boolean then $9 else lead_user_id end
         where id = $1 and organisation_id = $2
         returning *`,
        [
          teamId,
          session.organisationId,
          parsed.name ?? null,
          parsed.description !== undefined,
          parsed.description ?? null,
          parsed.departmentId !== undefined,
          parsed.departmentId ?? null,
          parsed.leadUserId !== undefined,
          parsed.leadUserId ?? null,
        ]
      );

      if (parsed.memberIds !== undefined) {
        await client.query(
          `delete from team_memberships where team_id = $1 and organisation_id = $2`,
          [teamId, session.organisationId]
        );
        const uniqueMemberIds = Array.from(new Set(parsed.memberIds));
        if (uniqueMemberIds.length > 0) {
          const validMembers = await client.query<{ user_id: string }>(
            `select user_id from organisation_members
             where organisation_id = $1 and status = 'active' and user_id = any($2::uuid[])`,
            [session.organisationId, uniqueMemberIds]
          );
          for (const member of validMembers.rows) {
            await client.query(
              `insert into team_memberships (organisation_id, team_id, user_id)
               values ($1, $2, $3) on conflict do nothing`,
              [session.organisationId, teamId, member.user_id]
            );
          }
        }
      }

      return rowRes.rows[0];
    });

    if (!updated) return fail("Team not found", 404);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "team.updated",
      entityType: "team",
      entityId: teamId,
      newState: { name: updated.name },
    });

    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; teamId: string }> }
) {
  try {
    const { id, teamId } = await context.params;
    const session = await requireAnyOrgPermission(["org.manage", "members.manage"], id);

    const res = await query(
      `delete from teams where id = $1 and organisation_id = $2 returning id, name`,
      [teamId, session.organisationId]
    );
    if (!res.rows[0]) return fail("Team not found", 404);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "team.deleted",
      entityType: "team",
      entityId: teamId,
      previousState: res.rows[0],
    });

    return ok({ deleted: true, id: teamId });
  } catch (error) {
    return handleApiError(error);
  }
}
