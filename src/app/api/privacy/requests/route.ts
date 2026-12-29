import { checkRateLimit, fail, getClientIp, handleApiError, ok } from "@/lib/api/response";
import { privacyRequestSchema } from "@/lib/api/schemas";
import { getSession, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("privacy.manage", resolveOrgIdFromRequest(request));
    const res = await query(
      `select id, requester_email, request_type, details, status, resolution_notes, created_at, updated_at
       from privacy_requests where organisation_id = $1 order by created_at desc limit 100`,
      [session.organisationId]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`privacy-req:${ip}`, 10, 60 * 60_000)) {
      return fail("Too many privacy requests submitted. Please try again later.", 429);
    }

    const session = await getSession(resolveOrgIdFromRequest(request));
    if (!session.organisationId) {
      return fail("Active organisation membership required to submit a workspace privacy request", 403);
    }

    const parsed = privacyRequestSchema.parse(await request.json());
    const res = await query(
      `insert into privacy_requests (organisation_id, requester_email, request_type, details)
       values ($1, lower($2), $3, $4)
       returning id, request_type, status, created_at`,
      [session.organisationId, session.email ?? parsed.requesterEmail, parsed.requestType, parsed.details]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "privacy.request_submitted",
      entityType: "privacy_request",
      entityId: res.rows[0].id,
      correlationId: request.headers.get("x-request-id"),
      metadata: { requestType: parsed.requestType },
    });

    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
