import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required to apply migrations.");
  process.exit(1);
}

const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
});

await client.connect();
await client.query(`
  create table if not exists _peerup_migrations (
    filename text primary key,
    applied_at timestamptz not null default now()
  );
`);

for (const file of files) {
  const existing = await client.query(`select 1 from _peerup_migrations where filename = $1`, [file]);
  if (existing.rowCount > 0) {
    console.log(`skip: ${file}`);
    continue;
  }
  const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
  console.log(`applying: ${file}`);
  await client.query("begin");
  try {
    await client.query(sql);
    await client.query(`insert into _peerup_migrations (filename) values ($1)`, [file]);
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    console.error(`failed: ${file}`, err);
    process.exit(1);
  }
}

await client.end();
console.log("All migrations applied successfully.");
