"use client";

import { FormEvent, useEffect, useState } from "react";
import { Hash, Lock, Plus, Send } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, Modal, PageHeader, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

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
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState("public");

  async function loadChannels() {
    setError("");
    const res = await fetch("/api/messages/channels");
    const body = await res.json();
    if (!res.ok) {
      setError(body.error ?? "Unable to load channels");
      return;
    }
    const list: Channel[] = body.data ?? [];
    setChannels(list);
    if (!activeChannelId && list[0]) setActiveChannelId(list[0].id);
  }

  async function loadMessages(channelId: string) {
    if (!channelId) return;
    const res = await fetch(`/api/messages?channelId=${encodeURIComponent(channelId)}`);
    const body = await res.json();
    if (res.ok) setMessages(body.data ?? []);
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
      .catch(() => { if (active) setError("Unable to load channels"); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!activeChannelId) return;
    let active = true;
    fetch(`/api/messages?channelId=${encodeURIComponent(activeChannelId)}`)
      .then(async (res) => {
        const body = await res.json();
        if (active && res.ok) setMessages(body.data ?? []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [activeChannelId]);

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!activeChannelId || !draft.trim()) return;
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
  }

  async function createChannel(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/messages/channels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName, kind: newKind }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Channel creation failed", body.error, "error");
    setCreateOpen(false);
    setNewName("");
    void loadChannels();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Messages & Channels"
        description="Authorised public, private, project, and direct-message channels backed by PostgreSQL & RLS."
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
          <p className="mb-2 px-2 text-xs font-semibold uppercase text-[var(--text-subtle)]">Channels</p>
          {channels.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">No accessible channels yet.</p>
          ) : (
            <div className="space-y-1">
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${
                    activeChannelId === ch.id
                      ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary)]"
                      : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {ch.kind === "private" || ch.kind === "dm" ? <Lock className="h-3.5 w-3.5" /> : <Hash className="h-3.5 w-3.5" />}
                  <span className="truncate">{ch.name || ch.kind}</span>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex min-h-[460px] flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              {channels.find((c) => c.id === activeChannelId)?.name ?? "Select a channel"}
            </h2>
            <Badge tone="neutral">Private channels enforced by RLS</Badge>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <EmptyState title="No messages yet" description="Start the conversation in this authorised channel." />
            ) : (
              messages.map((m) => (
                <div key={m.id} className="rounded-lg border border-[var(--border-default)] p-3">
                  <div className="flex items-center justify-between text-xs text-[var(--text-subtle)]">
                    <span className="font-semibold text-[var(--text-main)]">{m.sender_name ?? "Member"}</span>
                    <span>{new Date(m.created_at).toLocaleString()}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-[var(--text-main)]">{m.body}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendMessage} className="flex gap-2 border-t border-[var(--border-default)] p-3">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message..."
              aria-label="Message body"
              disabled={!activeChannelId}
            />
            <Button type="submit" disabled={!activeChannelId || !draft.trim()}>
              <Send className="h-4 w-4" />
              Send
            </Button>
          </form>
        </Card>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create channel">
        <form onSubmit={createChannel} className="space-y-4">
          <div>
            <label htmlFor="ch-name" className="block text-sm font-medium">Channel name</label>
            <Input id="ch-name" required value={newName} onChange={(e) => setNewName(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label htmlFor="ch-kind" className="block text-sm font-medium">Visibility</label>
            <Select id="ch-kind" value={newKind} onChange={(e) => setNewKind(e.target.value)} className="mt-1">
              <option value="public">Public (organisation members)</option>
              <option value="private">Private (invited members only)</option>
              <option value="announcement">Announcement</option>
              <option value="group">Group conversation</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create channel</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
