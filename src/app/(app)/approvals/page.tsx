"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBanner, Modal, PageHeader, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface ApprovalRow {
  id: string;
  title: string;
  entity_type: string;
  mode: string;
  status: string;
  requester_name: string | null;
  segregation_of_duties: boolean;
  created_at: string;
}

export default function ApprovalsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<ApprovalRow[]>([]);
  const [error, setError] = useState("");
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/approvals");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load approvals");
    else setItems(body.data ?? []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/approvals")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load approvals");
        else setItems(body.data ?? []);
      })
      .catch(() => { if (active) setError("Unable to load approvals"); });
    return () => { active = false; };
  }, []);

  async function decide(id: string, decision: "approved" | "rejected", decisionReason?: string) {
    const res = await fetch(`/api/approvals/${id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reason: decisionReason }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Decision blocked", body.error, "error");
    notify(`Request ${decision}`, undefined, "success");
    setRejectId(null);
    setReason("");
    void load();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Governance"
        title="Approvals"
        description="Transactional single, sequential, and parallel approval workflows with segregation-of-duties checks."
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card className="overflow-x-auto">
        {items.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="No approval requests"
            description="Submit approvals for project creation, deadline extensions, file releases, or project closure."
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="px-4 py-3">Request</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-[var(--border-default)] last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.title}</p>
                    <p className="text-xs text-[var(--text-subtle)]">Requested by {item.requester_name ?? "Member"}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{item.entity_type}</td>
                  <td className="px-4 py-3 text-xs capitalize text-[var(--text-muted)]">{item.mode}</td>
                  <td className="px-4 py-3">
                    <Badge tone={item.status === "approved" ? "success" : item.status === "rejected" ? "danger" : "warning"}>
                      {item.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {item.status === "pending" && (
                      <>
                        <Button size="sm" onClick={() => decide(item.id, "approved")}>Approve</Button>
                        <Button size="sm" variant="danger" onClick={() => setRejectId(item.id)}>Reject</Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={Boolean(rejectId)} onClose={() => setRejectId(null)} title="Reject approval request" description="A mandatory reason must be recorded for auditability.">
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this request is being rejected..." />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRejectId(null)}>Cancel</Button>
          <Button variant="danger" disabled={reason.trim().length < 3} onClick={() => rejectId && decide(rejectId, "rejected", reason)}>
            Confirm rejection
          </Button>
        </div>
      </Modal>
    </div>
  );
}
