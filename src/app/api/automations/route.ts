import { handleApiError, ok } from "@/lib/api/response";
import { automationRuleSchema } from "@/lib/api/schemas";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { recordAuditEvent } from "@/lib/repositories/audit";

export async function GET(request: Request) {
  try {
    const session = await requireOrgPermission("org.read", resolveOrgIdFromRequest(request));
    const [rulesRes, logsRes] = await Promise.all([
      query(
        `select * from automation_rules where organisation_id = $1 order by created_at desc`,
        [session.organisationId]
      ),
      query(
        `select id, rule_id, trigger_event, status, error_message, executed_at
         from automation_execution_logs where organisation_id = $1
         order by executed_at desc limit 50`,
        [session.organisationId]
      ),
    ]);
    return ok({ rules: rulesRes.rows, logs: logsRes.rows });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireOrgPermission("automations.manage", resolveOrgIdFromRequest(request));
    const parsed = automationRuleSchema.parse(await request.json());

    const res = await query(
      `insert into automation_rules (
        organisation_id, project_id, name, trigger_event, conditions, actions,
        is_enabled, max_runs_per_hour, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
      [
        session.organisationId,
        parsed.projectId ?? null,
        parsed.name,
        parsed.triggerEvent,
        JSON.stringify(parsed.conditions),
        JSON.stringify(parsed.actions),
        parsed.isEnabled,
        parsed.maxRunsPerHour,
        session.userId,
      ]
    );

    await recordAuditEvent({
      organisationId: session.organisationId,
      actorId: session.userId,
      action: "automation.created",
      entityType: "automation_rule",
      entityId: res.rows[0].id,
      newState: { name: parsed.name, triggerEvent: parsed.triggerEvent },
    });

    return ok(res.rows[0], 201);
  } catch (error) {
    return handleApiError(error);
  }
}
