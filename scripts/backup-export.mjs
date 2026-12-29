import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required for backup export.");
  process.exit(1);
}

const outDir = path.resolve(process.cwd(), process.env.BACKUP_DIR ?? "backups");
fs.mkdirSync(outDir, { recursive: true });

const tables = [
  "organisations",
  "departments",
  "teams",
  "roles",
  "projects",
  "milestones",
  "tasks",
  "task_dependencies",
  "channels",
  "files",
  "file_versions",
  "documents",
  "approval_requests",
  "automation_rules",
  "consent_records",
  "privacy_requests",
  "audit_events",
];

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
});

await client.connect();
const snapshot = { exportedAt: new Date().toISOString(), tables: {} };

for (const table of tables) {
  const res = await client.query(`select * from ${table}`);
  snapshot.tables[table] = res.rows;
}

await client.end();
const fileName = `peerup-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
const dest = path.join(outDir, fileName);
fs.writeFileSync(dest, JSON.stringify(snapshot, null, 2), "utf8");
console.log(`Exported backup metadata to ${dest}`);
