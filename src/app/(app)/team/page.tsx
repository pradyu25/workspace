"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Ban, Check, ClipboardPlus, Copy, MailPlus, Plus, Trash2, UserCog, Users } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonGrid,
  Textarea,
} from "@/components/ui/primitives";
import { BUILT_IN_ROLES, ROLE_LABELS } from "@/lib/auth/permissions";
import { useToast } from "@/components/providers";

interface InviteRow {
  id: string;
  email: string;
  role_key: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

interface MemberRow {
  user_id: string;
  role: string;
  status: string;
  weekly_capacity_hours: number;
  display_name: string | null;
  email: string | null;
  job_title: string | null;
}

interface DepartmentRow {
  id: string;
  name: string;
}

interface TeamMemberSummary {
  user_id: string;
  display_name: string | null;
  email: string | null;
}

interface TeamRow {
  id: string;
  name: string;
  description: string | null;
  department_id: string | null;
  department_name: string | null;
  lead_user_id: string | null;
  lead_name: string | null;
  members: TeamMemberSummary[];
  open_task_count: number;
}

interface ProjectOption {
  id: string;
  name: string;
}

type TeamTab = "teams" | "members" | "invitations";

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export default function TeamPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<TeamTab>("teams");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create Team modal
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");
  const [teamDepartmentId, setTeamDepartmentId] = useState("");
  const [teamLeadId, setTeamLeadId] = useState("");
  const [teamMemberIds, setTeamMemberIds] = useState<string[]>([]);
  const [submittingTeam, setSubmittingTeam] = useState(false);

  // Manage Team Members modal
  const [editingTeam, setEditingTeam] = useState<TeamRow | null>(null);
  const [editLeadId, setEditLeadId] = useState("");
  const [editMemberIds, setEditMemberIds] = useState<string[]>([]);

  // Delete Team confirmation
  const [deletingTeam, setDeletingTeam] = useState<TeamRow | null>(null);

