import { handleApiError, ok } from "@/lib/api/response";
import { approvalRequestSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const status = new URL(request.url).searchParams.get("status");
    const params: unknown[] = [session.organisationId];
    const filters = ["ar.organisation_id = $1"];
    if (status) {
      params.push(status);
      filters.push(`ar.status = $${params.length}`);
    }

    const res = await query(
      `select ar.*, p.display_name as requester_name
       from approval_requests ar
       join profiles p on p.id = ar.requested_by
       where ${filters.join(" and ")}
       order by ar.created_at desc limit 100`,
      params
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("approvals.submit", resolveOrgIdFromRequest(request));
    const parsed = approvalRequestSchema.parse(await request.json());
    const steps = parsed.reviewerIds.map((reviewerId, idx) => ({ stepIndex: idx, reviewerId }));

    const res = await query(
      `insert into approval_requests (
        organisation_id, entity_type, entity_id, title, summary, requested_by,
        mode, current_step, steps, status, due_at, segregation_of_duties
      ) values ($1,$2,$3,$4,$5,$6,$7,0,$8,'pending',$9,$10) returning *`,
      [
        session.organisationId,
        parsed.entityType,
        parsed.entityId,
        parsed.title,
        parsed.summary ?? null,
        session.userId,
        parsed.mode,
        JSON.stringify(steps),
        parsed.dueAt ?? null,
        parsed.segregationOfDuties,
      ]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "approval.submitted",
      entityType: parsed.entityType,
      entityId: parsed.entityId,
      newState: { approvalRequestId: res.rows[0].id, mode: parsed.mode },
    });

    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
