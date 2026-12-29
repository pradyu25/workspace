import { fail, handleApiError, ok } from "@/lib/api/response";
import { approvalRequestSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const status = new URL(request.url).searchParams.get("status");
    const isPrivileged =
      session.role === "owner" ||
      session.role === "super_admin" ||
      session.role === "executive" ||
      session.customPermissions.includes("approvals.manage");

    const params: unknown[] = [session.organisationId, session.userId, isPrivileged];
    const filters = [
      "ar.organisation_id = $1",
      `($3::boolean or ar.requested_by = $2 or exists (
         select 1 from jsonb_array_elements(ar.steps) s where s->>'reviewerId' = $2::text
       ))`,
    ];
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

    const uniqueReviewers = Array.from(new Set(parsed.reviewerIds));
    if (uniqueReviewers.length === 0) {
      return fail("At least one reviewer is required", 400);
    }

    if (uniqueReviewers.includes(session.userId)) {
      return fail("Segregation of duties: you cannot assign yourself as a reviewer on your own approval request.", 403);
    }

    const validReviewers = await query<{ user_id: string }>(
      `select user_id from organisation_members
       where organisation_id = $1 and status = 'active' and user_id = any($2::uuid[])`,
      [session.organisationId, uniqueReviewers]
    );
    if (validReviewers.rows.length !== uniqueReviewers.length) {
      return fail("All reviewers must be active members of this organisation", 400);
    }

    const steps = uniqueReviewers.map((reviewerId, idx) => ({ stepIndex: idx, reviewerId }));

    const res = await query(
      `insert into approval_requests (
        organisation_id, entity_type, entity_id, title, summary, requested_by,
        mode, current_step, steps, status, due_at, segregation_of_duties
      ) values ($1,$2,$3,$4,$5,$6,$7,0,$8,'pending',$9,true) returning *`,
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
      ]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "approval.submitted",
      entityType: parsed.entityType,
      entityId: parsed.entityId,
      correlationId: request.headers.get("x-request-id"),
      newState: { approvalRequestId: res.rows[0].id, mode: parsed.mode },
    });

    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
