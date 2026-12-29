import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createIntakeSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional(),
  projectId: z.string().uuid().nullable().optional(),
  source: z.enum(["internal", "customer", "email", "form", "slack", "github"]).default("internal"),
  requesterName: z.string().trim().max(120).optional(),
  requesterEmail: z.string().email().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
});

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const status = new URL(request.url).searchParams.get("status");
    const params: unknown[] = [session.organisationId];
    let filter = "";
    if (status && ["triage", "accepted", "declined", "duplicate"].includes(status)) {
      params.push(status);
      filter = `and i.status = $${params.length}`;
    }

    const res = await query(
      `select i.*, p.name as project_name, pr.display_name as triaged_by_name
       from intake_items i
       left join projects p on p.id = i.project_id
       left join profiles pr on pr.id = i.triaged_by
       where i.organisation_id = $1 ${filter}
       order by
         case i.status when 'triage' then 0 else 1 end,
         case i.priority when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
         i.created_at desc
       limit 200`,
      params
    );
    return ok(res.rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const parsed = createIntakeSchema.parse(await request.json());

    if (parsed.projectId) {
      const okProject = await isProjectAccessible({
        organisationId: session.organisationId,
        projectId: parsed.projectId,
        userId: session.userId,
        role: session.role,
      });
      if (!okProject) return fail("Project not found or access denied", 404);
    }

    const res = await query(
      `insert into intake_items (
        organisation_id, project_id, title, description, source,
        requester_name, requester_email, priority, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.title,
        parsed.description ?? null,
        parsed.source,
        parsed.requesterName ?? session.displayName ?? null,
        parsed.requesterEmail ?? session.email ?? null,
        parsed.priority,
        session.userId,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
