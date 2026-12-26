import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function GET() {
  const pool = getPool();
  if (!pool) {
    return NextResponse.json({ status: "configuration_required", database: "not_configured" }, { status: 503 });
  }

  try {
    await pool.query("select 1");
    return NextResponse.json({ status: "ok", database: "connected" });
  } catch (error) {
    return NextResponse.json({
      status: "error",
      database: "unavailable",
      message: error instanceof Error ? error.message : "Database connection failed",
    }, { status: 503 });
  }
}
