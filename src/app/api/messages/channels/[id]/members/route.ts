import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { getChannelAccess } from "@/lib/repositories/channels";

const addMembersSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1).max(50),
  role: z.enum(["member", "owner"]).default("member"),
});

const patchMemberSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["member", "owner"]),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const access = await getChannelAccess(session, id);
    if (!access) return fail("Channel not found", 404);
    if (!access.canRead) return fail("Access to this channel is forbidden", 403);

    const res = await query(
      `select cm.user_id, cm.role, cm.muted, cm.joined_at,
              p.display_name, p.email, om.role as org_role
       from channel_memberships cm
       join profiles p on p.id = cm.user_id
       left join organisation_members om
         on om.organisation_id = cm.organisation_id and om.user_id = cm.user_id
       where cm.channel_id = $1 and cm.organisation_id = $2
       order by case when cm.role = 'owner' then 0 else 1 end, p.display_name asc nulls last`,
      [id, session.organisationId]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const access = await getChannelAccess(session, id);
    if (!access) return fail("Channel not found", 404);
    if (!access.canRead) return fail("Access to this channel is forbidden", 403);
    if (access.channel.kind === "dm") {
      return fail("Cannot add members to a direct message. Create a group channel instead.", 400);
    }
    if (!access.canManageMembers) {
      return fail("You do not have permission to add members to this channel", 403);
    }

    const parsed = addMembersSchema.parse(await request.json());
    const uniqueIds = Array.from(new Set(parsed.userIds));

    // Strict tenant check: only active members of this organisation can be added
    const activeCheck = await query<{ user_id: string }>(
      `select user_id from organisation_members
       where organisation_id = $1 and user_id = any($2::uuid[]) and status = 'active'`,
      [session.organisationId, uniqueIds]
    );
    const activeSet = new Set(activeCheck.rows.map((r) => r.user_id));
    if (uniqueIds.some((uid) => !activeSet.has(uid))) {
      return fail("All added users must be active members of this organisation", 400);
    }

    await withTransaction(async (client) => {
      const roles = uniqueIds.map(() => parsed.role);
      await client.query(
        `insert into channel_memberships (organisation_id, channel_id, user_id, role)
         select $1, $2, u.user_id, u.role
         from unnest($3::uuid[], $4::text[]) as u(user_id, role)
         on conflict (channel_id, user_id) do nothing`,
        [session.organisationId, id, uniqueIds, roles]
      );
      await client.query(`update channels set updated_at = now() where id = $1`, [id]);

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "channel.members_added",
          entityType: "channel",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          metadata: { addedUserIds: uniqueIds, role: parsed.role },
        },
        client
      );
    });

    return ok({ channelId: id, addedCount: uniqueIds.length }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const access = await getChannelAccess(session, id);
    if (!access) return fail("Channel not found", 404);
    if (!access.canRead) return fail("Access to this channel is forbidden", 403);
    if (access.channel.kind === "dm") return fail("Direct message roles cannot be modified", 400);
    if (!access.canManageMembers) {
      return fail("You do not have permission to update channel member roles", 403);
    }

    const parsed = patchMemberSchema.parse(await request.json());

    const result = await withTransaction(async (client) => {
      const existing = await client.query<{ role: string }>(
        `select role from channel_memberships
         where channel_id = $1 and organisation_id = $2 and user_id = $3 for update`,
        [id, session.organisationId, parsed.userId]
      );
      if (!existing.rows[0]) return { error: "Channel member not found", status: 404 as const };

      if (existing.rows[0].role === "owner" && parsed.role !== "owner") {
        const ownersRes = await client.query<{ count: number }>(
          `select count(*)::int as count from channel_memberships
           where channel_id = $1 and organisation_id = $2 and role = 'owner'`,
          [id, session.organisationId]
        );
        if ((ownersRes.rows[0]?.count ?? 0) <= 1) {
          return { error: "Channel must have at least one owner", status: 409 as const };
        }
      }

      const upd = await client.query(
        `update channel_memberships set role = $4
         where channel_id = $1 and organisation_id = $2 and user_id = $3
         returning user_id, role, joined_at`,
        [id, session.organisationId, parsed.userId, parsed.role]
      );
      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "channel.member_role_updated",
          entityType: "channel",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          metadata: { targetUserId: parsed.userId, role: parsed.role },
        },
        client
      );
      return { member: upd.rows[0] };
    });

    if ("error" in result) return fail(result.error ?? "Update failed", result.status);
    return ok(result.member);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const access = await getChannelAccess(session, id);
    if (!access) return fail("Channel not found", 404);
    if (!access.canRead) return fail("Access to this channel is forbidden", 403);
    if (access.channel.kind === "dm") return fail("Cannot remove members from a direct message", 400);

    const targetUserId = new URL(request.url).searchParams.get("userId") ?? session.userId;
    const isSelf = targetUserId === session.userId;
    if (!isSelf && !access.canManageMembers) {
      return fail("You do not have permission to remove members from this channel", 403);
    }

    const result = await withTransaction(async (client) => {
      const targetRes = await client.query<{ role: string }>(
        `select role from channel_memberships
         where channel_id = $1 and organisation_id = $2 and user_id = $3 for update`,
        [id, session.organisationId, targetUserId]
      );
      if (!targetRes.rows[0]) return { error: "Member is not in this channel", status: 404 as const };

      if (targetRes.rows[0].role === "owner") {
        const countsRes = await client.query<{ owners: number; total: number }>(
          `select
             count(*) filter (where role = 'owner')::int as owners,
             count(*)::int as total
           from channel_memberships
           where channel_id = $1 and organisation_id = $2`,
          [id, session.organisationId]
        );
        const { owners, total } = countsRes.rows[0] ?? { owners: 0, total: 0 };
        if (owners <= 1 && total > 1) {
          return {
            error: "Promote another member to owner before removing the last owner.",
            status: 409 as const,
          };
        }
      }

      await client.query(
        `delete from channel_memberships where channel_id = $1 and organisation_id = $2 and user_id = $3`,
        [id, session.organisationId, targetUserId]
      );

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: isSelf ? "channel.member_left" : "channel.member_removed",
          entityType: "channel",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          metadata: { removedUserId: targetUserId },
        },
        client
      );
      return { removed: true };
    });

    if ("error" in result) return fail(result.error ?? "Remove failed", result.status);
    return ok({ channelId: id, userId: targetUserId, removed: true });
  } catch (error) {
    return handleApiError(error);
  }
}
