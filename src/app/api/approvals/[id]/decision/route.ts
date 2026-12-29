import { fail, handleApiError, ok } from "@/lib/api/response";
import { approvalDecisionSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { withTransaction } from "@/lib/db";
import { evaluateApprovalDecision } from "@/lib/domain/approvals";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("approvals.decide", resolveOrgIdFromRequest(request));
    const parsed = approvalDecisionSchema.parse(await request.json());

    const outcome = await withTransaction(async (client) => {
      const reqRes = await client.query(
        `select * from approval_requests where id = $1 and organisation_id = $2 for update`,
        [id, session.organisationId]
      );
      const req = reqRes.rows[0];
      if (!req) return { error: "Approval request not found", status: 404 as const };
      if (req.status !== "pending") return { error: "Approval request is already closed", status: 409 as const };

      const decisionsRes = await client.query(
        `select step_index, reviewer_id, decision, reason from approval_decisions where request_id = $1`,
        [id]
      );

      const steps = Array.isArray(req.steps) ? (req.steps as Array<{ reviewerId: string }>) : [];
      const reviewerIds = steps.map((s) => s.reviewerId);

      const evaluated = evaluateApprovalDecision({
        mode: req.mode,
        requestedBy: req.requested_by,
        reviewerIds,
        currentActorId: session.userId,
        decision: parsed.decision,
        reason: parsed.reason,
        segregationOfDuties: Boolean(req.segregation_of_duties),
        existingDecisions: decisionsRes.rows.map((d) => ({
          stepIndex: d.step_index,
          reviewerId: d.reviewer_id,
          decision: d.decision,
          reason: d.reason,
        })),
        currentStep: req.current_step,
      });

      if (!evaluated.allowed) {
        return { error: evaluated.error ?? "Decision not allowed", status: 403 as const };
      }

      await client.query(
        `insert into approval_decisions (organisation_id, request_id, step_index, reviewer_id, delegated_from, decision, reason)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [
          session.organisationId,
          id,
          req.current_step,
          session.userId,
          parsed.decision === "delegated" ? session.userId : null,
          parsed.decision,
          parsed.reason ?? null,
        ]
      );

      let updatedSteps = steps;
      if (parsed.decision === "delegated") {
        if (!parsed.delegateToUserId) {
          return { error: "A delegate user is required when delegating an approval", status: 400 as const };
        }
        if (parsed.delegateToUserId === req.requested_by) {
          return { error: "Segregation of duties: cannot delegate approval to the requester", status: 403 as const };
        }
        const delegateRes = await client.query(
          `select 1 from organisation_members
           where organisation_id = $1 and user_id = $2 and status = 'active' limit 1`,
          [session.organisationId, parsed.delegateToUserId]
        );
        if (!delegateRes.rows[0]) {
          return { error: "Delegate must be an active member of this organisation", status: 400 as const };
        }
        updatedSteps = steps.map((s) =>
          s.reviewerId === session.userId ? { ...s, reviewerId: parsed.delegateToUserId! } : s
        );
      }

      const updRes = await client.query(
        `update approval_requests set status = $2, current_step = $3, steps = $4 where id = $1 returning *`,
        [id, evaluated.nextStatus, evaluated.nextStep, JSON.stringify(updatedSteps)]
      );

      if (evaluated.nextStatus === "approved" && req.entity_type === "project_completion") {
        await client.query(
          `update projects set closure_approved_at = now() where id = $1 and organization_id = $2`,
          [req.entity_id, session.organisationId]
        );
      }

      return { request: updRes.rows[0] };
    });

    if ("error" in outcome) return fail(outcome.error ?? "Approval decision failed", outcome.status);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: `approval.${parsed.decision}`,
      entityType: "approval_request",
      entityId: id,
      newState: { status: outcome.request.status },
      reason: parsed.reason ?? null,
    });

    return ok(outcome.request);
  } catch (error) {
    return handleApiError(error);
  }
}
