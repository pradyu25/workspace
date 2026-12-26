import { fail, handleApiError, ok } from "@/lib/api/response";
import { channelSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    // Strict DM/group/private channel filter: never exposes private channels to admins by role alone
    const result = await query(
      `select c.id, c.organisation_id, c.project_id, c.department_id, c.kind, c.name, c.description,
              c.is_archived, c.created_at
       from channels c
       where c.organisation_id = $1
         and (
           (c.kind in ('dm', 'group', 'private') and exists (
             select 1 from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2
           ))
           or (c.kind in ('public', 'announcement') and $3 <> 'external_guest')
           or (c.kind = 'project' and (
             exists (select 1 from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2)
             or exists (select 1 from project_members pm where pm.project_id = c.project_id and pm.user_id = $2)
           ))
           or (c.kind = 'department' and exists (
             select 1 from department_memberships dm where dm.department_id = c.department_id and dm.user_id = $2
           ))
         )
       order by c.updated_at desc`,
      [session.organisationId, session.userId, session.role]
    );
    return ok(result.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("channels.manage", resolveOrgIdFromRequest(request));
    const parsed = channelSchema.parse(await request.json());

    if (parsed.kind !== "dm" && !parsed.name) {
      return fail("Channel name is required", 400);
    }

    const created = await withTransaction(async (client) => {
      const chRes = await client.query(
        `insert into channels (organisation_id, project_id, department_id, kind, name, description, created_by)
         values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [
          session.organisationId,
          parsed.projectId ?? null,
          parsed.departmentId ?? null,
          parsed.kind,
          parsed.name ?? null,
          parsed.description ?? null,
          session.userId,
        ]
      );
      const channel = chRes.rows[0];
      const uniqueMembers = Array.from(new Set([session.userId, ...parsed.memberIds]));
      for (const userId of uniqueMembers) {
        await client.query(
          `insert into channel_memberships (organisation_id, channel_id, user_id, role)
           values ($1,$2,$3,$4) on conflict do nothing`,
          [session.organisationId, channel.id, userId, userId === session.userId ? "owner" : "member"]
        );
      }
      return channel;
    });

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
