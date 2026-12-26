import { handleApiError, ok } from "@/lib/api/response";
import { consentSchema } from "@/lib/api/schemas";
import { getSession } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const session = await getSession();
    const res = await query(
      `select id, purpose, policy_slug, policy_version, granted, recorded_at, withdrawn_at
       from consent_records
       where user_id = $1
       order by recorded_at desc limit 100`,
      [session.userId]
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    const parsed = consentSchema.parse(await request.json());

    const res = await query(
      `insert into consent_records (
        organisation_id, user_id, purpose, policy_slug, policy_version, granted, withdrawn_at
      ) values ($1,$2,$3,$4,$5,$6, case when $6 = false then now() else null end)
      returning id, purpose, policy_slug, policy_version, granted, recorded_at, withdrawn_at`,
      [
        session.organisationId,
        session.userId,
        parsed.purpose,
        parsed.policySlug,
        parsed.policyVersion,
        parsed.granted,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
