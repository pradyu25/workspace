"use client";

import { FormEvent, useEffect, useState } from "react";
import { MailPlus, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, Modal, PageHeader, Select } from "@/components/ui/primitives";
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

export default function TeamPage() {
  const { notify } = useToast();
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState("team_member");
  const [generatedUrl, setGeneratedUrl] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/invitations");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load invitations");
    else setInvites(body.data ?? []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/invitations")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load invitations");
        else setInvites(body.data ?? []);
      })
      .catch(() => { if (active) setError("Unable to load invitations"); });
    return () => { active = false; };
  }, []);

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
    notify("Single-use invite link generated", email, "success");
    setEmail("");
    void load();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Organisation"
        title="Team & Invitations"
        description="Generate expiring, single-use, tenant-bound invitation links — works with or without external SMTP."
        actions={
          <Button size="sm" onClick={() => { setGeneratedUrl(""); setOpen(true); }}>
            <MailPlus className="h-3.5 w-3.5" />
            Invite member
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card className="overflow-x-auto">
        {invites.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No pending invitations" description="Invite colleagues with a single-use link scoped to your organisation and assigned role." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((inv) => {
                const status = inv.revoked_at ? "Revoked" : inv.accepted_at ? "Accepted" : "Pending";
                return (
                  <tr key={inv.id} className="border-b border-[var(--border-default)] last:border-0">
                    <td className="px-4 py-3 font-medium">{inv.email}</td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{ROLE_LABELS[inv.role_key as keyof typeof ROLE_LABELS] ?? inv.role_key}</td>
                    <td className="px-4 py-3 text-xs text-[var(--text-subtle)]">{new Date(inv.expires_at).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <Badge tone={status === "Accepted" ? "success" : status === "Revoked" ? "danger" : "warning"}>{status}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Invite member">
        {generatedUrl ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-muted)]">Share this single-use expiring link with the invited user:</p>
            <Input readOnly value={generatedUrl} onFocus={(e) => e.currentTarget.select()} />
            <div className="flex justify-end">
              <Button onClick={() => setOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={inviteMember} className="space-y-4">
            <div>
              <label htmlFor="inv-email" className="block text-sm font-medium">Invited email</label>
              <Input id="inv-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label htmlFor="inv-role" className="block text-sm font-medium">Role</label>
              <Select id="inv-role" value={roleKey} onChange={(e) => setRoleKey(e.target.value)} className="mt-1">
                {BUILT_IN_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Generate invite link</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