  // Quick Assign Daily Task modal
  const [taskModalTeam, setTaskModalTeam] = useState<TeamRow | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskScope, setTaskScope] = useState<"independent" | "project">("independent");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskPriority, setTaskPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [taskDueDate, setTaskDueDate] = useState(todayIsoDate());
  const [taskIsDaily, setTaskIsDaily] = useState(true);
  const [taskAssigneeIds, setTaskAssigneeIds] = useState<string[]>([]);
  const [submittingTask, setSubmittingTask] = useState(false);

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState("team_member");
  const [generatedUrl, setGeneratedUrl] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);

  // Edit Member modal
  const [editingMember, setEditingMember] = useState<MemberRow | null>(null);
  const [memberDisplayName, setMemberDisplayName] = useState("");
  const [memberJobTitle, setMemberJobTitle] = useState("");
  const [memberRole, setMemberRole] = useState("team_member");
  const [memberStatus, setMemberStatus] = useState<"active" | "suspended" | "deactivated">("active");
  const [memberCapacity, setMemberCapacity] = useState("40");
  const [savingMember, setSavingMember] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const meRes = await fetch("/api/auth/me");
      const meBody = await meRes.json();
      if (!meRes.ok) {
        throw new Error(meBody.error ?? "Unable to load organisation context");
      }
      const activeOrgId = meBody.data?.activeOrganisationId as string | null;
      setOrgId(activeOrgId);

      if (!activeOrgId) {
        setTeams([]);
        setMembers([]);
        setDepartments([]);
        setInvites([]);
        setError("No active organisation found for your account.");
        return;
      }

      const [teamsRes, membersRes, invitesRes, projectsRes] = await Promise.all([
        fetch(`/api/organisations/${activeOrgId}/teams`),
        fetch(`/api/organisations/${activeOrgId}/members`),
        fetch("/api/invitations"),
        fetch("/api/projects"),
      ]);

      const [teamsBody, membersBody, invitesBody, projectsBody] = await Promise.all([
        teamsRes.json(),
        membersRes.json(),
        invitesRes.json(),
        projectsRes.json(),
      ]);

      if (!teamsRes.ok) {
        throw new Error(teamsBody.error ?? "Unable to load teams");
      }
      setTeams(teamsBody.data ?? []);

      if (membersRes.ok) {
        setMembers(membersBody.data?.members ?? []);
        setDepartments(membersBody.data?.departments ?? []);
      }
      if (invitesRes.ok) {
        setInvites(invitesBody.data ?? []);
      }
      if (projectsRes.ok) {
        setProjects(projectsBody.data ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load team workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meRes = await fetch("/api/auth/me");
        const meBody = await meRes.json();
        if (!active) return;
        if (!meRes.ok) {
          throw new Error(meBody.error ?? "Unable to load organisation context");
        }
        const activeOrgId = meBody.data?.activeOrganisationId as string | null;
        setOrgId(activeOrgId);

        if (!activeOrgId) {
          setTeams([]);
          setMembers([]);
          setDepartments([]);
          setInvites([]);
          setError("No active organisation found for your account.");
          return;
        }

        const [teamsRes, membersRes, invitesRes, projectsRes] = await Promise.all([
          fetch(`/api/organisations/${activeOrgId}/teams`),
          fetch(`/api/organisations/${activeOrgId}/members`),
          fetch("/api/invitations"),
          fetch("/api/projects"),
        ]);

        const [teamsBody, membersBody, invitesBody, projectsBody] = await Promise.all([
          teamsRes.json(),
          membersRes.json(),
          invitesRes.json(),
          projectsRes.json(),
        ]);
        if (!active) return;

        if (!teamsRes.ok) {
          throw new Error(teamsBody.error ?? "Unable to load teams");
        }
        setTeams(teamsBody.data ?? []);

        if (membersRes.ok) {
          setMembers(membersBody.data?.members ?? []);
          setDepartments(membersBody.data?.departments ?? []);
        }
        if (invitesRes.ok) {
          setInvites(invitesBody.data ?? []);
        }
        if (projectsRes.ok) {
          setProjects(projectsBody.data ?? []);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load team workspace");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function toggleSelection(list: string[], id: string, setter: (next: string[]) => void) {
    if (list.includes(id)) setter(list.filter((item) => item !== id));
    else setter([...list, id]);
  }

  async function createTeam(e: FormEvent) {
    e.preventDefault();
    if (!orgId) return;
    setSubmittingTeam(true);
    try {
      const res = await fetch(`/api/organisations/${orgId}/teams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: teamName,
          description: teamDescription || undefined,
          departmentId: teamDepartmentId || null,
          leadUserId: teamLeadId || null,
          memberIds: teamMemberIds,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Could not create team", body.error ?? "Permission denied or invalid details", "error");
        return;
      }
      notify("Team created", teamName, "success");
      setTeamName("");
      setTeamDescription("");
      setTeamDepartmentId("");
      setTeamLeadId("");
      setTeamMemberIds([]);
      setTeamModalOpen(false);
      void loadAll();
    } finally {
      setSubmittingTeam(false);
    }
  }

  function openEditMembers(team: TeamRow) {
    setEditingTeam(team);
    setEditLeadId(team.lead_user_id ?? "");
    setEditMemberIds((team.members ?? []).map((m) => m.user_id));
  }

  async function saveTeamMembers(e: FormEvent) {
    e.preventDefault();
    if (!orgId || !editingTeam) return;
    const res = await fetch(`/api/organisations/${orgId}/teams/${editingTeam.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadUserId: editLeadId || null,
        memberIds: editMemberIds,
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      notify("Update failed", body.error ?? "Could not update team members", "error");
      return;
    }
    notify("Team updated", editingTeam.name, "success");
    setEditingTeam(null);
    void loadAll();
  }

  async function confirmDeleteTeam() {
    if (!orgId || !deletingTeam) return;
    const res = await fetch(`/api/organisations/${orgId}/teams/${deletingTeam.id}`, {
      method: "DELETE",
    });
    const body = await res.json();
    if (!res.ok) {
      notify("Delete failed", body.error ?? "Could not delete team", "error");
    } else {
      notify("Team deleted", deletingTeam.name, "success");
      void loadAll();
    }
    setDeletingTeam(null);
  }

  function openAssignTask(team: TeamRow) {
    setTaskModalTeam(team);
    setTaskTitle("");
    setTaskDescription("");
    setTaskScope("independent");
    setTaskProjectId(projects[0]?.id ?? "");
    setTaskPriority("medium");
    setTaskDueDate(todayIsoDate());
    setTaskIsDaily(true);
    setTaskAssigneeIds((team.members ?? []).map((m) => m.user_id));
  }

  async function submitTeamTask(e: FormEvent) {
    e.preventDefault();
    if (!taskModalTeam) return;
    if (taskScope === "project" && !taskProjectId) {
      notify("Select a project", "Choose a project or switch to Independent task.", "error");
      return;
    }
    setSubmittingTask(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          description: taskDescription || undefined,
          projectId: taskScope === "project" ? taskProjectId : null,
          teamId: taskModalTeam.id,
          isDaily: taskIsDaily,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          assigneeIds: taskAssigneeIds,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Task assignment failed", body.error ?? "Error creating task", "error");
        return;
      }
      notify(
        taskIsDaily ? "Daily task assigned" : "Task assigned",
        `${taskTitle} → ${taskModalTeam.name}`,
        "success"
      );
      setTaskModalTeam(null);
      void loadAll();
    } finally {
      setSubmittingTask(false);
    }
  }

  async function inviteMember(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, roleKey }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Invitation failed", body.error, "error");
    setGeneratedUrl(body.data.inviteUrl);
    setCopiedInvite(false);
    notify("Single-use invite link generated", email, "success");
    setEmail("");
    void loadAll();
  }

  async function copyInviteUrl() {
    if (!generatedUrl) return;
    try {
      await navigator.clipboard.writeText(generatedUrl);
      setCopiedInvite(true);
      notify("Invite link copied", "Share it with your colleague before it expires.", "success");
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      notify("Copy failed", "Select the link manually and press Ctrl/Cmd+C.", "error");
    }
  }

  async function revokeInvite(inv: InviteRow) {
    if (revokingInviteId) return;
    setRevokingInviteId(inv.id);
    try {
      const res = await fetch(`/api/invitations?id=${encodeURIComponent(inv.id)}`, {
        method: "DELETE",
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Could not revoke invitation", body.error ?? "Permission denied", "error");
        return;
      }
      notify("Invitation revoked", inv.email, "success");
      void loadAll();
    } finally {
      setRevokingInviteId(null);
    }
  }

  function openEditMember(m: MemberRow) {
    setEditingMember(m);
    setMemberDisplayName(m.display_name ?? "");
    setMemberJobTitle(m.job_title ?? "");
    setMemberRole(m.role);
    setMemberStatus(
      m.status === "suspended" || m.status === "deactivated" ? m.status : "active"
    );
    setMemberCapacity(String(m.weekly_capacity_hours ?? 40));
  }

  async function saveMember(e: FormEvent) {
    e.preventDefault();
    if (!orgId || !editingMember || savingMember) return;
    if (memberDisplayName.trim() && memberDisplayName.trim().length < 2) {
      notify("Invalid name", "Display name must be at least 2 characters.", "error");
      return;
    }
    const cap = Number(memberCapacity);
    if (!Number.isFinite(cap) || cap < 0 || cap > 80) {
      notify("Invalid capacity", "Weekly capacity must be between 0 and 80 hours.", "error");
      return;
    }
    setSavingMember(true);
    try {
      const res = await fetch(`/api/organisations/${orgId}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editingMember.user_id,
          displayName: memberDisplayName.trim() || undefined,
          jobTitle: memberJobTitle.trim() || null,
          role: memberRole,
          status: memberStatus,
          weeklyCapacityHours: cap,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Member update failed", body.error ?? "Permission denied", "error");
        return;
      }
      notify("Member updated", memberDisplayName.trim() || editingMember.display_name || editingMember.email || "Member", "success");
      setEditingMember(null);
      window.dispatchEvent(new Event("peerup-me-updated"));
      void loadAll();
    } finally {
      setSavingMember(false);
    }
  }

  const activeMembers = members.filter((m) => m.status === "active");

  return (
    <div>
      <PageHeader
        eyebrow="Peerup Collective"
        title="Teams & Members"
        description="Create teams, manage memberships, assign daily project or independent tasks, and invite colleagues."
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setGeneratedUrl("");
                setInviteOpen(true);
              }}
            >
              <MailPlus className="h-3.5 w-3.5" />
              Invite member
            </Button>
            <Button size="sm" onClick={() => setTeamModalOpen(true)} disabled={!orgId}>
              <Plus className="h-3.5 w-3.5" />
              Create team
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      <div
        role="tablist"
        aria-label="Team management tabs"
        className="mb-5 flex gap-2 border-b border-[var(--border-default)] pb-2"
      >
        {(
          [
            ["teams", `Teams (${teams.length})`],
            ["members", `Members (${members.length})`],
            ["invitations", `Invitations (${invites.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === key
                ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : tab === "teams" ? (
        teams.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="No teams created yet"
              description="Group your Peerup Collective members into teams to assign daily project-related and independent tasks."
              action={
                <Button onClick={() => setTeamModalOpen(true)} disabled={!orgId}>
                  <Plus className="h-4 w-4" />
                  Create your first team
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {teams.map((team) => (
              <Card key={team.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-[var(--text-main)]">
                      {team.name}
                    </h2>
                    {team.department_name && (
                      <p className="mt-0.5 text-xs text-[var(--text-subtle)]">
                        {team.department_name}
                      </p>
                    )}
                  </div>
                  <Badge tone="primary">{team.open_task_count ?? 0} open tasks</Badge>
                </div>

                {team.description && (
                  <p className="mt-2 line-clamp-2 text-sm text-[var(--text-muted)]">
                    {team.description}
                  </p>
                )}

                <div className="mt-4 space-y-1.5 text-xs text-[var(--text-muted)]">
                  <p>
                    <span className="font-medium text-[var(--text-main)]">Lead:</span>{" "}
                    {team.lead_name || "Unassigned"}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(team.members ?? []).length === 0 ? (
                      <span className="text-[var(--text-subtle)]">No members assigned yet</span>
                    ) : (
                      (team.members ?? []).slice(0, 6).map((m) => (
                        <Badge key={m.user_id} tone="neutral">
                          {m.display_name || m.email || "Member"}
                        </Badge>
                      ))
                    )}
                    {(team.members ?? []).length > 6 && (
                      <Badge tone="neutral">+{team.members.length - 6} more</Badge>
                    )}
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] pt-4 mt-5">
                  <Button size="sm" onClick={() => openAssignTask(team)}>
                    <ClipboardPlus className="h-3.5 w-3.5" />
                    Assign task
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openEditMembers(team)}>
                    <UserCog className="h-3.5 w-3.5" />
                    Members
                  </Button>
                  <Link
                    href={`/my-work?teamId=${team.id}`}
                    className="ml-auto text-xs font-medium text-[var(--primary-ink)] hover:underline"
                  >
                    View tasks
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeletingTeam(team)}
                    aria-label={`Delete team ${team.name}`}
                    className="rounded-lg p-1.5 text-[var(--text-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : tab === "members" ? (
        <Card className="overflow-x-auto">
          {members.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="No members loaded"
              description="Active members in your organisation will appear here once connected."
            />
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Teams</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const memberTeams = teams.filter((t) =>
                    (t.members ?? []).some((tm) => tm.user_id === m.user_id)
                  );
                  return (
                    <tr
                      key={m.user_id}
                      className="border-b border-[var(--border-default)] last:border-0"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--text-main)]">
                          {m.display_name || "Unnamed member"}
                        </p>
                        <p className="text-xs text-[var(--text-subtle)]">{m.email ?? m.user_id}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {ROLE_LABELS[m.role as keyof typeof ROLE_LABELS] ?? m.role}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {memberTeams.length === 0 ? (
                            <span className="text-xs text-[var(--text-subtle)]">—</span>
                          ) : (
                            memberTeams.map((t) => (
                              <Badge key={t.id} tone="primary">
                                {t.name}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {m.weekly_capacity_hours}h / wk
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={m.status === "active" ? "success" : "warning"}>
                          {m.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditMember(m)}
                          aria-label={`Edit ${m.display_name || m.email || "member"}`}
                        >
                          <UserCog className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          {invites.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="No pending invitations"
              description="Invite colleagues with a single-use link scoped to your organisation and assigned role."
            />
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((inv) => {
                  const status = inv.revoked_at
                    ? "Revoked"
                    : inv.accepted_at
                    ? "Accepted"
                    : "Pending";
                  return (
                    <tr
                      key={inv.id}
                      className="border-b border-[var(--border-default)] last:border-0"
                    >
                      <td className="px-4 py-3 font-medium">{inv.email}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {ROLE_LABELS[inv.role_key as keyof typeof ROLE_LABELS] ?? inv.role_key}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-subtle)]">
                        {new Date(inv.expires_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            status === "Accepted"
                              ? "success"
                              : status === "Revoked"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {status === "Pending" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={revokingInviteId === inv.id}
                            onClick={() => void revokeInvite(inv)}
                            className="text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            {revokingInviteId === inv.id ? "Revoking..." : "Revoke"}
                          </Button>
                        ) : (
                          <span className="text-xs text-[var(--text-subtle)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* Create Team Modal */}
      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title="Create team"
        description="Organise members into a team for daily tasks and project coordination."
      >
        <form onSubmit={createTeam} className="space-y-4">
          <div>
            <label htmlFor="team-name" className="block text-sm font-medium">
              Team name
            </label>
            <Input
              id="team-name"
              required
              minLength={2}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Growth & Outreach"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="team-desc" className="block text-sm font-medium">
              Description
            </label>
            <Textarea
              id="team-desc"
              rows={2}
              value={teamDescription}
              onChange={(e) => setTeamDescription(e.target.value)}
              placeholder="Responsibilities and daily focus..."
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="team-dept" className="block text-sm font-medium">
                Department (optional)
              </label>
              <Select
                id="team-dept"
                value={teamDepartmentId}
                onChange={(e) => setTeamDepartmentId(e.target.value)}
                className="mt-1"
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="team-lead" className="block text-sm font-medium">
                Team lead (optional)
              </label>
              <Select
                id="team-lead"
                value={teamLeadId}
                onChange={(e) => setTeamLeadId(e.target.value)}
                className="mt-1"
              >
                <option value="">Unassigned</option>
                {activeMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.display_name || m.email || m.user_id}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {activeMembers.length > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-medium">Add members</p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-default)] p-2.5">
                {activeMembers.map((m) => (
                  <label key={m.user_id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={teamMemberIds.includes(m.user_id)}
                      onChange={() =>
                        toggleSelection(teamMemberIds, m.user_id, setTeamMemberIds)
                      }
                      className="h-4 w-4 rounded"
                    />
                    <span className="truncate">{m.display_name || m.email}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTeamModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingTeam}>
              {submittingTeam ? "Creating..." : "Create team"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Team Members Modal */}
      <Modal
        open={Boolean(editingTeam)}
        onClose={() => setEditingTeam(null)}
        title={`Manage ${editingTeam?.name ?? "team"}`}
        description="Update the team lead and membership roster."
      >
        <form onSubmit={saveTeamMembers} className="space-y-4">
          <div>
            <label htmlFor="edit-lead" className="block text-sm font-medium">
              Team lead
            </label>
            <Select
              id="edit-lead"
              value={editLeadId}
              onChange={(e) => setEditLeadId(e.target.value)}
              className="mt-1"
            >
              <option value="">Unassigned</option>
              {activeMembers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name || m.email || m.user_id}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Team members</p>
            <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-default)] p-2.5">
              {activeMembers.map((m) => (
                <label key={m.user_id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={editMemberIds.includes(m.user_id)}
                    onChange={() =>
                      toggleSelection(editMemberIds, m.user_id, setEditMemberIds)
                    }
                    className="h-4 w-4 rounded"
                  />
                  <span className="truncate">{m.display_name || m.email}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingTeam(null)}>
              Cancel
            </Button>
            <Button type="submit">Save members</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Daily Task Modal */}
      <Modal
        open={Boolean(taskModalTeam)}
        onClose={() => setTaskModalTeam(null)}
        title={`Assign task to ${taskModalTeam?.name ?? "team"}`}
        description="Assign either a project-related task or a standalone independent task."
      >
        <form onSubmit={submitTeamTask} className="space-y-4">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={taskScope === "independent" ? "primary" : "secondary"}
              onClick={() => setTaskScope("independent")}
            >
              Independent task
            </Button>
            <Button
              size="sm"
              variant={taskScope === "project" ? "primary" : "secondary"}
              onClick={() => setTaskScope("project")}
            >
              Project-related task
            </Button>
          </div>

          {taskScope === "project" && (
            <div>
              <label htmlFor="tt-project" className="block text-sm font-medium">
                Project
              </label>
              <Select
                id="tt-project"
                required
                value={taskProjectId}
                onChange={(e) => setTaskProjectId(e.target.value)}
                className="mt-1"
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label htmlFor="tt-title" className="block text-sm font-medium">
              Task title
            </label>
            <Input
              id="tt-title"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Review daily stand-up blockers"
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="tt-desc" className="block text-sm font-medium">
              Notes (optional)
            </label>
            <Textarea
              id="tt-desc"
              rows={2}
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-priority" className="block text-sm font-medium">
                Priority
              </label>
              <Select
                id="tt-priority"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}
                className="mt-1"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label htmlFor="tt-due" className="block text-sm font-medium">
                Due date
              </label>
              <Input
                id="tt-due"
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={taskIsDaily}
              onChange={(e) => setTaskIsDaily(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <span>Mark as daily task</span>
          </label>

          {activeMembers.length > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-medium">Assignees</p>
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-default)] p-2.5">
                {activeMembers.map((m) => (
                  <label key={m.user_id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={taskAssigneeIds.includes(m.user_id)}
                      onChange={() =>
                        toggleSelection(taskAssigneeIds, m.user_id, setTaskAssigneeIds)
                      }
                      className="h-4 w-4 rounded"
                    />
                    <span className="truncate">{m.display_name || m.email}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTaskModalTeam(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingTask}>
              {submittingTask ? "Assigning..." : "Assign task"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Team Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingTeam)}
        title={`Delete ${deletingTeam?.name ?? "team"}?`}
        description="Members will remain in the organisation, and tasks previously linked to this team will stay intact without a team label."
        confirmLabel="Delete team"
        danger
        onCancel={() => setDeletingTeam(null)}
        onConfirm={confirmDeleteTeam}
      />

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setGeneratedUrl("");
          setCopiedInvite(false);
        }}
        title="Invite member"
      >
        {generatedUrl ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-muted)]">
              Share this single-use expiring link with the invited user:
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={generatedUrl} onFocus={(e) => e.currentTarget.select()} />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void copyInviteUrl()}
                className="shrink-0"
              >
                {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedInvite ? "Copied" : "Copy link"}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setInviteOpen(false);
                  setGeneratedUrl("");
                  setCopiedInvite(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={inviteMember} className="space-y-4">
            <div>
              <label htmlFor="inv-email" className="block text-sm font-medium">
                Invited email
              </label>
              <Input
                id="inv-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="inv-role" className="block text-sm font-medium">
                Role
              </label>
              <Select
                id="inv-role"
                value={roleKey}
                onChange={(e) => setRoleKey(e.target.value)}
                className="mt-1"
              >
                {BUILT_IN_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setInviteOpen(false);
                  setGeneratedUrl("");
                  setCopiedInvite(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit">Generate invite link</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={`Edit ${editingMember?.display_name || editingMember?.email || "member"}`}
        description="Update display name, job title, role, membership status, and weekly capacity hours."
      >
        <form onSubmit={saveMember} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="member-display-name" className="block text-sm font-medium">
                Display name
              </label>
              <Input
                id="member-display-name"
                value={memberDisplayName}
                onChange={(e) => setMemberDisplayName(e.target.value)}
                placeholder="Member full name"
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="member-job-title" className="block text-sm font-medium">
                Job title
              </label>
              <Input
                id="member-job-title"
                value={memberJobTitle}
                onChange={(e) => setMemberJobTitle(e.target.value)}
                placeholder="e.g. Designer"
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <label htmlFor="member-role" className="block text-sm font-medium">
              Role
            </label>
            <Select
              id="member-role"
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value)}
              className="mt-1"
            >
              {BUILT_IN_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="member-status" className="block text-sm font-medium">
                Status
              </label>
              <Select
                id="member-status"
                value={memberStatus}
                onChange={(e) =>
                  setMemberStatus(e.target.value as "active" | "suspended" | "deactivated")
                }
                className="mt-1"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </Select>
            </div>
            <div>
              <label htmlFor="member-capacity" className="block text-sm font-medium">
                Weekly capacity (hours)
              </label>
              <Input
                id="member-capacity"
                type="number"
                min={0}
                max={80}
                step={0.5}
                value={memberCapacity}
                onChange={(e) => setMemberCapacity(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingMember(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingMember}>
              {savingMember ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
