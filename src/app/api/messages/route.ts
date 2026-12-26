import { fail, handleApiError, ok, parsePagination } from "@/lib/api/response";
import { messageSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { canAccessPrivateChannel } from "@/lib/auth/permissions";

async function checkChannelAccess(session: { userId: string; organisationId: string; role: string; memberStatus: "active" | "invited" | "suspended" | "deactivated" | null }, channelId: string) {
  const res = await query(
    `select c.id, c.organisation_id, c.kind, c.project_id,
            exists (select 1 from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2) as is_channel_member,
            exists (select 1 from project_members pm where pm.project_id = c.project_id and pm.user_id = $2) as is_project_member,
            exists (select 1 from department_memberships dm where dm.department_id = c.department_id and dm.user_id = $2) as is_department_member,
            p.visibility as project_visibility
     from channels c
     left join projects p on p.id = c.project_id
     where c.id = $1`,
    [channelId, session.userId]
  );
  const ch = res.rows[0];
  if (!ch) return false;
  return canAccessPrivateChannel({
    ctx: {
      userId: session.userId,
      organisationId: session.organisationId,
      memberStatus: session.memberStatus ?? "active",
      role: session.role,
    },
    channelOrgId: ch.organisation_id,
    channelKind: ch.kind,
    isChannelMember: Boolean(ch.is_channel_member),
    isProjectMember: Boolean(ch.is_project_member),
    projectVisibility: ch.project_visibility ?? undefined,
    isDepartmentMember: Boolean(ch.is_department_member),
  });
}

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const channelId = url.searchParams.get("channelId");
    if (!channelId) return fail("channelId is required", 400);

    const allowed = await checkChannelAccess(session, channelId);
    if (!allowed) return fail("Access to this channel is forbidden", 403);

    const { limit, offset } = parsePagination(request, 50, 200);
    const res = await query(
      `select m.id, m.channel_id, m.sender_id, p.display_name as sender_name,
              m.parent_message_id, m.body, m.mentions, m.linked_project_id, m.linked_task_id,
              m.is_pinned, m.edited_at, m.deleted_at, m.created_at
       from messages m
       join profiles p on p.id = m.sender_id
       where m.channel_id = $1 and m.organisation_id = $2 and m.deleted_at is null
       order by m.created_at asc
       limit $3 offset $4`,
      [channelId, session.organisationId, limit, offset]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("messages.send", resolveOrgIdFromRequest(request));
    const parsed = messageSchema.parse(await request.json());

    const allowed = await checkChannelAccess(session, parsed.channelId);
    if (!allowed) return fail("Access to this channel is forbidden", 403);

    const res = await query(
      `insert into messages (
        organisation_id, channel_id, sender_id, parent_message_id, client_message_id,
        body, mentions, linked_project_id, linked_task_id
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      on conflict (channel_id, sender_id, client_message_id)
      do update set body = messages.body
      returning *`,
      [
        session.organisationId,
        parsed.channelId,
        session.userId,
        parsed.parentMessageId ?? null,
        parsed.clientMessageId ?? crypto.randomUUID(),
        parsed.body,
        parsed.mentions,
        parsed.linkedProjectId ?? null,
        parsed.linkedTaskId ?? null,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
