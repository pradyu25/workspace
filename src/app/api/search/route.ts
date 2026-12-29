import { handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
    if (q.length < 2) return ok({ projects: [], tasks: [], documents: [], files: [], members: [] });

    const like = `%${q}%`;
    const [projects, tasks, documents, files, members] = await Promise.all([
      query(
        `select id, name, status from projects
         where organization_id = $1 and archived_at is null
           and (name ilike $2 or coalesce(description,'') ilike $2)
           and (visibility = 'organisation' or owner_id = $3 or manager_id = $3
             or exists (select 1 from project_members pm where pm.project_id = projects.id and pm.user_id = $3))
         limit 10`,
        [session.organisationId, like, session.userId]
      ),
      query(
        `select t.id, t.project_id, t.team_id, t.is_daily, t.title, t.status from tasks t
         left join projects p on p.id = t.project_id
         where coalesce(t.organisation_id, p.organization_id) = $1
           and (t.title ilike $2 or coalesce(t.description,'') ilike $2)
         limit 10`,
        [session.organisationId, like]
      ),
      query(
        `select id, title, category from documents
         where organisation_id = $1 and archived_at is null
           and (title ilike $2 or content_text ilike $2)
         limit 10`,
        [session.organisationId, like]
      ),
      query(
        `select id, name, mime_type from files
         where organisation_id = $1 and deleted_at is null and name ilike $2
           and (visibility = 'organisation' or uploaded_by = $3
             or exists (select 1 from file_permissions fp where fp.file_id = files.id and fp.user_id = $3 and fp.can_view))
         limit 10`,
        [session.organisationId, like, session.userId]
      ),
      query(
        `select p.id, p.display_name, p.email, om.role from organisation_members om
         join profiles p on p.id = om.user_id
         where om.organisation_id = $1 and om.status = 'active'
           and (coalesce(p.display_name,'') ilike $2 or coalesce(p.email,'') ilike $2)
         limit 10`,
        [session.organisationId, like]
      ),
    ]);

    return ok({
      projects: projects.rows,
      tasks: tasks.rows,
      documents: documents.rows,
      files: files.rows,
      members: members.rows,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
