import { canAccessPrivateChannel, hasPermission, type AuthzContext } from "@/lib/auth/permissions";
import { query } from "@/lib/db";

export interface ChannelAccessRow {
  id: string;
  organisation_id: string;
  project_id: string | null;
  department_id: string | null;
  kind: "public" | "private" | "project" | "department" | "dm" | "group" | "announcement";
  name: string | null;
  description: string | null;
  is_archived: boolean;
  created_by: string | null;
  created_at: string;
  is_channel_member: boolean;
  member_role: string | null;
  is_project_member: boolean;
  is_department_member: boolean;
  project_visibility: "private" | "team" | "department" | "organisation" | null;
}

export interface ChannelAccessResult {
  channel: ChannelAccessRow;
  canRead: boolean;
  isMember: boolean;
  memberRole: string | null;
  canManage: boolean;
  canManageMembers: boolean;
}

export async function getChannelAccess(
  session: {
    userId: string;
    organisationId: string;
    role: string;
    memberStatus: AuthzContext["memberStatus"] | null;
    customPermissions?: AuthzContext["customPermissions"];
  },
  channelId: string
): Promise<ChannelAccessResult | null> {
  const res = await query<ChannelAccessRow>(
    `select c.id, c.organisation_id, c.project_id, c.department_id, c.kind, c.name, c.description,
            c.is_archived, c.created_by, c.created_at,
            exists (select 1 from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2) as is_channel_member,
            (select cm.role from channel_memberships cm where cm.channel_id = c.id and cm.user_id = $2 limit 1) as member_role,
            exists (select 1 from project_members pm where pm.project_id = c.project_id and pm.user_id = $2) as is_project_member,
            exists (select 1 from department_memberships dm where dm.department_id = c.department_id and dm.user_id = $2) as is_department_member,
            p.visibility as project_visibility
     from channels c
     left join projects p on p.id = c.project_id
     where c.id = $1 and c.organisation_id = $3`,
    [channelId, session.userId, session.organisationId]
  );

  const channel = res.rows[0];
  if (!channel) return null;

  const ctx: AuthzContext = {
    userId: session.userId,
    organisationId: session.organisationId,
    memberStatus: session.memberStatus ?? "active",
    role: session.role,
    customPermissions: session.customPermissions,
  };

  const canRead = canAccessPrivateChannel({
    ctx,
    channelOrgId: channel.organisation_id,
    channelKind: channel.kind,
    isChannelMember: Boolean(channel.is_channel_member),
    isProjectMember: Boolean(channel.is_project_member),
    projectVisibility: channel.project_visibility ?? undefined,
    isDepartmentMember: Boolean(channel.is_department_member),
  });

  const isMember = Boolean(channel.is_channel_member);
  const memberRole = channel.member_role ?? null;
  const isChannelOwner = isMember && memberRole === "owner";
  const hasOrgChannelManage = hasPermission(ctx, "channels.manage");
  const isPrivateLike = channel.kind === "dm" || channel.kind === "group" || channel.kind === "private";

  // Strict segregation: even org admins cannot manage private/group/DM channels they do not belong to.
  const canManage =
    channel.kind !== "dm" &&
    (isChannelOwner || (!isPrivateLike && hasOrgChannelManage) || (isPrivateLike && isMember && hasOrgChannelManage));

  const canManageMembers = channel.kind !== "dm" && canManage;

  return {
    channel,
    canRead,
    isMember,
    memberRole,
    canManage,
    canManageMembers,
  };
}
