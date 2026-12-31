import crypto from "crypto";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Clock, CheckCircle2, FolderKanban } from "lucide-react";
import { query } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { AmbientMeshBackdrop, BorderBeam, GlassPanel, MagicShimmerPill } from "@/components/ui/magic-ui";
import { ThreeScene } from "@/components/ui/three-scene";

interface SharePayload {
  pid: string;
  oid: string;
  exp: number;
}

function verifyToken(token: string, secret: string): SharePayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SharePayload;
    if (!parsed.pid || !parsed.oid || !parsed.exp || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function SharedProjectContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const payload = verifyToken(token, getServerEnv().signingSecret);
  if (!payload) notFound();

  const projRes = await query<{
    name: string;
    project_code: string | null;
    status: string;
    progress_percent: number;
    due_date: string | null;
    description: string | null;
    total_tasks: number;
    completed_tasks: number;
  }>(
    `select p.name, p.project_code, p.status, p.progress_percent, p.due_date, p.description,
            (select count(*)::int from tasks t where t.project_id = p.id) as total_tasks,
            (select count(*)::int from tasks t where t.project_id = p.id and t.status in ('done','completed')) as completed_tasks
     from projects p
     where p.id = $1 and p.organization_id = $2
     limit 1`,
    [payload.pid, payload.oid]
  );

  const project = projRes.rows[0];
  if (!project) notFound();

  const pct = Math.min(100, Math.round(Number(project.progress_percent ?? 0)));

  return (
    <GlassPanel elevated className="relative z-10 w-full max-w-xl p-8">
      <BorderBeam duration={8} />
      <div className="flex items-center justify-between gap-2">
        <MagicShimmerPill>Live Status Snapshot</MagicShimmerPill>
        <span className="font-mono text-[10px] text-[var(--text-subtle)]">
          {project.project_code ?? "PRJ"}
        </span>
      </div>

      <h1 className="mt-4 text-2xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
        {project.name}
      </h1>
      {project.description && (
        <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{project.description}</p>
      )}

      <div className="mt-6 rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)]/70 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-main)]">Overall completion</span>
          <span className="font-mono font-semibold text-[var(--primary-ink)]">{pct}%</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full transition-[width] duration-700"
            style={{ width: `${pct}%`, background: "var(--primary)" }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)]/60 p-3">
          <FolderKanban className="mx-auto h-4 w-4 text-[var(--primary-ink)]" />
          <p className="mt-1.5 font-semibold capitalize text-[var(--text-main)]">
            {project.status.replace(/_/g, " ")}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">Status</p>
        </div>
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)]/60 p-3">
          <CheckCircle2 className="mx-auto h-4 w-4 text-[var(--success)]" />
          <p className="mt-1.5 font-mono font-semibold text-[var(--text-main)]">
            {project.completed_tasks}/{project.total_tasks}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">Tasks done</p>
        </div>
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)]/60 p-3">
          <Clock className="mx-auto h-4 w-4 text-[var(--text-muted)]" />
          <p className="mt-1.5 font-mono font-semibold text-[var(--text-main)]">
            {project.due_date ? new Date(project.due_date).toLocaleDateString() : "TBD"}
          </p>
          <p className="text-[10px] text-[var(--text-subtle)]">Target date</p>
        </div>
      </div>

      <p className="mt-6 text-center font-mono text-[10px] text-[var(--text-subtle)]">
        Read-only snapshot · Expires {new Date(payload.exp).toLocaleDateString()} · Peerup Collective
      </p>
    </GlassPanel>
  );
}

export default function SharedProjectStatusPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <main id="main-content" className="relative grid min-h-screen place-items-center overflow-hidden bg-[var(--bg-app)] px-4 py-12">
      <AmbientMeshBackdrop intensity="hero" />
      <ThreeScene variant="hero" className="fixed inset-0 z-0 opacity-75" />
      <Suspense fallback={<div className="relative z-10 h-72 w-full max-w-xl animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />}>
        <SharedProjectContent params={params} />
      </Suspense>
    </main>
  );
}
