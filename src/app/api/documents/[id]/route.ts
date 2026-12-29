import { fail, handleApiError, ok } from "@/lib/api/response";
import { documentSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query, withTransaction } from "@/lib/db";
import { sanitizeRichTextHtml } from "@/lib/domain/security";
import { z } from "zod";

const patchDocSchema = documentSchema.partial().extend({
  yjsUpdateBase64: z.string().max(500_000).optional(),
  version: z.number().int().positive().optional(),
});

const DOC_VISIBILITY_SQL = `(
  $4::boolean
  or d.created_by = $3
  or (d.visibility = 'organisation' and $5 <> 'external_guest')
  or (
    d.visibility = 'project' and d.project_id is not null and (
      p.owner_id = $3 or p.manager_id = $3
      or exists (select 1 from project_members pm where pm.project_id = d.project_id and pm.user_id = $3)
    )
  )
)`;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const docRes = await query(
      `select d.* from documents d
       left join projects p on p.id = d.project_id
       where d.id = $1 and d.organisation_id = $2 and d.archived_at is null and ${DOC_VISIBILITY_SQL}`,
      [id, session.organisationId, session.userId, isPrivileged, session.role]
    );

    if (!docRes.rows[0]) return fail("Document not found or access denied", 404);

    const [updatesRes, snapshotsRes] = await Promise.all([
      query(
        `select id, update_base64, author_id, created_at
         from (
           select id, update_base64, author_id, created_at
           from document_updates where document_id = $1 and organisation_id = $2
           order by id desc limit 2000
         ) recent
         order by id asc`,
        [id, session.organisationId]
      ),
      query(
        `select id, version, created_at from document_snapshots
         where document_id = $1 and organisation_id = $2 order by version desc limit 20`,
        [id, session.organisationId]
      ),
    ]);

    return ok({
      document: docRes.rows[0],
      updates: updatesRes.rows,
      snapshots: snapshotsRes.rows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("documents.edit", resolveOrgIdFromRequest(request));
    const parsed = patchDocSchema.parse(await request.json());
    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const safeHtml = parsed.contentHtml !== undefined ? sanitizeRichTextHtml(parsed.contentHtml) : null;

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `select d.id, d.version from documents d
         left join projects p on p.id = d.project_id
         where d.id = $1 and d.organisation_id = $2 and d.archived_at is null and ${DOC_VISIBILITY_SQL}
         for update of d`,
        [id, session.organisationId, session.userId, isPrivileged, session.role]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Document not found or access denied", status: 404 as const };

      if (parsed.version !== undefined && parsed.version !== existing.version) {
        return { error: "Document was updated by someone else. Refresh and try again.", status: 409 as const };
      }

      const updated = await client.query(
        `update documents set
           title = coalesce($3, title),
           content_html = coalesce($4, content_html),
           content_text = coalesce($5, content_text),
           version = version + 1,
           updated_by = $6
         where id = $1 and organisation_id = $2
         returning *`,
        [id, session.organisationId, parsed.title ?? null, safeHtml, parsed.contentText ?? null, session.userId]
      );

      if (parsed.yjsUpdateBase64) {
        await client.query(
          `insert into document_updates (organisation_id, document_id, update_base64, author_id)
           values ($1,$2,$3,$4)`,
          [session.organisationId, id, parsed.yjsUpdateBase64, session.userId]
        );
      }

      if (safeHtml !== null && updated.rows[0].version % 5 === 0) {
        await client.query(
          `insert into document_snapshots (organisation_id, document_id, version, content_html, created_by)
           values ($1,$2,$3,$4,$5) on conflict (document_id, version) do nothing`,
          [session.organisationId, id, updated.rows[0].version, safeHtml, session.userId]
        );
      }

      return { doc: updated.rows[0] };
    });

    if ("error" in result) return fail(result.error ?? "Document update failed", result.status);
    return ok(result.doc);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("documents.edit", resolveOrgIdFromRequest(request));
    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const res = await query(
      `update documents d set archived_at = now(), updated_by = $6
       where d.id = $1 and d.organisation_id = $2 and d.archived_at is null and (
         $4::boolean
         or d.created_by = $3
         or (d.visibility = 'organisation' and $5 <> 'external_guest')
         or (
           d.visibility = 'project' and d.project_id is not null and exists (
             select 1 from projects p
             where p.id = d.project_id and (
               p.owner_id = $3 or p.manager_id = $3
               or exists (select 1 from project_members pm where pm.project_id = d.project_id and pm.user_id = $3)
             )
           )
         )
       )
       returning d.id, d.title`,
      [id, session.organisationId, session.userId, isPrivileged, session.role, session.userId]
    );
    if (!res.rows[0]) return fail("Document not found or access denied", 404);
    return ok({ id: res.rows[0].id, archived: true });
  } catch (error) {
    return handleApiError(error);
  }
}
