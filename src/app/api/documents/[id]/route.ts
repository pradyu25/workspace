import { fail, handleApiError, ok } from "@/lib/api/response";
import { documentSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { sanitizeRichTextHtml } from "@/lib/domain/security";
import { z } from "zod";

const patchDocSchema = documentSchema.partial().extend({
  yjsUpdateBase64: z.string().max(500_000).optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));

    const [docRes, updatesRes, snapshotsRes] = await Promise.all([
      query(`select * from documents where id = $1 and organisation_id = $2`, [id, session.organisationId]),
      query(
        `select id, update_base64, author_id, created_at
         from document_updates where document_id = $1 and organisation_id = $2
         order by id asc limit 500`,
        [id, session.organisationId]
      ),
      query(
        `select id, version, created_at from document_snapshots
         where document_id = $1 and organisation_id = $2 order by version desc limit 20`,
        [id, session.organisationId]
      ),
    ]);

    if (!docRes.rows[0]) return fail("Document not found", 404);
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

    const safeHtml = parsed.contentHtml !== undefined ? sanitizeRichTextHtml(parsed.contentHtml) : null;
    const updated = await query(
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
    if (!updated.rows[0]) return fail("Document not found", 404);

    if (parsed.yjsUpdateBase64) {
      await query(
        `insert into document_updates (organisation_id, document_id, update_base64, author_id)
         values ($1,$2,$3,$4)`,
        [session.organisationId, id, parsed.yjsUpdateBase64, session.userId]
      );
    }

    if (safeHtml !== null && updated.rows[0].version % 5 === 0) {
      await query(
        `insert into document_snapshots (organisation_id, document_id, version, content_html, created_by)
         values ($1,$2,$3,$4,$5) on conflict (document_id, version) do nothing`,
        [session.organisationId, id, updated.rows[0].version, safeHtml, session.userId]
      );
    }

    return ok(updated.rows[0]);
  } catch (error) {
    return handleApiError(error);
  }
}
