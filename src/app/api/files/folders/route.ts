import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { assertResourceInOrg, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(120),
  projectId: z.string().uuid().nullable().optional(),
  parentFolderId: z.string().uuid().nullable().optional(),
  visibility: z.enum(["organisation", "project", "private"]).default("organisation"),
});

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("files.read", resolveOrgIdFromRequest(request));
    const isPrivileged = session.role === "owner" || session.role === "super_admin";
    const res = await query(
      `select id, project_id, parent_folder_id, name, visibility, created_at
       from folders
       where organisation_id = $1 and deleted_at is null
         and ($3::boolean or created_by = $2 or (visibility = 'organisation' and $4 <> 'external_guest'))
       order by name asc`,
      [session.organisationId, session.userId, isPrivileged, session.role]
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

    if (parsed.parentFolderId) {
      const okParent = await assertResourceInOrg("folders", parsed.parentFolderId, session.organisationId);
      if (!okParent) return fail("Parent folder not found in active organisation", 404);
    }

    const res = await query(
      `insert into folders (organisation_id, project_id, parent_folder_id, name, visibility, created_by)
       values ($1,$2,$3,$4,$5,$6) returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.parentFolderId ?? null,
        parsed.name,
        parsed.visibility,
        session.userId,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
