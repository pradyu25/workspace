import { handleApiError, ok, parsePagination } from "@/lib/api/response";
import { projectSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { evaluateDeadline } from "@/lib/domain/deadlines";
import { recordAuditEvent } from "@/lib/repositories/audit";

export { projectSchema };

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const { limit, offset } = parsePagination(request, 50, 100);
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const includeArchived = url.searchParams.get("includeArchived") === "true";

    const params: unknown[] = [session.organisationId, session.userId, session.role, limit, offset];
    const filters: string[] = [
      "p.organization_id = $1",
      "(p.visibility = 'organisation' or p.owner_id = $2 or p.manager_id = $2 or $3 in ('owner','super_admin') or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = $2))",
    ];

    if (!includeArchived) filters.push("p.archived_at is null");
    if (status) {
      params.push(status);
      filters.push(`p.status = $${params.length}`);
    }

    const result = await query(
      `select p.id, p.organization_id, p.project_code, p.name, p.description, p.client_name,
              p.status, p.priority, p.start_date, p.due_date, p.original_due_date,
              p.progress_method, p.progress_percent, p.visibility, p.tags,
              p.requires_closure_approval, p.closure_approved_at, p.archived_at,
              p.completed_at, p.created_at, p.updated_at
       from projects p
       where ${filters.join(" and ")}
       order by p.updated_at desc
       limit $4 offset $5`,
      params
    );

    const enriched = result.rows.map((row) => ({
      ...row,
      schedule: evaluateDeadline({
        dueDate: row.due_date,
        originalDueDate: row.original_due_date,
        completedAt: row.completed_at,
        timezone: session.timezone,
        progressPercent: Number(row.progress_percent ?? 0),
      }),
    }));

    return ok(enriched, 200, { pagination: { limit, offset } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = projectSchema.parse(body);
    const session = await requireOrgPermission(
      "projects.create",
      parsed.organizationId ?? resolveOrgIdFromRequest(request)
    );

    const projectCode = parsed.projectCode || `PRJ-${Math.floor(1000 + Math.random() * 9000)}`;
    const result = await query(
      `insert into projects (
        organization_id, project_code, name, description, client_name, department_id,
        owner_id, manager_id, status, priority, start_date, due_date, original_due_date,
        budget, estimated_hours, progress_method, visibility, requires_closure_approval, tags
      ) values ($1,$2,$3,$4,$5,$6,$7,$7,$8,$9,$10,$11,$11,$12,$13,$14,$15,$16,$17)
      returning id, organization_id, project_code, name, description, client_name,
                status, priority, start_date, due_date, original_due_date,
                progress_method, progress_percent, visibility, tags, created_at, updated_at`,
      [
        session.organisationId,
        projectCode,
        parsed.name,
        parsed.description ?? null,
        parsed.clientName ?? null,
        parsed.departmentId ?? null,
        session.userId,
        parsed.status,
        parsed.priority,
        parsed.startDate ?? null,
        parsed.dueDate ?? null,
        parsed.budget ?? null,
        parsed.estimatedHours,
        parsed.progressMethod,
        parsed.visibility,
        parsed.requiresClosureApproval,
        parsed.tags,
      ]
    );

    const created = result.rows[0];
    await Promise.all([
      query(
        `insert into project_members (organisation_id, project_id, user_id, project_role)
         values ($1, $2, $3, 'manager') on conflict do nothing`,
        [session.organisationId, created.id, session.userId]
      ),
      query(
        `insert into folders (organisation_id, project_id, name, visibility, created_by)
         select $1, $2, f.name, 'project', $3
         from unnest($4::text[]) as f(name)`,
        [
          session.organisationId,
          created.id,
          session.userId,
          ["Briefs", "Deliverables", "Meetings", "Assets"],
        ]
      ),
      (async () => {
        const chRes = await query<{ id: string }>(
          `insert into channels (organisation_id, project_id, kind, name, description, created_by)
           values ($1, $2, 'project', $3, $4, $5) returning id`,
          [
            session.organisationId,
            created.id,
            created.name,
            `Dedicated channel for ${created.name}`,
            session.userId,
          ]
        );
        if (chRes.rows[0]?.id) {
          await query(
            `insert into channel_memberships (organisation_id, channel_id, user_id, role)
             values ($1, $2, $3, 'owner') on conflict do nothing`,
            [session.organisationId, chRes.rows[0].id, session.userId]
          );
        }
      })(),
    ]);

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "project.created",
      entityType: "project",
      entityId: created.id,
      newState: { name: created.name, status: created.status },
    });

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
