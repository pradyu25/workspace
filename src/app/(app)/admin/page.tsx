"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Card, ErrorBanner, PageHeader } from "@/components/ui/primitives";
import { BUILT_IN_ROLES, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/auth/permissions";

interface AuditPayload {
  auditEvents: Array<{ id: string; actor_name: string | null; action: string; entity_type: string; outcome: string; created_at: string }>;
  securityEvents: Array<{ id: string; event_type: string; severity: string; outcome: string; created_at: string }>;
}

export default function AdminPage() {
  const [tab, setTab] = useState<"roles" | "audit" | "governance">("roles");
  const [audit, setAudit] = useState<AuditPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (tab !== "audit") return;
    fetch("/api/audit-logs")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) setError(body.error ?? "Unable to load audit logs");
        else {
          setError("");
          setAudit(body.data);
        }
      })
      .catch(() => setError("Unable to load audit logs"));
  }, [tab]);

  return (
    <div>
      <PageHeader
        eyebrow="Enterprise Control Plane"
        title="Administration Center"
        description="RBAC matrix, immutable audit logs, security events, storage quotas, retention, and legal readiness."
      />

      <div className="mb-5 flex gap-2 border-b border-[var(--border-default)] pb-2">
        {(["roles", "audit", "governance"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${
              tab === t ? "bg-[var(--primary-soft)] text-[var(--primary)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "roles" && (
        <Card className="overflow-x-auto p-4">
          <p className="mb-3 text-xs text-[var(--text-muted)]">
            Built-in role matrix covering {BUILT_IN_ROLES.length} roles and {PERMISSIONS.length} granular permissions. Private DMs and private channels remain strictly member-only regardless of role.
          </p>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] uppercase text-[var(--text-subtle)]">
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Granted scopes</th>
                <th className="py-2">Sample permissions</th>
              </tr>
            </thead>
            <tbody>
              {BUILT_IN_ROLES.map((role) => {
                const perms = Array.from(ROLE_PERMISSIONS[role]);
                return (
                  <tr key={role} className="border-b border-[var(--border-default)] last:border-0">
                    <td className="py-2.5 pr-4 font-semibold text-[var(--text-main)]">{ROLE_LABELS[role]}</td>
                    <td className="py-2.5 pr-4"><Badge tone="primary">{perms.length} / {PERMISSIONS.length}</Badge></td>
                    <td className="py-2.5 text-[var(--text-muted)]">{perms.slice(0, 6).join(", ")}{perms.length > 6 ? "…" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "audit" && (
        <div>
          {error && <ErrorBanner message={error} />}
          <Card className="overflow-x-auto p-4">
            <h2 className="mb-3 text-sm font-semibold">Immutable Audit Trail</h2>
            {!audit || audit.auditEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">No audit events recorded yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] uppercase text-[var(--text-subtle)]">
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Entity</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.auditEvents.map((e) => (
                    <tr key={e.id} className="border-b border-[var(--border-default)] last:border-0">
                      <td className="py-2 pr-3 font-mono">{e.action}</td>
                      <td className="py-2 pr-3">{e.entity_type}</td>
                      <td className="py-2 pr-3">{e.actor_name ?? "System"}</td>
                      <td className="py-2 pr-3"><Badge tone={e.outcome === "success" ? "success" : "danger"}>{e.outcome}</Badge></td>
                      <td className="py-2">{new Date(e.created_at).toLocaleString()}</td>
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
            <h2 className="text-sm font-semibold">Legal & Policy Readiness</h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Review all 11 version-controlled legal policy templates before public launch.
            </p>
            <Link href="/legal" className="mt-3 inline-block text-xs font-semibold text-[var(--primary)] hover:underline">
              Open Legal Hub →
            </Link>
          </Card>
          <Card className="p-5">
            <h2 className="text-sm font-semibold">Backup & Recovery</h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Run <code>npm run backup:export</code> against an authorised PostgreSQL connection. Do not assume hosted free plans include automated backups or point-in-time recovery.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
