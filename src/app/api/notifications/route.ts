import { z } from "zod";
import { handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const res = await query(
      `select id, category, title, body, entity_type, entity_id, delivery_status, read_at, created_at
       from notifications
       where recipient_id = $1 and organisation_id = $2
       order by created_at desc limit 50`,
      [session.userId, session.organisationId]
    );
    const unreadCount = res.rows.filter((n) => !n.read_at).length;
    return ok({ notifications: res.rows, unreadCount });
  } catch (error) {
    return handleApiError(error);
  }
}

const markSchema = z.object({
  id: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const parsed = markSchema.parse(await request.json());

    if (parsed.markAll) {
      await query(
        `update notifications set read_at = now()
         where recipient_id = $1 and organisation_id = $2 and read_at is null`,
        [session.userId, session.organisationId]
      );
      return ok({ markedAll: true });
    }
    if (parsed.id) {
      await query(
        `update notifications set read_at = now()
         where id = $1 and recipient_id = $2 and organisation_id = $3`,
        [parsed.id, session.userId, session.organisationId]
      );
    }
    return ok({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
