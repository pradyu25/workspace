import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";
import { getChannelAccess } from "@/lib/repositories/channels";

const updateChannelSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  kind: z.enum(["public", "private", "announcement", "group"]).optional(),
  isArchived: z.boolean().optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("channels.read", resolveOrgIdFromRequest(request));
    const access = await getChannelAccess(session, id);
    if (!access) return fail("Channel not found", 404);
    if (!access.canRead) return fail("Access to this channel is forbidden", 403);

    const membersRes = await query(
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

    return ok({
      channel: {
        id: access.channel.id,
        name: access.channel.name,
        description: access.channel.description,
        kind: access.channel.kind,
        is_archived: access.channel.is_archived,
        project_id: access.channel.project_id,
        department_id: access.channel.department_id,
        created_at: access.channel.created_at,
      },
      isMember: access.isMember,
      myRole: access.memberRole,
      canManage: access.canManage,
      canManageMembers: access.canManageMembers,
      members: membersRes.rows,
    });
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
    if (access.channel.kind === "dm") return fail("Direct message channels cannot be edited", 400);
    if (!access.canManage) return fail("You do not have permission to manage this channel", 403);

    const parsed = updateChannelSchema.parse(await request.json());

    const updated = await withTransaction(async (client) => {
      const res = await client.query(
        `update channels set
           name = coalesce($3, name),
           description = case when $4::boolean then $5 else description end,
           kind = coalesce($6::channel_kind, kind),
           is_archived = coalesce($7, is_archived),
           updated_at = now()
         where id = $1 and organisation_id = $2
         returning id, name, description, kind, is_archived, updated_at`,
        [
          id,
          session.organisationId,
          parsed.name ?? null,
          parsed.description !== undefined,
          parsed.description ?? null,
          parsed.kind ?? null,
          parsed.isArchived ?? null,
        ]
      );

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: "channel.updated",
          entityType: "channel",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          previousState: {
            name: access.channel.name,
            kind: access.channel.kind,
            is_archived: access.channel.is_archived,
          },
          newState: res.rows[0],
        },
        client
      );
      return res.rows[0];
    });

    return ok(updated);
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
    if (access.channel.kind === "dm") return fail("Direct message channels cannot be deleted", 400);
    if (!access.canManage) return fail("You do not have permission to archive this channel", 403);

    const permanent = new URL(request.url).searchParams.get("permanent") === "true";

    await withTransaction(async (client) => {
      if (permanent) {
        if (session.role !== "owner" && access.memberRole !== "owner") {
          throw new Error("forbidden_permanent_delete");
        }
        await client.query(`delete from channels where id = $1 and organisation_id = $2`, [
          id,
          session.organisationId,
        ]);
      } else {
        await client.query(
          `update channels set is_archived = true, updated_at = now() where id = $1 and organisation_id = $2`,
          [id, session.organisationId]
        );
      }

      await recordAuditEvent(
        {
          organisationId: session.organisationId,
          actorId: session.userId,
          action: permanent ? "channel.deleted" : "channel.archived",
          entityType: "channel",
          entityId: id,
          correlationId: request.headers.get("x-request-id"),
          previousState: { name: access.channel.name, kind: access.channel.kind },
        },
        client
      );
    });

    return ok({ id, archived: !permanent, deleted: permanent });
  } catch (error) {
    if (error instanceof Error && error.message === "forbidden_permanent_delete") {
      return fail("Only a channel owner or organisation owner can permanently delete a channel", 403);
    }
    return handleApiError(error);
  }
}
