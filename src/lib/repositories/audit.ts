import type { PoolClient } from "pg";
import { query } from "@/lib/db";

export async function recordAuditEvent(
  params: {
    organisationId: string | null;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    previousState?: unknown;
    newState?: unknown;
    outcome?: string;
    reason?: string | null;
    correlationId?: string | null;
    metadata?: Record<string, unknown>;
  },
  txClient?: PoolClient
) {
  const runner = txClient ? txClient.query.bind(txClient) : query;
  try {
    await runner(
      `insert into audit_events (
        organisation_id, actor_id, action, entity_type, entity_id,
        previous_state, new_state, outcome, reason, correlation_id, metadata
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        params.organisationId,
        params.actorId,
        params.action,
        params.entityType,
        params.entityId ?? null,
        params.previousState ? JSON.stringify(params.previousState) : null,
        params.newState ? JSON.stringify(params.newState) : null,
        params.outcome ?? "success",
        params.reason ?? null,
        params.correlationId ?? crypto.randomUUID(),
        JSON.stringify(params.metadata ?? {}),
      ]
    );
  } catch (error) {
    console.error(
      "[audit:write_failed]",
      params.action,
      error instanceof Error ? error.message : "Unknown error"
    );
  }
}
