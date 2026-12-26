import { handleApiError, ok } from "@/lib/api/response";
import { privacyRequestSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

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
    const parsed = privacyRequestSchema.parse(await request.json());
    const orgId = resolveOrgIdFromRequest(request);
    const res = await query(
      `insert into privacy_requests (organisation_id, requester_email, request_type, details)
       values ($1, lower($2), $3, $4)
       returning id, request_type, status, created_at`,
      [orgId, parsed.requesterEmail, parsed.requestType, parsed.details]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
