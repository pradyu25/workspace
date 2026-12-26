import { NextResponse } from "next/server";
import { z } from "zod";
import { getPool } from "@/lib/db";

export const taskSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(["todo", "in_progress", "in_review", "done", "cancelled"]).default("todo"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: z.string().datetime().optional(),
});

export async function GET(request: Request) {
  const pool = getPool();
  if (!pool) return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });

  const projectId = new URL(request.url).searchParams.get("projectId");
  const result = projectId
    ? await pool.query(
        `select id, project_id, title, description, status, priority, due_date, created_at, updated_at
         from tasks where project_id = $1 order by position, created_at`,
        [projectId]
      )
    : await pool.query(
        `select id, project_id, title, description, status, priority, due_date, created_at, updated_at
         from tasks order by created_at desc limit 200`
      );
  return NextResponse.json({ data: result.rows });
}

export async function POST(request: Request) {
  const pool = getPool();
  if (!pool) return NextResponse.json({ error: "DATABASE_URL is not configured" }, { status: 503 });

  const parsed = taskSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
  }

  const result = await pool.query(
    `insert into tasks (project_id, title, description, status, priority, due_date)
     values ($1, $2, $3, $4, $5, $6)
     returning id, project_id, title, description, status, priority, due_date, created_at, updated_at`,
    [parsed.data.projectId, parsed.data.title, parsed.data.description ?? null, parsed.data.status, parsed.data.priority, parsed.data.dueDate ?? null]
  );
  return NextResponse.json({ data: result.rows[0] }, { status: 201 });
}
