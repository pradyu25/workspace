import { handleApiError, ok } from "@/lib/api/response";
import { organisationSchema } from "@/lib/api/schemas";
import { getSession } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET() {
  try {
    const session = await getSession();
    const result = await query(
      `select o.id, o.name, o.slug, o.brand_primary_color, o.default_timezone,
              o.storage_quota_bytes, o.storage_used_bytes, o.member_quota,
              o.external_sharing_enabled, om.role, om.status, o.created_at
       from organisation_members om
       join organisations o on o.id = om.organisation_id
       where om.user_id = $1 and om.status = 'active'
       order by o.name asc`,
      [session.userId]
    );
    return ok(result.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    const parsed = organisationSchema.parse(await request.json());
    const slug = parsed.slug || `${slugify(parsed.name)}-${crypto.randomUUID().slice(0, 6)}`;

    const created = await withTransaction(async (client) => {
      await client.query(
        `insert into profiles (id, email, display_name)
         values ($1, $2, $3)
         on conflict (id) do nothing`,
        [session.userId, session.email, session.displayName]
      );

      const orgRes = await client.query(
        `insert into organisations (name, slug, default_timezone, brand_primary_color)
         values ($1, $2, $3, $4)
         returning id, name, slug, default_timezone, brand_primary_color, created_at`,
        [parsed.name, slug, parsed.defaultTimezone, parsed.brandPrimaryColor]
      );
      const org = orgRes.rows[0];

      await client.query(
        `insert into organisation_members (organisation_id, user_id, role, status)
         values ($1, $2, 'owner', 'active')`,
        [org.id, session.userId]
      );

      await client.query(
        `insert into channels (organisation_id, kind, name, description, created_by)
         values ($1, 'public', 'general', 'Organisation-wide updates and discussion', $2)`,
        [org.id, session.userId]
      );

      await client.query(
        `insert into data_retention_settings (organisation_id, updated_by)
         values ($1, $2) on conflict (organisation_id) do nothing`,
        [org.id, session.userId]
      );

      return org;
    });

    await recordAuditEvent({
      organisationId: created.id,
      actorId: session.userId,
      action: "organisation.created",
      entityType: "organisation",
      entityId: created.id,
      newState: { name: created.name, slug: created.slug },
    });

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
