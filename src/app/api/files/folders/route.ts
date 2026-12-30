import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(120),
  projectId: z.string().uuid().nullable().optional(),
  parentFolderId: z.string().uuid().nullable().optional(),
  visibility: z.enum(["organisation", "team", "department", "private"]).default("organisation"),
});

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("files.read", resolveOrgIdFromRequest(request));
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId");
    const includeTrash = url.searchParams.get("includeTrash") === "true";

    if (projectId) {
      const accessible = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!accessible) return fail("Project not found or access denied", 404);
    }

    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const params: unknown[] = [session.organisationId, session.userId, isPrivileged, session.role];
    const filters = [
      "organisation_id = $1",
      includeTrash ? "deleted_at is not null" : "deleted_at is null",
      `(
        $3::boolean
        or created_by = $2
        or (visibility = 'organisation' and $4 <> 'external_guest')
        or (visibility = 'team' and project_id is not null and exists (
          select 1 from project_members pm where pm.project_id = folders.project_id and pm.user_id = $2
        ))
      )`,
    ];
    if (projectId) {
      params.push(projectId);
      filters.push(`project_id = $${params.length}`);
    }

    const res = await query(
      `select id, project_id, parent_folder_id, original_parent_folder_id, name, visibility, is_starred, deleted_at, created_at
       from folders
       where ${filters.join(" and ")}
       order by name asc`,
      params
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("files.upload", resolveOrgIdFromRequest(request));
    const parsed = createFolderSchema.parse(await request.json());

    if (parsed.projectId) {
      const accessible = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!accessible) return fail("Project not found or access denied", 404);
    }

    if (parsed.parentFolderId) {
      const okParent = await assertResourceInOrg("folders", parsed.parentFolderId, session.organisationId);
      if (!okParent) return fail("Parent folder not found in active organisation", 404);
    }

    const visibility = parsed.projectId && parsed.visibility === "organisation" ? "team" : parsed.visibility;

    const res = await query(
      `insert into folders (organisation_id, project_id, parent_folder_id, name, visibility, created_by)
       values ($1,$2,$3,$4,$5,$6) returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.parentFolderId ?? null,
        parsed.name,
        visibility,
        session.userId,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
