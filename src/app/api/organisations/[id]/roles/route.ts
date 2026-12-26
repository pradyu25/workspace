import { handleApiError, ok } from "@/lib/api/response";
import { customRoleSchema } from "@/lib/api/schemas";
import { requireOrgPermission } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { BUILT_IN_ROLES, ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/auth/permissions";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("roles.manage", id);
    const customRes = await query(
      `select r.id, r.key, r.name, r.description, r.is_system,
              coalesce(array_agg(rp.permission_key) filter (where rp.permission_key is not null), '{}') as permissions
       from roles r
       left join role_permissions rp on rp.role_id = r.id
       where r.organisation_id = $1
       group by r.id
       order by r.name asc`,
      [session.organisationId]
    );
    const builtIn = BUILT_IN_ROLES.map((key) => ({
      key,
      name: ROLE_LABELS[key],
      isSystem: true,
      permissions: Array.from(ROLE_PERMISSIONS[key]),
    }));
    return ok({ builtIn, custom: customRes.rows });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("roles.manage", id);
    const parsed = customRoleSchema.parse(await request.json());

    const created = await withTransaction(async (client) => {
      const roleRes = await client.query(
        `insert into roles (organisation_id, key, name, description, is_system)
         values ($1,$2,$3,$4,false) returning *`,
        [session.organisationId, parsed.key, parsed.name, parsed.description ?? null]
      );
      const role = roleRes.rows[0];
      for (const perm of parsed.permissions) {
        await client.query(
          `insert into role_permissions (role_id, permission_key) values ($1,$2) on conflict do nothing`,
          [role.id, perm]
        );
      }
      return { ...role, permissions: parsed.permissions };
    });
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
