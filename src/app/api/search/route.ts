import { handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const rawQ = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
    if (rawQ.length < 2) return ok({ projects: [], tasks: [], documents: [], files: [], members: [] });

    const escaped = rawQ.replace(/[\\%_]/g, "\\$&");
    const like = `%${escaped}%`;
    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const canSeeEmails = session.role !== "external_guest" && session.role !== "read_only";

    const [projects, tasks, documents, files, members] = await Promise.all([
      query(
        `select id, name, status from projects p
         where p.organization_id = $1 and p.archived_at is null
           and (p.name ilike $2 escape '\\' or coalesce(p.description,'') ilike $2 escape '\\')
           and (
             $4::boolean
             or p.owner_id = $3 or p.manager_id = $3
             or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $3)
             or (p.visibility = 'organisation' and $5 <> 'external_guest')
           )
         limit 10`,
        [session.organisationId, like, session.userId, isPrivileged, session.role]
      ),
      query(
        `select t.id, t.project_id, t.team_id, t.is_daily, t.title, t.status from tasks t
         left join projects p on p.id = t.project_id
         where coalesce(t.organisation_id, p.organization_id) = $1
           and (t.title ilike $2 escape '\\' or coalesce(t.description,'') ilike $2 escape '\\')
           and (
             $4::boolean
             or t.created_by = $3
             or exists (select 1 from task_assignments ta where ta.task_id = t.id and ta.user_id = $3)
             or (
               p.id is not null and (
                 p.owner_id = $3 or p.manager_id = $3
                 or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $3)
                 or (p.visibility = 'organisation' and $5 <> 'external_guest')
               )
             )
           )
         limit 10`,
        [session.organisationId, like, session.userId, isPrivileged, session.role]
      ),
      query(
        `select d.id, d.title, d.category from documents d
         left join projects p on p.id = d.project_id
         where d.organisation_id = $1 and d.archived_at is null
           and (d.title ilike $2 escape '\\' or d.content_text ilike $2 escape '\\')
           and (
             $4::boolean
             or d.created_by = $3
             or (d.visibility = 'organisation' and $5 <> 'external_guest')
             or (
               d.visibility = 'project' and d.project_id is not null and (
                 p.owner_id = $3 or p.manager_id = $3
                 or exists (select 1 from project_members pm where pm.project_id = d.project_id and pm.user_id = $3)
               )
             )
           )
         limit 10`,
        [session.organisationId, like, session.userId, isPrivileged, session.role]
      ),
      query(
        `select id, name, mime_type from files
         where organisation_id = $1 and deleted_at is null and name ilike $2 escape '\\'
           and (
             $4::boolean
             or uploaded_by = $3
             or (visibility = 'organisation' and $5 <> 'external_guest')
             or exists (select 1 from file_permissions fp where fp.file_id = files.id and fp.user_id = $3 and fp.can_view)
           )
         limit 10`,
        [session.organisationId, like, session.userId, isPrivileged, session.role]
      ),
      canSeeEmails
        ? query(
            `select p.id, p.display_name, p.email, om.role from organisation_members om
             join profiles p on p.id = om.user_id
             where om.organisation_id = $1 and om.status = 'active'
               and (coalesce(p.display_name,'') ilike $2 escape '\\' or coalesce(p.email,'') ilike $2 escape '\\')
             limit 10`,
            [session.organisationId, like]
          )
        : query(
            `select p.id, p.display_name, null::text as email, om.role from organisation_members om
             join profiles p on p.id = om.user_id
             where om.organisation_id = $1 and om.status = 'active'
               and coalesce(p.display_name,'') ilike $2 escape '\\'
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
