import { NextResponse } from "next/server";
import { z } from "zod";
import { getPool } from "@/lib/db";

export const projectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  organizationId: z.string().uuid().optional(),
});

export async function GET(request: Request) {
  const pool = getPool();
  if (!pool) return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });

  const url = new URL(request.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "50"), 100);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? "0"), 0);
  const result = await pool.query(
    `select id, organization_id, name, description, status, start_date, due_date, created_at, updated_at
     from projects order by updated_at desc limit $1 offset $2`,
    [limit, offset]
  );
  return NextResponse.json({ data: result.rows, pagination: { limit, offset } });
}

export async function POST(request: Request) {
  const pool = getPool();
  if (!pool) return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });

  const parsed = projectSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
  }

  const result = await pool.query(
    `insert into projects (organization_id, name, description)
     values ($1, $2, $3)
     returning id, organization_id, name, description, status, created_at, updated_at`,
    [parsed.data.organizationId ?? null, parsed.data.name, parsed.data.description ?? null]
  );
  return NextResponse.json({ data: result.rows[0] }, { status: 201 });
}
