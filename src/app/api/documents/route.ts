import { handleApiError, ok, parsePagination } from "@/lib/api/response";
import { documentSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { sanitizeRichTextHtml } from "@/lib/domain/security";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const projectId = new URL(request.url).searchParams.get("projectId");
    const { limit, offset } = parsePagination(request, 50, 100);

    const params: unknown[] = [session.organisationId, limit, offset];
    const filters = ["organisation_id = $1", "archived_at is null"];
    if (projectId) {
      params.push(projectId);
      filters.push(`project_id = $${params.length}`);
    }

    const res = await query(
      `select id, project_id, title, category, version, visibility, updated_at, created_at
       from documents where ${filters.join(" and ")}
       order by updated_at desc limit $2 offset $3`,
      params
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("documents.edit", resolveOrgIdFromRequest(request));
    const parsed = documentSchema.parse(await request.json());
    const safeHtml = sanitizeRichTextHtml(parsed.contentHtml);

    const res = await query(
      `insert into documents (
        organisation_id, project_id, title, category, content_html, content_text,
        visibility, created_by, updated_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$8) returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.title,
        parsed.category,
        safeHtml,
        parsed.contentText,
        parsed.visibility,
        session.userId,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
