export const PERMISSIONS = [
  "org.read",
  "org.manage",
  "members.read",
  "members.invite",
  "members.manage",
  "roles.manage",
  "projects.create",
  "projects.read",
  "projects.edit",
  "projects.archive",
  "projects.delete",
  "tasks.create",
  "tasks.edit",
  "tasks.assign",
  "tasks.delete",
  "deadlines.manage",
  "approvals.submit",
  "approvals.decide",
  "approvals.manage",
  "files.read",
  "files.upload",
  "files.download",
  "files.share",
  "files.delete",
  "channels.read",
  "channels.manage",
  "messages.send",
  "documents.edit",
  "reports.read",
  "data.export",
  "automations.manage",
  "admin.access",
  "security.logs",
  "privacy.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const BUILT_IN_ROLES = [
  "owner",
  "super_admin",
  "executive",
  "department_manager",
  "project_manager",
  "team_lead",
  "team_member",
  "reviewer",
  "external_guest",
  "read_only",
] as const;

export type BuiltInRole = (typeof BUILT_IN_ROLES)[number];

export const ROLE_LABELS: Record<BuiltInRole, string> = {
  owner: "Organisation Owner",
  super_admin: "Super Administrator",
  executive: "Executive",
  department_manager: "Department Manager",
  project_manager: "Project Manager",
  team_lead: "Team Lead",
  team_member: "Team Member",
  reviewer: "Reviewer",
  external_guest: "External Guest",
  read_only: "Read-only Member",
};

export const ROLE_RANK: Record<BuiltInRole, number> = {
  owner: 100,
  super_admin: 90,
  executive: 80,
  department_manager: 70,
  project_manager: 60,
  team_lead: 50,
  team_member: 40,
  reviewer: 30,
  read_only: 20,
  external_guest: 10,
};

export function getRoleRank(role: string): number {
  return role in ROLE_RANK ? ROLE_RANK[role as BuiltInRole] : 0;
}

export function canAssignRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === "owner") return true;
  if (targetRole === "owner" || targetRole === "super_admin") return false;
  return getRoleRank(actorRole) > getRoleRank(targetRole);
}

export const ROLE_PERMISSIONS: Record<BuiltInRole, ReadonlySet<Permission>> = {
  owner: new Set(PERMISSIONS),
  super_admin: new Set(PERMISSIONS),
  executive: new Set<Permission>([
    "org.read",
    "members.read",
    "projects.create",
    "projects.read",
    "projects.edit",
    "approvals.submit",
    "approvals.decide",
    "files.read",
    "files.download",
    "channels.read",
    "messages.send",
    "reports.read",
    "data.export",
    "security.logs",
  ]),
  department_manager: new Set<Permission>([
    "org.read",
    "members.read",
    "members.invite",
    "projects.create",
    "projects.read",
    "projects.edit",
    "projects.archive",
    "tasks.create",
    "tasks.edit",
    "tasks.assign",
    "deadlines.manage",
    "approvals.submit",
    "approvals.decide",
    "files.read",
    "files.upload",
    "files.download",
    "files.share",
    "channels.read",
    "channels.manage",
    "messages.send",
    "documents.edit",
    "reports.read",
    "data.export",
  ]),
  project_manager: new Set<Permission>([
    "org.read",
    "members.read",
    "projects.create",
    "projects.read",
    "projects.edit",
    "projects.archive",
    "tasks.create",
    "tasks.edit",
    "tasks.assign",
    "tasks.delete",
    "deadlines.manage",
    "approvals.submit",
    "approvals.decide",
    "files.read",
    "files.upload",
    "files.download",
    "files.share",
    "channels.read",
    "channels.manage",
    "messages.send",
    "documents.edit",
    "reports.read",
    "automations.manage",
  ]),
  team_lead: new Set<Permission>([
    "org.read",
    "members.read",
    "projects.read",
    "tasks.create",
    "tasks.edit",
    "tasks.assign",
    "approvals.submit",
    "approvals.decide",
    "files.read",
    "files.upload",
    "files.download",
    "channels.read",
    "messages.send",
    "documents.edit",
    "reports.read",
  ]),
  team_member: new Set<Permission>([
    "org.read",
    "members.read",
    "projects.read",
    "tasks.create",
    "tasks.edit",
    "approvals.submit",
    "files.read",
    "files.upload",
    "files.download",
    "channels.read",
    "messages.send",
    "documents.edit",
  ]),
  reviewer: new Set<Permission>([
    "org.read",
    "members.read",
    "projects.read",
    "approvals.decide",
    "files.read",
    "files.download",
    "channels.read",
    "messages.send",
    "reports.read",
  ]),
  external_guest: new Set<Permission>([
    "projects.read",
    "files.read",
    "files.download",
    "channels.read",
    "messages.send",
  ]),
  read_only: new Set<Permission>([
    "org.read",
    "members.read",
    "projects.read",
    "files.read",
    "channels.read",
    "reports.read",
  ]),
};

