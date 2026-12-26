import { handleApiError, ok, parsePagination } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("security.logs", resolveOrgIdFromRequest(request));
    const { limit, offset } = parsePagination(request, 50, 200);
    const [auditRes, securityRes] = await Promise.all([
      query(
        `select a.id, a.actor_id, p.display_name as actor_name, a.action, a.entity_type,
                a.entity_id, a.outcome, a.reason, a.correlation_id, a.created_at
         from audit_events a
         left join profiles p on p.id = a.actor_id
         where a.organisation_id = $1
         order by a.created_at desc limit $2 offset $3`,
        [session.organisationId, limit, offset]
      ),
      query(
        `select id, actor_id, event_type, severity, outcome, correlation_id, created_at
         from security_events
         where organisation_id = $1
         order by created_at desc limit 50`,
        [session.organisationId]
      ),
    ]);
    return ok({ auditEvents: auditRes.rows, securityEvents: securityRes.rows });
  } catch (error) {
    return handleApiError(error);
  }
}
