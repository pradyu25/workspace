"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
} from "@/components/ui/primitives";
import { BUILT_IN_ROLES, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { useToast } from "@/components/providers";

interface AuditPayload {
  auditEvents: Array<{
    id: string;
    actor_name: string | null;
    action: string;
    entity_type: string;
    outcome: string;
    created_at: string;
  }>;
  securityEvents: Array<{
    id: string;
    event_type: string;
    severity: string;
    outcome: string;
    created_at: string;
  }>;
}

interface OrgSettings {
  id: string;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  member_quota: number;
  retention_days: number;
  external_sharing_enabled: boolean;
}

export default function AdminPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<"roles" | "audit" | "security" | "governance">("roles");
  const [orgId, setOrgId] = useState<string>("");
  const [customRoles, setCustomRoles] = useState<Array<{ id: string; key: string; name: string; permissions: string[] }>>([]);
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditFilter, setAuditFilter] = useState("");
  const [error, setError] = useState("");

  const [roleModal, setRoleModal] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [roleKey, setRoleKey] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>(["org.read", "projects.read"]);

  const [quotaMb, setQuotaMb] = useState("512");
  const [retentionDays, setRetentionDays] = useState("365");
  const [extSharing, setExtSharing] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok || !active) return;
        const body = await res.json();
        const id = body.data?.activeOrganisationId ?? "";
        if (!id || !active) return;
        setOrgId(id);
        const [rRes, sRes] = await Promise.all([
          fetch(`/api/organisations/${id}/roles`),
          fetch(`/api/organisations/${id}/settings`),
        ]);
        if (rRes.ok && active) {
          const rBody = await rRes.json();
          setCustomRoles(rBody.data?.custom ?? []);
        }
        if (sRes.ok && active) {
          const sBody = await sRes.json();
          const s: OrgSettings = sBody.data;
          if (s) {
            setSettings(s);
            setQuotaMb(String(Math.round(Number(s.storage_quota_bytes) / (1024 * 1024))));
            setRetentionDays(String(s.retention_days ?? 365));
            setExtSharing(Boolean(s.external_sharing_enabled));
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== "audit" && tab !== "security") return;
    let active = true;
    fetch("/api/audit-logs")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load audit logs");
        else {
          setError("");
          setAudit(body.data);
        }
      })
      .catch(() => {
        if (active) setError("Unable to load audit logs");
      })
      .finally(() => {
        if (active) setLoadingAudit(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  async function createCustomRole(e: FormEvent) {
    e.preventDefault();
    if (!orgId) return notify("Active organisation required", undefined, "error");
    const res = await fetch(`/api/organisations/${orgId}/roles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: roleName.trim(),
        key: roleKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_"),
        permissions: selectedPerms,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Role creation failed", body.error, "error");
    notify("Custom role created", roleName, "success");
    setRoleModal(false);
    setRoleName("");
    setRoleKey("");
    setCustomRoles((prev) => [...prev, body.data]);
  }

  async function saveGovernance(e: FormEvent) {
    e.preventDefault();
    if (!orgId) return;
    const res = await fetch(`/api/organisations/${orgId}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storageQuotaBytes: Math.max(10, Number(quotaMb) || 512) * 1024 * 1024,
        retentionDays: Math.max(30, Number(retentionDays) || 365),
        externalSharingEnabled: extSharing,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Update failed", body.error, "error");
    setSettings(body.data);
    notify("Governance settings saved", undefined, "success");
  }

  const filteredEvents = (audit?.auditEvents ?? []).filter(
    (e) =>
      !auditFilter.trim() ||
      e.action.toLowerCase().includes(auditFilter.toLowerCase()) ||
      e.entity_type.toLowerCase().includes(auditFilter.toLowerCase()) ||
      (e.actor_name ?? "").toLowerCase().includes(auditFilter.toLowerCase())
  );

  return (
    <div>
      <PageHeader
        eyebrow="Enterprise Control Plane"
        title="Administration Center"
        description="Built-in and custom RBAC roles, immutable audit trail, security events, storage quotas, and retention policy."
        actions={
          tab === "roles" && (
            <Button size="sm" onClick={() => setRoleModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              New custom role
            </Button>
          )
        }
      />

      <div
        role="tablist"
        aria-label="Administration sections"
        className="mb-5 flex gap-1.5 overflow-x-auto border-b border-[var(--border-default)] pb-2"
      >
        {(["roles", "audit", "security", "governance"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              if (t === "audit" || t === "security") setLoadingAudit(true);
              setTab(t);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
              tab === t
                ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "roles" && (
        <div className="space-y-4">
          <Card className="overflow-x-auto p-5">
            <p className="mb-4 text-xs text-[var(--text-muted)]">
              Built-in matrix covering {BUILT_IN_ROLES.length} roles and {PERMISSIONS.length} scopes. Private DMs remain member-only regardless of role.
            </p>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-default)] uppercase tracking-wider text-[var(--text-subtle)]">
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Scopes</th>
                  <th className="py-2.5">Key permissions</th>
                </tr>
              </thead>
              <tbody>
                {BUILT_IN_ROLES.map((role) => {
                  const perms = Array.from(ROLE_PERMISSIONS[role]);
                  return (
                    <tr key={role} className="border-b border-[var(--border-default)] last:border-0">
                      <td className="py-2.5 pr-4 font-semibold text-[var(--text-main)]">{ROLE_LABELS[role]}</td>
                      <td className="py-2.5 pr-4"><Badge tone="primary">{perms.length} / {PERMISSIONS.length}</Badge></td>
                      <td className="py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                        {perms.slice(0, 6).join(", ")}{perms.length > 6 ? ` (+${perms.length - 6})` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {customRoles.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold">Custom Roles ({customRoles.length})</h2>
              <ul className="divide-y divide-[var(--border-default)] text-xs">
                {customRoles.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-[var(--text-main)]">{r.name}</p>
                      <p className="font-mono text-[11px] text-[var(--text-subtle)]">{r.key}</p>
                    </div>
                    <Badge tone="neutral">{r.permissions.length} scopes</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {tab === "audit" && (
        <div className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Card className="overflow-x-auto p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Immutable Audit Trail</h2>
              <Input
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filter by action, entity, or actor..."
                className="h-8.5 w-full max-w-xs text-xs"
              />
            </div>
            {loadingAudit ? (
              <div className="space-y-2 py-4">
                {[1, 2, 3].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />)}
              </div>
            ) : filteredEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">No matching audit events.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] uppercase tracking-wider text-[var(--text-subtle)]">
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Entity</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {filteredEvents.map((e) => (
                    <tr key={e.id} className="border-b border-[var(--border-default)] last:border-0">
                      <td className="py-2.5 pr-3 font-mono text-[var(--text-main)]">{e.action}</td>
                      <td className="py-2.5 pr-3 text-[var(--text-muted)]">{e.entity_type}</td>
                      <td className="py-2.5 pr-3 text-[var(--text-muted)]">{e.actor_name ?? "System"}</td>
                      <td className="py-2.5 pr-3"><Badge tone={e.outcome === "success" ? "success" : "danger"}>{e.outcome}</Badge></td>
                      <td className="py-2.5 font-mono text-[11px] text-[var(--text-subtle)]">{new Date(e.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {tab === "security" && (
        <div className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Card className="overflow-x-auto p-5">
            <h2 className="mb-4 text-sm font-semibold">Security Events</h2>
            {loadingAudit ? (
              <div className="space-y-2 py-4">
                {[1, 2, 3].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />)}
              </div>
            ) : !audit || audit.securityEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">No security events recorded.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] uppercase tracking-wider text-[var(--text-subtle)]">
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Severity</th>
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.securityEvents.map((ev) => (
                    <tr key={ev.id} className="border-b border-[var(--border-default)] last:border-0">
                      <td className="py-2.5 pr-3 font-mono text-[var(--text-main)]">{ev.event_type}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={ev.severity === "high" || ev.severity === "critical" ? "danger" : ev.severity === "medium" ? "warning" : "neutral"}>
                          {ev.severity}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-muted)]">{ev.outcome}</td>
                      <td className="py-2.5 font-mono text-[11px] text-[var(--text-subtle)]">{new Date(ev.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {tab === "governance" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-sm font-semibold">Storage Quota & Retention Policy</h2>
            <form onSubmit={saveGovernance} className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="gov-quota" className="block font-medium">Storage quota (MB)</label>
                <Input id="gov-quota" type="number" min={10} value={quotaMb} onChange={(e) => setQuotaMb(e.target.value)} className="mt-1" />
              </div>
              <div>
                <label htmlFor="gov-ret" className="block font-medium">Audit/data retention (days, min 30)</label>
                <Input id="gov-ret" type="number" min={30} max={3650} value={retentionDays} onChange={(e) => setRetentionDays(e.target.value)} className="mt-1" />
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input type="checkbox" checked={extSharing} onChange={(e) => setExtSharing(e.target.checked)} className="accent-[var(--primary)]" />
                <span>Allow expiring external file share links</span>
              </label>
              <Button type="submit" size="sm" disabled={!settings && !orgId}>Save policy</Button>
            </form>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold">Legal & Policy Readiness</h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Review all 11 version-controlled legal policy templates before public launch.
            </p>
            <Link href="/legal" className="mt-3 inline-block text-xs font-semibold text-[var(--primary-ink)] hover:underline">
              Open Legal Hub →
            </Link>
          </Card>
        </div>
      )}

      <Modal open={roleModal} onClose={() => setRoleModal(false)} title="Create custom role" maxWidth="max-w-xl">
        <form onSubmit={createCustomRole} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cr-name" className="block text-xs font-medium">Display name</label>
              <Input id="cr-name" required value={roleName} onChange={(e) => setRoleName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label htmlFor="cr-key" className="block text-xs font-medium">Role key</label>
              <Input id="cr-key" required value={roleKey} onChange={(e) => setRoleKey(e.target.value)} placeholder="e.g. qa_lead" className="mt-1 font-mono" />
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium">Permissions ({selectedPerms.length})</p>
            <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-[var(--border-default)] p-3 text-xs">
              {PERMISSIONS.map((perm) => {
                const checked = selectedPerms.includes(perm);
                return (
                  <label key={perm} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedPerms((prev) =>
                          e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                        )
                      }
                      className="accent-[var(--primary)]"
                    />
                    <span className="font-mono text-[11px]">{perm}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRoleModal(false)}>Cancel</Button>
            <Button type="submit">Create role</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
