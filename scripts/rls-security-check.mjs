import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required to verify PostgreSQL RLS policies.");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
});

await client.connect();
const res = await client.query(`
  select tablename, rowsecurity
  from pg_tables
  where schemaname = 'public'
  order by tablename asc
`);

const disabled = res.rows.filter((r) => !r.rowsecurity && r.tablename !== "_peerup_migrations");
if (disabled.length > 0) {
  console.error("Tables WITHOUT row level security enabled:", disabled.map((r) => r.tablename));
  await client.end();
  process.exit(1);
}

console.log(`Verified RLS enabled on ${res.rows.length} public tables.`);
await client.end();
