import { describe, expect, it } from "vitest";
import pg from "pg";

const runDbTests = Boolean(process.env.DATABASE_URL);

describe.skipIf(!runDbTests)("PostgreSQL multi-tenant isolation & RLS (requires DATABASE_URL)", () => {
  it("enforces row level security on all public application tables", async () => {
    const client = new pg.Client({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    });
    await client.connect();
    const res = await client.query(`
      select tablename, rowsecurity from pg_tables where schemaname = 'public'
    `);
    await client.end();
    const unprotected = res.rows.filter((r) => !r.rowsecurity && r.tablename !== "_peerup_migrations");
    expect(unprotected).toEqual([]);
  });
});
