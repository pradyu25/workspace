import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { isSupabasePublicConfigured } from "@/lib/env";

export async function GET() {
  const pool = getPool();
  const authConfigured = isSupabasePublicConfigured();

  if (!pool) {
    return NextResponse.json(
      {
        status: "configuration_required",
        database: "not_configured",
        auth: authConfigured ? "configured" : "not_configured",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }

  try {
    await pool.query("select 1");
    return NextResponse.json({
      status: "ok",
      database: "connected",
      auth: authConfigured ? "configured" : "not_configured",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        database: "unavailable",
        auth: authConfigured ? "configured" : "not_configured",
        message: error instanceof Error ? error.message : "Database connection failed",
      },
      { status: 503 }
    );
  }
}
