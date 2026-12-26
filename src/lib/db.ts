import { Pool } from "pg";

declare global {
  var orbitPool: Pool | undefined;
}

export function getPool() {
  if (!process.env.DATABASE_URL) return null;

  if (!global.orbitPool) {
    global.orbitPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
      max: 10,
    });
  }

  return global.orbitPool;
}
