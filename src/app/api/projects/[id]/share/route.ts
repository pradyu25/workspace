import crypto from "crypto";
import { z } from "zod";
import { fail, handleApiError, ok } from "@/lib/api/response";
import { requireOrgPermission, resolveOrgIdFromRequest } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { getServerEnv, publicEnv } from "@/lib/env";

const shareSchema = z.object({
  expiresInDays: z.number().int().min(1).max(30).optional().default(7),
});

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await requireOrgPermission("projects.read", resolveOrgIdFromRequest(request));
    const parsed = shareSchema.parse(await request.json().catch(() => ({})));

    const projRes = await query<{ id: string; name: string }>(
      `select id, name from projects where id = $1 and organization_id = $2 limit 1`,
      [id, session.organisationId]
    );
    if (!projRes.rows[0]) {
      return fail("Project not found", 404);
    }

    const exp = Date.now() + parsed.expiresInDays * 86_400_000;
    const payload = {
      pid: id,
      oid: session.organisationId,
      exp,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = signPayload(payloadB64, getServerEnv().signingSecret);
    const token = `${payloadB64}.${sig}`;
    const shareUrl = `${publicEnv.appUrl.replace(/\/$/, "")}/share/project/${token}`;

    return ok({
      shareUrl,
      expiresAt: new Date(exp).toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
