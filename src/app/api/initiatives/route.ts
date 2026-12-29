import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { isProjectAccessible, requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";

const createInitiativeSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(["planned", "on_track", "at_risk", "off_track", "completed"]).default("on_track"),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const createKeyResultSchema = z.object({
  initiativeId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  linkedProjectId: z.string().uuid().nullable().optional(),
  unit: z.string().trim().max(16).default("%"),
  startValue: z.number().default(0),
  currentValue: z.number().default(0),
  targetValue: z.number().default(100),
});

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const [initRes, krRes] = await Promise.all([
      query(
        `select i.*, p.display_name as owner_name
         from initiatives i
         left join profiles p on p.id = i.owner_id
         where i.organisation_id = $1
         order by i.created_at desc`,
        [session.organisationId]
      ),
      query(
        `select kr.*, pr.name as linked_project_name, pr.progress_percent as linked_project_progress
         from key_results kr
         left join projects pr on pr.id = kr.linked_project_id
         where kr.organisation_id = $1
         order by kr.created_at asc`,
        [session.organisationId]
      ),
    ]);

    const items = initRes.rows.map((init) => {
      const krs = krRes.rows.filter((k) => k.initiative_id === init.id);
      const computed =
        krs.length === 0
          ? Number(init.progress_percent ?? 0)
          : krs.reduce((sum, kr) => {
              if (kr.linked_project_progress !== null && kr.linked_project_progress !== undefined) {
                return sum + Number(kr.linked_project_progress);
              }
              const span = Number(kr.target_value) - Number(kr.start_value);
              const pct =
                span === 0
                  ? 0
                  : Math.min(100, Math.max(0, ((Number(kr.current_value) - Number(kr.start_value)) / span) * 100));
              return sum + pct;
            }, 0) / krs.length;

      return { ...init, computed_progress: Math.round(computed), key_results: krs };
    });

    return ok(items);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("projects.edit", resolveOrgIdFromRequest(request));
    const raw = (await request.json()) as { kind?: "initiative" | "key_result" } & Record<string, unknown>;

    if (raw.kind === "key_result") {
      const parsed = createKeyResultSchema.parse(raw);
      const initCheck = await query(`select id from initiatives where id = $1 and organisation_id = $2`, [
        parsed.initiativeId,
        session.organisationId,
      ]);
      if (!initCheck.rows[0]) return fail("Initiative not found", 404);

      if (parsed.linkedProjectId) {
        const okProj = await isProjectAccessible({
          organisationId: session.organisationId,
          projectId: parsed.linkedProjectId,
          userId: session.userId,
          role: session.role,
        });
        if (!okProj) return fail("Linked project not found or access denied", 404);
      }

      const res = await query(
        `insert into key_results (
          organisation_id, initiative_id, linked_project_id, title, unit, start_value, current_value, target_value
        ) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
        [
          session.organisationId,
          parsed.initiativeId,
          parsed.linkedProjectId ?? null,
          parsed.title,
          parsed.unit,
          parsed.startValue,
          parsed.currentValue,
          parsed.targetValue,
        ]
      );
      return ok(res.rows[0], 201);
    }

    const parsed = createInitiativeSchema.parse(raw);
    const res = await query(
      `insert into initiatives (organisation_id, title, description, status, owner_id, target_date)
       values ($1,$2,$3,$4,$5,$6) returning *`,
      [
        session.organisationId,
        parsed.title,
        parsed.description ?? null,
        parsed.status,
        session.userId,
        parsed.targetDate ?? null,
      ]
    );
    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
