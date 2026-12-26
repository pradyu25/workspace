import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { getSession } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { isOptionalAnalyticsEnabled } from "@/lib/domain/privacy";
import { sanitizeAnalyticsProperties } from "@/lib/domain/analytics";

const eventSchema = z.object({
  eventName: z.string().trim().min(1).max(64),
  entityType: z.string().trim().max(40).optional(),
  entityId: z.string().uuid().optional(),
  properties: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(request: Request) {
  try {
    const session = await getSession();
    const consentRes = await query(
      `select purpose, policy_slug, policy_version, granted, recorded_at, withdrawn_at
       from consent_records where user_id = $1 and purpose = 'optional_analytics'
       order by recorded_at desc limit 5`,
      [session.userId]
    );

    const enabled = isOptionalAnalyticsEnabled(
      consentRes.rows.map((r) => ({
        purpose: r.purpose,
        policySlug: r.policy_slug,
        policyVersion: r.policy_version,
        granted: r.granted,
        recordedAt: new Date(r.recorded_at).toISOString(),
        withdrawnAt: r.withdrawn_at ? new Date(r.withdrawn_at).toISOString() : null,
      }))
    );

    if (!enabled) {
      return fail("Optional analytics is disabled for this user", 403);
    }

    const parsed = eventSchema.parse(await request.json());
    const safeProps = sanitizeAnalyticsProperties(parsed.properties);
    await query(
      `insert into analytics_events (organisation_id, actor_id, event_name, entity_type, entity_id, properties)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        session.organisationId,
        session.userId,
        parsed.eventName,
        parsed.entityType ?? null,
        parsed.entityId ?? null,
        JSON.stringify(safeProps),
      ]
    );
    return ok({ recorded: true }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
