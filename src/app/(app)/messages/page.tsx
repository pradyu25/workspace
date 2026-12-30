"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Archive,
  Hash,
  Lock,
  LogOut,
  Plus,
  Send,
  Settings2,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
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
  SlideOverDrawer,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { createClient } from "@/lib/supabase/client";

interface Channel {
  id: string;
  name: string | null;
  kind: "public" | "private" | "project" | "department" | "dm" | "group" | "announcement";
  description: string | null;
  is_archived?: boolean;
  member_count?: number;
  is_member?: boolean;
  my_role?: string | null;
}

interface ChannelMember {
  user_id: string;
  role: string;
  display_name: string | null;
  email: string | null;
  org_role?: string | null;
  joined_at: string;
}

interface OrgMember {
  user_id: string;
  display_name: string | null;
  email: string | null;
  role: string;
  status: string;
}

interface Message {
  id: string;
  sender_name: string | null;
  body: string;
  created_at: string;
}

interface ChannelDetail {
  channel: Channel;
  isMember: boolean;
  myRole: string | null;
  canManage: boolean;
  canManageMembers: boolean;
  members: ChannelMember[];
}

export default function MessagesPage() {
  const { notify } = useToast();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [activeChannelId, setActiveChannelId] = useState<string>("");
  const [activeDetail, setActiveDetail] = useState<ChannelDetail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  // Create channel modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newKind, setNewKind] = useState<"public" | "private" | "announcement" | "group">("public");
  const [newMemberIds, setNewMemberIds] = useState<string[]>([]);

  // Manage channel drawer
  const [manageOpen, setManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState<"members" | "settings">("members");
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [memberBusyId, setMemberBusyId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editKind, setEditKind] = useState<"public" | "private" | "announcement" | "group">("public");
  const [savingSettings, setSavingSettings] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadChannels() {
    setError("");
    try {
      const res = await fetch("/api/messages/channels");
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "Unable to load channels");
        return;
      }
      const list: Channel[] = body.data ?? [];
      setChannels(list);
      if (list[0]) {
        setActiveChannelId((prev) => (list.some((c) => c.id === prev) ? prev : list[0].id));
      } else {
        setActiveChannelId("");
        setActiveDetail(null);
      }
    } catch {
      setError("Unable to load channels");
    } finally {
      setLoadingChannels(false);
    }
  }

  async function loadChannelDetail(channelId: string) {
    if (!channelId) return;
    const res = await fetch(`/api/messages/channels/${encodeURIComponent(channelId)}`);
    if (!res.ok) return;
    const body = await res.json();
    const detail: ChannelDetail = body.data;
    setActiveDetail(detail);
    setEditName(detail.channel.name ?? "");
    setEditDescription(detail.channel.description ?? "");
    if (
      detail.channel.kind === "public" ||
      detail.channel.kind === "private" ||
      detail.channel.kind === "announcement" ||
      detail.channel.kind === "group"
    ) {
      setEditKind(detail.channel.kind);
    }
  }

  async function loadMessages(channelId: string) {
    if (!channelId) return;
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/messages?channelId=${encodeURIComponent(channelId)}`);
      const body = await res.json();
      if (!res.ok) {
        notify("Unable to load messages", body.error ?? "Please retry.", "error");
        return;
      }
      setMessages(body.data ?? []);
    } catch {
      notify("Unable to load messages", "Network error.", "error");
    } finally {
      setLoadingMessages(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/messages/channels"), fetch("/api/auth/me")])
      .then(async ([chRes, meRes]) => {
        const chBody = await chRes.json();
        if (!active) return;
        if (!chRes.ok) {
          setError(chBody.error ?? "Unable to load channels");
          return;
        }
        const list: Channel[] = chBody.data ?? [];
        setChannels(list);
        if (list[0]) setActiveChannelId((prev) => prev || list[0].id);

        if (meRes.ok) {
          const meBody = await meRes.json();
          const uid = meBody.data?.user?.id as string | undefined;
          const orgId = meBody.data?.activeOrganisationId as string | null;
          if (uid && active) setCurrentUserId(uid);
          if (orgId && active) {
            const memRes = await fetch(`/api/organisations/${orgId}/members`);
            if (memRes.ok && active) {
              const memBody = await memRes.json();
              setOrgMembers(
                (memBody.data?.members ?? []).filter((m: OrgMember) => m.status === "active")
              );
            }
          }
        }
      })
      .catch(() => {
        if (active) setError("Unable to load channels");
      })
      .finally(() => {
        if (active) setLoadingChannels(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activeChannelId) return;
    let active = true;

    Promise.all([
      fetch(`/api/messages?channelId=${encodeURIComponent(activeChannelId)}`),
      fetch(`/api/messages/channels/${encodeURIComponent(activeChannelId)}`),
    ])
      .then(async ([msgRes, detRes]) => {
        if (!active) return;
        if (msgRes.ok) {
          const msgBody = await msgRes.json();
          if (active) setMessages(msgBody.data ?? []);
        }
        if (detRes.ok) {
          const detBody = await detRes.json();
          if (active && detBody.data) {
            const detail: ChannelDetail = detBody.data;
            setActiveDetail(detail);
            setEditName(detail.channel.name ?? "");
            setEditDescription(detail.channel.description ?? "");
            if (
              detail.channel.kind === "public" ||
              detail.channel.kind === "private" ||
              detail.channel.kind === "announcement" ||
              detail.channel.kind === "group"
            ) {
              setEditKind(detail.channel.kind);
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return () => {
        active = false;
      };
    }
    const supabase = createClient();
    const channel = supabase
      .channel(`messages:${activeChannelId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `channel_id=eq.${activeChannelId}`,
        },
        () => {
          void loadMessages(activeChannelId);
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannelId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function toggleId(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  async function sendMessage(e?: FormEvent) {
    e?.preventDefault();
    if (!activeChannelId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: activeChannelId,
          body: draft.trim(),
          clientMessageId: crypto.randomUUID(),
        }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Message failed", body.error, "error");
      setDraft("");
      void loadMessages(activeChannelId);
    } finally {
      setSending(false);
    }
  }

  async function createChannel(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/messages/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          description: newDescription.trim() || undefined,
          kind: newKind,
          memberIds: newMemberIds,
        }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Channel creation failed", body.error, "error");
      setCreateOpen(false);
      setNewName("");
      setNewDescription("");
      setNewMemberIds([]);
      setNewKind("public");
      notify("Channel created", body.data?.name ?? "New channel ready", "success");
      await loadChannels();
      if (body.data?.id) setActiveChannelId(body.data.id);
    } finally {
      setCreating(false);
    }
  }

  async function addSelectedMembers() {
    if (!activeChannelId || selectedAddIds.length === 0 || addingMembers) return;
    setAddingMembers(true);
    try {
      const res = await fetch(`/api/messages/channels/${encodeURIComponent(activeChannelId)}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIds: selectedAddIds, role: "member" }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Could not add members", body.error, "error");
      setSelectedAddIds([]);
      notify("Members added", `${body.data?.addedCount ?? 1} member(s) added to channel.`, "success");
      await Promise.all([loadChannelDetail(activeChannelId), loadChannels()]);
    } finally {
      setAddingMembers(false);
    }
  }

  async function updateMemberRole(userId: string, nextRole: "owner" | "member") {
    if (!activeChannelId || memberBusyId) return;
    setMemberBusyId(userId);
    try {
      const res = await fetch(`/api/messages/channels/${encodeURIComponent(activeChannelId)}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Role update failed", body.error, "error");
      notify("Role updated", `Member is now a channel ${nextRole}.`, "success");
      await loadChannelDetail(activeChannelId);
    } finally {
      setMemberBusyId(null);
    }
  }

  async function removeMember(userId: string, label: string) {
    if (!activeChannelId || memberBusyId) return;
    setMemberBusyId(userId);
    try {
      const res = await fetch(
        `/api/messages/channels/${encodeURIComponent(activeChannelId)}/members?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const body = await res.json();
      if (!res.ok) return notify("Could not remove member", body.error, "error");
      const isSelf = userId === currentUserId;
      notify(isSelf ? "Left channel" : "Member removed", label, "success");
      if (isSelf) {
        setManageOpen(false);
        await loadChannels();
      } else {
        await Promise.all([loadChannelDetail(activeChannelId), loadChannels()]);
      }
    } finally {
      setMemberBusyId(null);
    }
  }

  async function saveChannelSettings(e: FormEvent) {
    e.preventDefault();
    if (!activeChannelId || savingSettings) return;
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/messages/channels/${encodeURIComponent(activeChannelId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || null,
          kind: editKind,
        }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Update failed", body.error, "error");
      notify("Channel updated", editName.trim(), "success");
      await Promise.all([loadChannelDetail(activeChannelId), loadChannels()]);
    } finally {
      setSavingSettings(false);
    }
  }

  async function archiveChannel() {
    if (!activeChannelId) return;
    const res = await fetch(`/api/messages/channels/${encodeURIComponent(activeChannelId)}`, {
      method: "DELETE",
    });
    const body = await res.json();
    if (!res.ok) return notify("Archive failed", body.error, "error");
    notify("Channel archived", activeChannel?.name ?? "Channel", "success");
    setArchiveConfirmOpen(false);
    setManageOpen(false);
    await loadChannels();
  }

  const activeChannel = channels.find((c) => c.id === activeChannelId);
  const channelLabel = (ch?: Channel) => {
    if (!ch) return "Select a channel";
    if (ch.name) return ch.name;
    if (ch.kind === "dm") return "Direct message";
    return ch.kind[0].toUpperCase() + ch.kind.slice(1);
  };

  const publicChannels = channels.filter(
    (c) => c.kind === "public" || c.kind === "announcement" || c.kind === "project" || c.kind === "department"
  );
  const privateChannels = channels.filter(
    (c) => c.kind === "private" || c.kind === "group" || c.kind === "dm"
  );

  const existingMemberIds = new Set((activeDetail?.members ?? []).map((m) => m.user_id));
  const availableToAdd = orgMembers.filter((m) => !existingMemberIds.has(m.user_id));

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Messages & Channels"
        description="Public, private, project, and direct-message channels with strict member-only segregation."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New channel
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={loadChannels} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_1fr]">
        <Card className="space-y-4 p-3">
          {loadingChannels ? (
            <div className="space-y-1.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-8 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              ))}
            </div>
          ) : channels.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">No accessible channels yet.</p>
          ) : (
            <>
              {publicChannels.length > 0 && (
                <div>
                  <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                    Organisation & Project
                  </p>
                  <div className="space-y-0.5">
                    {publicChannels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveChannelId(ch.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                          activeChannelId === ch.id
                            ? "bg-[var(--primary-soft)] font-medium text-[var(--primary-ink)]"
                            : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Hash className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{channelLabel(ch)}</span>
                        </span>
                        {ch.member_count !== undefined && (
                          <span className="font-mono text-[10px] text-[var(--text-subtle)]">
                            {ch.member_count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {privateChannels.length > 0 && (
                <div>
                  <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                    Private & Direct
                  </p>
                  <div className="space-y-0.5">
                    {privateChannels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveChannelId(ch.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                          activeChannelId === ch.id
                            ? "bg-[var(--primary-soft)] font-medium text-[var(--primary-ink)]"
                            : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{channelLabel(ch)}</span>
                        </span>
                        {ch.member_count !== undefined && (
                          <span className="font-mono text-[10px] text-[var(--text-subtle)]">
                            {ch.member_count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </Card>

        <Card className="flex h-[580px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="live-dot" />
              <h2 className="truncate text-sm font-semibold text-[var(--text-main)]">
                {channelLabel(activeChannel)}
              </h2>
              {activeChannel && (
                <Badge tone={activeChannel.kind === "private" || activeChannel.kind === "dm" ? "warning" : "neutral"}>
                  {activeChannel.kind === "private"
                    ? "Private"
                    : activeChannel.kind === "dm"
                    ? "Direct"
                    : activeChannel.kind}
                </Badge>
              )}
            </div>
            {activeChannel && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setManageTab("members");
                    setManageOpen(true);
                    void loadChannelDetail(activeChannel.id);
                  }}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{activeDetail?.members.length ?? activeChannel.member_count ?? 0}</span>
                </Button>
                {activeChannel.kind !== "dm" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setManageTab(activeDetail?.canManage ? "settings" : "members");
                      setManageOpen(true);
                      void loadChannelDetail(activeChannel.id);
                    }}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Manage
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {loadingMessages ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
                ))}
              </div>
            ) : messages.length === 0 ? (
              <EmptyState title="No messages yet" description="Start the conversation in this authorised channel." />
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/35 p-3.5"
                >
                  <div className="flex items-center justify-between text-xs text-[var(--text-subtle)]">
                    <span className="font-semibold text-[var(--text-main)]">{m.sender_name ?? "Member"}</span>
                    <span className="font-mono text-[10px] tabular-nums">
                      {new Date(m.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-main)]">
                    {m.body}
                  </p>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={sendMessage}
            className="flex items-end gap-2 border-t border-[var(--border-default)] bg-[var(--bg-subtle)]/25 p-3"
          >
            <Textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Write a message… (Enter to send, Shift+Enter for newline)"
              aria-label="Message body"
              disabled={!activeChannelId || sending}
              className="min-h-[44px] resize-none"
            />
            <Button type="submit" disabled={!activeChannelId || !draft.trim() || sending}>
              <Send className="h-4 w-4" />
              {sending ? "Sending" : "Send"}
            </Button>
          </form>
        </Card>
      </div>

      {/* Create Channel Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create channel"
        description="Configure visibility and optionally invite active organisation members right away."
      >
        <form onSubmit={createChannel} className="space-y-4">
          <div>
            <label htmlFor="ch-name" className="block text-xs font-medium">Channel name</label>
            <Input
              id="ch-name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. product-updates"
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="ch-desc" className="block text-xs font-medium">Description</label>
            <Input
              id="ch-desc"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="What is this channel for?"
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="ch-kind" className="block text-xs font-medium">Visibility</label>
            <Select
              id="ch-kind"
              value={newKind}
              onChange={(e) =>
                setNewKind(e.target.value as "public" | "private" | "announcement" | "group")
              }
              className="mt-1.5"
            >
              <option value="public">Public (organisation members)</option>
              <option value="private">Private (invited members only)</option>
              <option value="announcement">Announcement</option>
              <option value="group">Group conversation (invited only)</option>
            </Select>
          </div>
          {orgMembers.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium">Initial members</p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-default)] p-2.5">
                {orgMembers
                  .filter((m) => m.user_id !== currentUserId)
                  .map((m) => (
                    <label key={m.user_id} className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={newMemberIds.includes(m.user_id)}
                        onChange={() => toggleId(newMemberIds, m.user_id, setNewMemberIds)}
                        className="h-3.5 w-3.5 rounded"
                      />
                      <span className="truncate font-medium text-[var(--text-main)]">
                        {m.display_name || m.email}
                      </span>
                      <span className="ml-auto text-[10px] text-[var(--text-subtle)]">{m.role}</span>
                    </label>
                  ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create channel"}</Button>
          </div>
        </form>
      </Modal>

      {/* Channel Management Drawer */}
      <SlideOverDrawer
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title={`Manage ${channelLabel(activeChannel)}`}
        subtitle="View members, control access, and update channel settings."
      >
        <div className="mb-4 flex gap-2 border-b border-[var(--border-default)] pb-2">
          <Button
            size="sm"
            variant={manageTab === "members" ? "primary" : "ghost"}
            onClick={() => setManageTab("members")}
          >
            <Users className="h-3.5 w-3.5" />
            Members ({activeDetail?.members.length ?? 0})
          </Button>
          {activeDetail?.canManage && (
            <Button
              size="sm"
              variant={manageTab === "settings" ? "primary" : "ghost"}
              onClick={() => setManageTab("settings")}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Settings
            </Button>
          )}
        </div>

        {manageTab === "members" ? (
          <div className="space-y-5">
            {activeDetail?.canManageMembers && (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-main)]">
                  <UserPlus className="h-3.5 w-3.5" />
                  Add members
                </p>
                {availableToAdd.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    All active organisation members are already in this channel.
                  </p>
                ) : (
                  <>
                    <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-2">
                      {availableToAdd.map((m) => (
                        <label key={m.user_id} className="flex cursor-pointer items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={selectedAddIds.includes(m.user_id)}
                            onChange={() => toggleId(selectedAddIds, m.user_id, setSelectedAddIds)}
                            className="h-3.5 w-3.5 rounded"
                          />
                          <span className="truncate font-medium text-[var(--text-main)]">
                            {m.display_name || m.email}
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-2.5 flex justify-end">
                      <Button
                        size="sm"
                        disabled={selectedAddIds.length === 0 || addingMembers}
                        onClick={() => void addSelectedMembers()}
                      >
                        {addingMembers ? "Adding..." : `Add selected (${selectedAddIds.length})`}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                Current members
              </p>
              <ul className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)]">
                {(activeDetail?.members ?? []).map((m) => {
                  const isSelf = m.user_id === currentUserId;
                  const label = m.display_name || m.email || m.user_id;
                  return (
                    <li key={m.user_id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-main)]">
                          {label} {isSelf ? "(You)" : ""}
                        </p>
                        <p className="truncate text-[10px] text-[var(--text-subtle)]">{m.email ?? ""}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge tone={m.role === "owner" ? "primary" : "neutral"}>{m.role}</Badge>
                        {activeDetail?.canManageMembers && !isSelf && (
                          <button
                            type="button"
                            disabled={memberBusyId === m.user_id}
                            title={m.role === "owner" ? "Demote to member" : "Promote to owner"}
                            onClick={() =>
                              void updateMemberRole(m.user_id, m.role === "owner" ? "member" : "owner")
                            }
                            className="rounded-md p-1.5 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-50"
                          >
                            <Shield className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {activeDetail?.channel.kind !== "dm" &&
                          (isSelf || activeDetail?.canManageMembers) && (
                            <button
                              type="button"
                              disabled={memberBusyId === m.user_id}
                              aria-label={isSelf ? "Leave channel" : `Remove ${label}`}
                              title={isSelf ? "Leave channel" : "Remove member"}
                              onClick={() => void removeMember(m.user_id, label)}
                              className="rounded-md p-1.5 text-[var(--text-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] disabled:opacity-50"
                            >
                              {isSelf ? <LogOut className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                            </button>
                          )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : (
          <form onSubmit={saveChannelSettings} className="space-y-4">
            <div>
              <label htmlFor="edit-ch-name" className="block text-xs font-medium">Channel name</label>
              <Input
                id="edit-ch-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <label htmlFor="edit-ch-desc" className="block text-xs font-medium">Description</label>
              <Textarea
                id="edit-ch-desc"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <label htmlFor="edit-ch-kind" className="block text-xs font-medium">Visibility</label>
              <Select
                id="edit-ch-kind"
                value={editKind}
                onChange={(e) =>
                  setEditKind(e.target.value as "public" | "private" | "announcement" | "group")
                }
                className="mt-1.5"
              >
                <option value="public">Public (organisation members)</option>
                <option value="private">Private (invited members only)</option>
                <option value="announcement">Announcement</option>
                <option value="group">Group conversation (invited only)</option>
              </Select>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={savingSettings}>
                {savingSettings ? "Saving..." : "Save changes"}
              </Button>
            </div>

            <div className="border-t border-[var(--border-default)] pt-4">
              <p className="text-xs font-semibold text-[var(--danger)]">Danger zone</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Archiving hides this channel and makes message history read-only.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setArchiveConfirmOpen(true)}
                className="mt-3 text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                <Archive className="h-3.5 w-3.5" />
                Archive channel
              </Button>
            </div>
          </form>
        )}
      </SlideOverDrawer>

      <ConfirmDialog
        open={archiveConfirmOpen}
        title={`Archive "${channelLabel(activeChannel)}"?`}
        description="Members will no longer be able to send new messages in this channel."
        confirmLabel="Archive channel"
        danger
        onCancel={() => setArchiveConfirmOpen(false)}
        onConfirm={archiveChannel}
      />
    </div>
  );
}
