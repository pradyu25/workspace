"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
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

interface OrgMember {
  user_id: string;
  display_name: string | null;
  email: string | null;
}

export default function ApprovalsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<ApprovalRow[]>([]);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [reqTitle, setReqTitle] = useState("");
  const [reqType, setReqType] = useState("project");
  const [reqMode, setReqMode] = useState("single");
  const [reqReviewerId, setReqReviewerId] = useState("");
  const [reqSummary, setReqSummary] = useState("");

  async function load() {
    setError("");
    try {
      const [appRes, meRes] = await Promise.all([fetch("/api/approvals"), fetch("/api/auth/me")]);
      const appBody = await appRes.json();
      if (!appRes.ok) setError(appBody.error ?? "Unable to load approvals");
      else setItems(appBody.data ?? []);

      if (meRes.ok) {
        const meBody = await meRes.json();
        setCurrentUserId(meBody.data?.user?.id ?? "");
        const orgId = meBody.data?.activeOrganisationId;
        if (orgId) {
          const mRes = await fetch(`/api/organisations/${orgId}/members`);
          if (mRes.ok) {
            const mBody = await mRes.json();
            setMembers(mBody.data?.members ?? []);
          }
        }
      }
    } catch {
      setError("Unable to load approvals");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/approvals"), fetch("/api/auth/me")])
      .then(async ([appRes, meRes]) => {
        const appBody = await appRes.json();
        if (!active) return;
        if (!appRes.ok) setError(appBody.error ?? "Unable to load approvals");
        else setItems(appBody.data ?? []);
        if (meRes.ok) {
          const meBody = await meRes.json();
          if (!active) return;
          setCurrentUserId(meBody.data?.user?.id ?? "");
          const orgId = meBody.data?.activeOrganisationId;
          if (orgId) {
            const mRes = await fetch(`/api/organisations/${orgId}/members`);
            if (mRes.ok && active) {
              const mBody = await mRes.json();
              setMembers(mBody.data?.members ?? []);
            }
          }
        }
      })
      .catch(() => {
        if (active) setError("Unable to load approvals");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function decide(id: string, decision: "approved" | "rejected", decisionReason?: string) {
    if (submittingId) return;
    setSubmittingId(id);
    try {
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
    } catch {
      notify("Decision failed", "Please retry in a moment.", "error");
    } finally {
      setSubmittingId(null);
    }
  }

  async function createRequest(e: FormEvent) {
    e.preventDefault();
    if (!reqReviewerId || creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: reqTitle.trim(),
          summary: reqSummary.trim() || undefined,
          entityType: reqType,
          entityId: crypto.randomUUID(),
          mode: reqMode,
          reviewerIds: [reqReviewerId],
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Submission failed", body.error ?? "Could not create approval request.", "error");
        return;
      }
      notify("Approval submitted", "Assigned reviewer has been notified.", "success");
      setCreateOpen(false);
      setReqTitle("");
      setReqSummary("");
      setReqReviewerId("");
      void load();
    } finally {
      setCreating(false);
    }
  }

  const eligibleReviewers = members.filter((m) => m.user_id !== currentUserId);
  const filtered = filter === "all" ? items : items.filter((i) => i.status === filter);

  return (
    <div>
      <PageHeader
        eyebrow="Governance"
        title="Approvals"
        description="Enforced segregation-of-duties workflows with immutable approval history and reviewer accountability."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New approval
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter approvals by status">
        {(["all", "pending", "approved", "rejected"] as const).map((tab) => (
          <Button
            key={tab}
            size="sm"
            role="tab"
            aria-selected={filter === tab}
            variant={filter === tab ? "primary" : "secondary"}
            onClick={() => setFilter(tab)}
          >
            {tab[0].toUpperCase() + tab.slice(1)}
          </Button>
        ))}
      </div>

      <Card className="overflow-x-auto">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-5 w-5" />}
            title="No approval requests"
            description="Submit approvals for project launches, deadline extensions, file releases, or project closure."
            action={<Button onClick={() => setCreateOpen(true)}>Request approval</Button>}
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                <th className="px-4 py-3">Request</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="border-b border-[var(--border-default)] last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[var(--text-main)]">{item.title}</p>
                    <p className="text-xs text-[var(--text-subtle)]">
                      Requested by {item.requester_name ?? "Member"}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-[var(--text-muted)]">
                    {item.entity_type.replace(/_/g, " ")}
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-[var(--text-muted)]">{item.mode}</td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        item.status === "approved"
                          ? "success"
                          : item.status === "rejected"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {item.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {item.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          disabled={submittingId === item.id}
                          onClick={() => void decide(item.id, "approved")}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={submittingId === item.id}
                          onClick={() => setRejectId(item.id)}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New approval request"
        description="Segregation of duties prevents selecting yourself as the reviewer."
      >
        <form onSubmit={createRequest} className="space-y-4">
          <div>
            <label htmlFor="ap-title" className="block text-xs font-medium">Title</label>
            <Input
              id="ap-title"
              required
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="e.g. Approve Q1 launch budget"
              className="mt-1.5"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ap-type" className="block text-xs font-medium">Category</label>
              <Select id="ap-type" value={reqType} onChange={(e) => setReqType(e.target.value)} className="mt-1.5">
                <option value="project">Project</option>
                <option value="project_completion">Project closure</option>
                <option value="deadline_extension">Deadline extension</option>
                <option value="file">File release</option>
                <option value="budget_change">Budget change</option>
                <option value="external_share">External share</option>
              </Select>
            </div>
            <div>
              <label htmlFor="ap-mode" className="block text-xs font-medium">Workflow mode</label>
              <Select id="ap-mode" value={reqMode} onChange={(e) => setReqMode(e.target.value)} className="mt-1.5">
                <option value="single">Single reviewer</option>
                <option value="sequential">Sequential</option>
                <option value="parallel">Parallel</option>
              </Select>
            </div>
          </div>
          <div>
            <label htmlFor="ap-reviewer" className="block text-xs font-medium">Reviewer</label>
            <Select
              id="ap-reviewer"
              required
              value={reqReviewerId}
              onChange={(e) => setReqReviewerId(e.target.value)}
              className="mt-1.5"
            >
              <option value="">Select an eligible team member...</option>
              {eligibleReviewers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name || m.email || m.user_id}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="ap-summary" className="block text-xs font-medium">Summary</label>
            <Textarea
              id="ap-summary"
              rows={3}
              value={reqSummary}
              onChange={(e) => setReqSummary(e.target.value)}
              placeholder="Provide context for the reviewer..."
              className="mt-1.5"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={creating || !reqReviewerId}>
              {creating ? "Submitting..." : "Submit request"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rejectId)}
        onClose={() => {
          setRejectId(null);
          setReason("");
        }}
        title="Reject approval request"
        description="A mandatory reason is recorded in the audit log."
      >
        <Textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why this request is being rejected..."
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setRejectId(null);
              setReason("");
            }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 3 || Boolean(submittingId)}
            onClick={() => rejectId && void decide(rejectId, "rejected", reason)}
          >
            Confirm rejection
          </Button>
        </div>
      </Modal>
    </div>
  );
}
