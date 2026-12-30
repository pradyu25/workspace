import { fail, handleApiError, ok } from "@/lib/api/response";
import { channelSchema } from "@/lib/api/schemas";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const includeArchived = new URL(request.url).searchParams.get("includeArchived") === "true";

    // Strict DM/group/private channel filter: never exposes private channels to admins by role alone
    const result = await query(
      `select c.id, c.organisation_id, c.project_id, c.department_id, c.kind, c.name, c.description,
              c.is_archived, c.created_at,
              (select count(*)::int from channel_memberships cm where cm.channel_id = c.id) as member_count,
              exists (select 1 from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2) as is_member,
              (select cm.role from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2 limit 1) as my_role
       from channels c
       where c.organisation_id = $1
         and ($4::boolean or c.is_archived = false)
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
      [session.organisationId, session.userId, session.role, includeArchived]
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

    if (parsed.projectId) {
      const accessible = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!accessible) return fail("Project not found or access denied", 404);
    }

    const uniqueMembers = Array.from(new Set([session.userId, ...parsed.memberIds]));
    const memberCheck = await query<{ user_id: string }>(
      `select user_id from organisation_members
       where organisation_id = $1 and user_id = any($2::uuid[]) and status = 'active'`,
      [session.organisationId, uniqueMembers]
    );
    const validIds = new Set(memberCheck.rows.map((r) => r.user_id));
    if (uniqueMembers.some((id) => !validIds.has(id))) {
      return fail("All channel members must be active members of this organisation", 400);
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
      const roles = uniqueMembers.map((id) => (id === session.userId ? "owner" : "member"));

      await client.query(
        `insert into channel_memberships (organisation_id, channel_id, user_id, role)
         select $1, $2, u.user_id, u.role
         from unnest($3::uuid[], $4::text[]) as u(user_id, role)
         on conflict (channel_id, user_id) do nothing`,
        [session.organisationId, channel.id, uniqueMembers, roles]
      );

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "channel.created",
          entityType: "channel",
          entityId: channel.id,
          correlationId: request.headers.get("x-request-id"),
          newState: { kind: channel.kind, name: channel.name, memberCount: uniqueMembers.length },
        },
        client
      );

      return { ...channel, member_count: uniqueMembers.length, is_member: true, my_role: "owner" };
    });

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
