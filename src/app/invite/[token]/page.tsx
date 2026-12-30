"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Clock, MailCheck, ShieldX, UserPlus } from "lucide-react";
import { motion } from "motion/react";
import { Badge, BrandMark, Button } from "@/components/ui/primitives";
import {
  AmbientMeshBackdrop,
  BorderBeam,
  GlassPanel,
  MagicShimmerPill,
  TiltCard3D,
} from "@/components/ui/magic-ui";
import { ThreeScene } from "@/components/ui/three-scene";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/client";

interface InvitePreview {
  status: "valid" | "expired" | "revoked" | "accepted";
  organisationName: string;
  roleKey: string;
  maskedEmail: string;
  expiresAt: string;
  signedIn: boolean;
  emailMatches: boolean;
  currentEmail: string | null;
}

function AcceptInviteContent() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [acceptedMsg, setAcceptedMsg] = useState("");
  const [acceptError, setAcceptError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/invitations/preview?token=${encodeURIComponent(params.token)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setLoadError(body.error ?? "This invitation link is invalid.");
        else setPreview(body.data);
      })
      .catch(() => {
        if (active) setLoadError("Unable to verify invitation link right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.token]);

  async function accept() {
    setBusy(true);
    setAcceptError("");
    try {
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: params.token }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to accept invitation");
      setAcceptedMsg(`Welcome to ${preview?.organisationName ?? "the workspace"}! Redirecting...`);
      window.setTimeout(() => router.replace("/workspace"), 1000);
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : "Unable to accept invitation");
    } finally {
      setBusy(false);
    }
  }

  async function switchAccount() {
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        await createClient().auth.signOut();
      }
    } finally {
      router.replace(`/login?next=${encodeURIComponent(`/invite/${params.token}`)}`);
    }
  }

  const nextParam = encodeURIComponent(`/invite/${params.token}`);
  const roleLabel = preview
    ? ROLE_LABELS[preview.roleKey as keyof typeof ROLE_LABELS] ?? preview.roleKey.replace(/_/g, " ")
    : "Member";

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-10 w-full max-w-md"
    >
      <TiltCard3D maxTilt={4} className="rounded-2xl">
        <GlassPanel elevated className="p-8">
          <BorderBeam duration={6} />
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark size={34} />
              <span className="text-sm font-semibold tracking-[-0.015em]">Peerup Collective</span>
            </div>
            <ThemeToggle compact />
          </div>

        {loading ? (
          <div className="space-y-3 py-6">
            <div className="h-6 w-2/3 animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="h-4 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
          </div>
        ) : loadError || !preview ? (
          <div className="py-4 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
              <ShieldX className="h-5 w-5" />
            </span>
            <h1 className="mt-4 text-lg font-semibold">Invitation unavailable</h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              {loadError || "This link could not be found."}
            </p>
            <Link href="/login" className="mt-6 inline-block w-full">
              <Button className="w-full" variant="secondary">Go to sign in</Button>
            </Link>
          </div>
        ) : preview.status !== "valid" ? (
          <div className="py-4 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--warning-soft)] text-[var(--warning)]">
              {preview.status === "accepted" ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
            </span>
            <h1 className="mt-4 text-lg font-semibold capitalize">Invitation {preview.status}</h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              {preview.status === "accepted"
                ? `This invite to ${preview.organisationName} has already been used.`
                : preview.status === "revoked"
                ? `This invite to ${preview.organisationName} was revoked by an administrator.`
                : `This invite to ${preview.organisationName} expired on ${new Date(preview.expiresAt).toLocaleDateString()}.`}
            </p>
            <Link href="/login" className="mt-6 inline-block w-full">
              <Button className="w-full">{preview.status === "accepted" ? "Sign in to workspace" : "Back to sign in"}</Button>
            </Link>
          </div>
        ) : (
          <div>
            <div className="mb-1">
              <MagicShimmerPill>Workspace Invitation</MagicShimmerPill>
            </div>
            <Badge tone="neutral" className="sr-only">Workspace Invitation</Badge>
            <h1 className="mt-3 text-2xl font-semibold leading-tight tracking-[-0.025em]">
              Join {preview.organisationName}
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
              You have been invited as{" "}
              <span className="font-semibold text-[var(--text-main)]">{roleLabel}</span>.
            </p>

            <div className="mt-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)]/75 p-3.5 text-xs backdrop-blur-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-subtle)]">
                  <MailCheck className="h-3.5 w-3.5" /> Bound email
                </span>
                <span className="font-mono font-medium text-[var(--text-main)]">{preview.maskedEmail}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-subtle)]">
                  <Clock className="h-3.5 w-3.5" /> Expires
                </span>
                <span className="font-mono text-[var(--text-muted)]">
                  {new Date(preview.expiresAt).toLocaleDateString()}
                </span>
              </div>
            </div>

            {acceptedMsg && (
              <p role="status" className="mt-4 rounded-lg border border-[var(--success)]/25 bg-[var(--success-soft)] p-3 text-xs text-[var(--success)]">
                {acceptedMsg}
              </p>
            )}
            {acceptError && (
              <p role="alert" className="mt-4 rounded-lg border border-[var(--danger)]/25 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
                {acceptError}
              </p>
            )}

            <div className="mt-6 space-y-2.5">
              {!preview.signedIn ? (
                <>
                  <Link href={`/login?next=${nextParam}`} className="block">
                    <Button size="lg" className="w-full">
                      Sign in to accept
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href={`/signup?next=${nextParam}`} className="block">
                    <Button size="lg" variant="secondary" className="w-full">
                      <UserPlus className="h-4 w-4" />
                      Create account to join
                    </Button>
                  </Link>
                </>
              ) : preview.emailMatches ? (
                <>
                  <p className="text-center text-xs text-[var(--text-subtle)]">
                    Signed in as <span className="font-medium text-[var(--text-main)]">{preview.currentEmail}</span>
                  </p>
                  <Button size="lg" className="w-full" onClick={() => void accept()} disabled={busy || Boolean(acceptedMsg)}>
                    {busy ? "Joining workspace..." : "Accept & enter workspace"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-3 text-xs text-[var(--warning)]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Signed in as <strong>{preview.currentEmail}</strong>, which does not match the invited email{" "}
                      <strong>{preview.maskedEmail}</strong>.
                    </span>
                  </div>
                  <Button size="lg" variant="secondary" className="w-full" onClick={() => void switchAccount()}>
                    Switch account
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
        </GlassPanel>
      </TiltCard3D>
    </motion.div>
  );
}

export default function AcceptInvitePage() {
  return (
    <main id="main-content" className="relative grid min-h-screen place-items-center overflow-hidden bg-[var(--bg-app)] px-4 py-10">
      <AmbientMeshBackdrop intensity="hero" />
      <ThreeScene variant="hero" className="fixed inset-0 z-0 opacity-85" />
      <Suspense fallback={<div className="relative z-10 h-72 w-full max-w-md animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />}>
        <AcceptInviteContent />
      </Suspense>
    </main>
  );
}