export interface AuthzContext {
  userId: string;
  organisationId: string;
  memberStatus: "active" | "invited" | "suspended" | "deactivated";
  role: string;
  customPermissions?: Iterable<Permission>;
}

export function getEffectivePermissions(ctx: AuthzContext): Set<Permission> {
  if (ctx.memberStatus !== "active") {
    return new Set();
  }
  const base =
    ctx.role in ROLE_PERMISSIONS
      ? new Set(ROLE_PERMISSIONS[ctx.role as BuiltInRole])
      : new Set<Permission>();
  if (ctx.customPermissions) {
    for (const perm of ctx.customPermissions) {
      base.add(perm);
    }
  }
  return base;
}

export function hasPermission(ctx: AuthzContext, permission: Permission): boolean {
  return getEffectivePermissions(ctx).has(permission);
}

export function canAccessPrivateChannel(params: {
  ctx: AuthzContext;
  channelOrgId: string;
  channelKind: "public" | "private" | "project" | "department" | "announcement" | "dm" | "group";
  isChannelMember: boolean;
  isProjectMember?: boolean;
  projectVisibility?: "private" | "team" | "department" | "organisation";
  isDepartmentMember?: boolean;
}): boolean {
  if (params.ctx.memberStatus !== "active") return false;
  if (params.ctx.organisationId !== params.channelOrgId) return false;

  // Private DMs, groups, and private channels are strictly member-only.
  // Administrators NEVER gain access solely by role.
  if (
    params.channelKind === "dm" ||
    params.channelKind === "group" ||
    params.channelKind === "private"
  ) {
    return params.isChannelMember;
  }

  if (params.channelKind === "public" || params.channelKind === "announcement") {
    return params.ctx.role !== "external_guest" || params.isChannelMember;
  }

  if (params.channelKind === "project") {
    if (params.isChannelMember || params.isProjectMember) return true;
    return params.projectVisibility === "organisation" && params.ctx.role !== "external_guest";
  }

  if (params.channelKind === "department") {
    return Boolean(params.isDepartmentMember);
  }

  return false;
}

export function canAccessProject(params: {
  ctx: AuthzContext;
  projectOrgId: string;
  visibility: "private" | "team" | "department" | "organisation";
  isProjectMember: boolean;
  ownerId: string | null;
  managerId: string | null;
}): boolean {
  if (params.ctx.memberStatus !== "active") return false;
  if (params.ctx.organisationId !== params.projectOrgId) return false;
  if (params.ownerId === params.ctx.userId || params.managerId === params.ctx.userId) return true;
  if (params.isProjectMember) return true;
  if (params.ctx.role === "owner" || params.ctx.role === "super_admin") return true;
  if (params.ctx.role === "external_guest") return false;
  return params.visibility === "organisation";
}
