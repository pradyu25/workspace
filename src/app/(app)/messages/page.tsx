"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Hash, Lock, Plus, Send } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { createClient } from "@/lib/supabase/client";

interface Channel {
  id: string;
  name: string | null;
  kind: string;
  description: string | null;
}

interface Message {
  id: string;
  sender_name: string | null;
  body: string;
  created_at: string;
}

export default function MessagesPage() {
  const { notify } = useToast();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState("public");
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
      if (list[0]) setActiveChannelId((prev) => prev || list[0].id);
    } catch {
      setError("Unable to load channels");
    } finally {
      setLoadingChannels(false);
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
    fetch("/api/messages/channels")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(body.error ?? "Unable to load channels");
          return;
        }
        const list: Channel[] = body.data ?? [];
        setChannels(list);
        if (list[0]) setActiveChannelId((prev) => prev || list[0].id);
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
    fetch(`/api/messages?channelId=${encodeURIComponent(activeChannelId)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (res.ok) setMessages(body.data ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    // Optional Supabase Realtime subscription when configured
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
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannelId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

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
        body: JSON.stringify({ name: newName.trim(), kind: newKind }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Channel creation failed", body.error, "error");
      setCreateOpen(false);
      setNewName("");
      await loadChannels();
      if (body.data?.id) setActiveChannelId(body.data.id);
    } finally {
      setCreating(false);
    }
  }

  const activeChannel = channels.find((c) => c.id === activeChannelId);
  const channelLabel = (ch?: Channel) => {
    if (!ch) return "Select a channel";
    if (ch.name) return ch.name;
    if (ch.kind === "dm") return "Direct message";
    return ch.kind[0].toUpperCase() + ch.kind.slice(1);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Messages & Channels"
        description="Authorised public, private, project, and direct-message channels with live updates."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New channel
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={loadChannels} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="p-3">
          <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
            Channels
          </p>
          {loadingChannels ? (
            <div className="space-y-1.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-8 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              ))}
            </div>
          ) : channels.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">No accessible channels yet.</p>
          ) : (
            <div className="space-y-1">
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                    activeChannelId === ch.id
                      ? "bg-[var(--primary-soft)] font-medium text-[var(--primary-ink)]"
                      : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {ch.kind === "private" || ch.kind === "dm" ? (
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Hash className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{channelLabel(ch)}</span>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex h-[560px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="live-dot" />
              <h2 className="text-sm font-semibold text-[var(--text-main)]">{channelLabel(activeChannel)}</h2>
            </div>
            <Badge tone="neutral">Member-only RLS</Badge>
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
          <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-[var(--border-default)] bg-[var(--bg-subtle)]/25 p-3">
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create channel">
        <form onSubmit={createChannel} className="space-y-4">
          <div>
            <label htmlFor="ch-name" className="block text-xs font-medium">Channel name</label>
            <Input id="ch-name" required value={newName} onChange={(e) => setNewName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="ch-kind" className="block text-xs font-medium">Visibility</label>
            <Select id="ch-kind" value={newKind} onChange={(e) => setNewKind(e.target.value)} className="mt-1.5">
              <option value="public">Public (organisation members)</option>
              <option value="private">Private (invited members only)</option>
              <option value="announcement">Announcement</option>
              <option value="group">Group conversation</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create channel"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
