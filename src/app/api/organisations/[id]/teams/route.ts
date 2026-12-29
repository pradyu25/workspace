import { handleApiError, ok } from "@/lib/api/response";
import { teamSchema } from "@/lib/api/schemas";
import { requireAnyOrgPermission, requireOrgPermission } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("org.read", id);

    const res = await query(
      `select t.id, t.organisation_id, t.department_id, d.name as department_name,
              t.name, t.description, t.lead_user_id, lead.display_name as lead_name,
              lead.email as lead_email, t.created_at, t.updated_at,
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
              ) as members,
              (
                select count(*)::int
                from tasks tk
                where tk.team_id = t.id and tk.status not in ('done', 'cancelled')
              ) as open_task_count
       from teams t
       left join departments d on d.id = t.department_id
       left join profiles lead on lead.id = t.lead_user_id
       where t.organisation_id = $1
       order by t.name asc`,
      [session.organisationId]
    );

    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireAnyOrgPermission(
      ["org.manage", "members.manage", "members.invite"],
      id
    );
    const parsed = teamSchema.parse(await request.json());

    const uniqueMemberIds = Array.from(
      new Set([
        ...parsed.memberIds,
        ...(parsed.leadUserId ? [parsed.leadUserId] : []),
      ])
    );

    const created = await withTransaction(async (client) => {
      const teamRes = await client.query(
        `insert into teams (organisation_id, department_id, name, description, lead_user_id)
         values ($1, $2, $3, $4, $5)
         returning id, organisation_id, department_id, name, description, lead_user_id, created_at, updated_at`,
        [
          session.organisationId,
          parsed.departmentId ?? null,
          parsed.name,
          parsed.description ?? null,
          parsed.leadUserId ?? null,
        ]
      );
      const team = teamRes.rows[0];

      if (uniqueMemberIds.length > 0) {
        const validMembers = await client.query<{ user_id: string }>(
          `select user_id from organisation_members
           where organisation_id = $1 and status = 'active' and user_id = any($2::uuid[])`,
          [session.organisationId, uniqueMemberIds]
        );
        for (const row of validMembers.rows) {
          await client.query(
            `insert into team_memberships (organisation_id, team_id, user_id)
             values ($1, $2, $3) on conflict do nothing`,
            [session.organisationId, team.id, row.user_id]
          );
        }
      }

      return team;
    });

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "team.created",
      entityType: "team",
      entityId: created.id,
      newState: { name: created.name, memberCount: uniqueMemberIds.length },
    });

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
