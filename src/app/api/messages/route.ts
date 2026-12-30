import { fail, handleApiError, ok, parsePagination } from "@/lib/api/response";
import { messageSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { getChannelAccess } from "@/lib/repositories/channels";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const channelId = url.searchParams.get("channelId");
    if (!channelId) return fail("channelId is required", 400);

    const access = await getChannelAccess(session, channelId);
    if (!access?.canRead) return fail("Access to this channel is forbidden", 403);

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

    const access = await getChannelAccess(session, parsed.channelId);
    if (!access?.canRead) return fail("Access to this channel is forbidden", 403);
    if (access.channel.is_archived) return fail("This channel is archived and read-only", 409);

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
