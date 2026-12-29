import { fail, handleApiError, ok, parsePagination } from "@/lib/api/response";
import { documentSchema } from "@/lib/api/schemas";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { sanitizeRichTextHtml } from "@/lib/domain/security";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const projectId = new URL(request.url).searchParams.get("projectId");
    const { limit, offset } = parsePagination(request, 50, 100);
    const isPrivileged = session.role === "owner" || session.role === "super_admin";

    const params: unknown[] = [session.organisationId, limit, offset, session.userId, isPrivileged, session.role];
    const filters = [
      "d.organisation_id = $1",
      "d.archived_at is null",
      `(
        $5::boolean
        or d.created_by = $4
        or (d.visibility = 'organisation' and $6 <> 'external_guest')
        or (
          d.visibility = 'project' and d.project_id is not null and (
            p.owner_id = $4 or p.manager_id = $4
            or exists (select 1 from project_members pm where pm.project_id = d.project_id and pm.user_id = $4)
          )
        )
      )`,
    ];
    if (projectId) {
      params.push(projectId);
      filters.push(`d.project_id = $${params.length}`);
    }

    const res = await query(
      `select d.id, d.project_id, d.title, d.category, d.version, d.visibility, d.updated_at, d.created_at
       from documents d
       left join projects p on p.id = d.project_id
       where ${filters.join(" and ")}
       order by d.updated_at desc limit $2 offset $3`,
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

    if (parsed.projectId) {
      const okProject = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!okProject) return fail("Project not found or access denied", 404);
    }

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
