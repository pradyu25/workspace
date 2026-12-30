import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

declare global {
  var peerupPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;

  if (!global.peerupPool) {
    const sslCa = process.env.DATABASE_SSL_CA;
    const strictSsl =
      Boolean(sslCa) || process.env.DATABASE_SSL_STRICT === "true";
    const allowSelfSigned = process.env.DATABASE_SSL_ALLOW_SELF_SIGNED === "true";
    global.peerupPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.DATABASE_SSL === "true"
          ? {
              rejectUnauthorized: allowSelfSigned ? false : strictSsl,
              ...(sslCa ? { ca: sslCa } : {}),
            }
          : undefined,
      max: Math.min(Math.max(Number(process.env.DATABASE_POOL_MAX ?? "10"), 1), 25),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: Number(process.env.DATABASE_STATEMENT_TIMEOUT_MS ?? "15000"),
      query_timeout: Number(process.env.DATABASE_QUERY_TIMEOUT_MS ?? "20000"),
    });
  }

  return global.peerupPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  if (!pool) {
    throw new DatabaseNotConfiguredError();
  }
  return pool.query<T>(text, values);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = getPool();
  if (!pool) {
    throw new DatabaseNotConfiguredError();
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Executes a callback inside a transaction with transaction-local Supabase JWT claims
 * so PostgreSQL RLS policies evaluate against the authenticated user when using a
 * non-superuser application role (enable role switch with DATABASE_ENFORCE_RLS=true).
 */
export async function withTenantClient<T>(
  ctx: { userId: string; organisationId?: string | null },
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  return withTransaction(async (client) => {
    const claims = JSON.stringify({
      sub: ctx.userId,
      role: "authenticated",
      organisation_id: ctx.organisationId ?? null,
    });
    await client.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    if (process.env.DATABASE_ENFORCE_RLS === "true") {
      await client.query("set local role authenticated");
    }
    return fn(client);
  });
}

export class DatabaseNotConfiguredError extends Error {
  constructor(message = "DATABASE_URL is not configured") {
    super(message);
    this.name = "DatabaseNotConfiguredError";
  }
}
