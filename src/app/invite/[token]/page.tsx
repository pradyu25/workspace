"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  ShieldX,
} from "lucide-react";
import { motion } from "motion/react";
import { Badge, BrandMark, Button, Input } from "@/components/ui/primitives";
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

function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  const labels = ["Too short", "Weak", "Fair", "Strong", "Excellent"];
  return { score, label: labels[score] };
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

  // New-user onboarding fields (signed-out invitees create a password directly)
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const strength = passwordStrength(password);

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

  async function acceptExistingSession() {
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
      window.setTimeout(() => router.replace("/workspace"), 900);
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : "Unable to accept invitation");
    } finally {
      setBusy(false);
    }
  }

  async function onboardWithPassword(event: FormEvent) {
    event.preventDefault();
    setAcceptError("");
    setAcceptedMsg("");

    if (displayName.trim().length < 2) {
      setAcceptError("Please enter your full name.");
      return;
    }
    if (password.length < 10) {
      setAcceptError("Password must be at least 10 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setAcceptError("Passwords do not match. Please re-enter them.");
      return;
    }
    if (!termsAccepted) {
      setAcceptError("Please accept the Terms and Conditions and acknowledge the Privacy Policy.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/invitations/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: params.token,
          displayName: displayName.trim(),
          password,
          termsAccepted: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to complete invitation setup");
      const invitedEmail = body.data?.email ?? "";
      setAcceptedMsg("Password created and invitation accepted! Taking you to sign in...");
      window.setTimeout(() => {
        router.replace(`/login?invited=1&email=${encodeURIComponent(invitedEmail)}`);
      }, 950);
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : "Unable to complete invitation setup");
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
                <Button className="w-full">
                  {preview.status === "accepted" ? "Sign in to workspace" : "Back to sign in"}
                </Button>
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
              <p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">
                Invited as <span className="font-semibold text-[var(--text-main)]">{roleLabel}</span>.
              </p>

              <div className="mt-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-app)]/75 p-3.5 text-xs backdrop-blur-sm">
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

              {!preview.signedIn ? (
                <form onSubmit={onboardWithPassword} className="mt-5 space-y-3.5">
                  <div>
                    <label htmlFor="invite-name" className="block text-xs font-medium text-[var(--text-main)]">
                      Full name
                    </label>
                    <Input
                      id="invite-name"
                      required
                      minLength={2}
                      placeholder="Your full name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-password" className="block text-xs font-medium text-[var(--text-main)]">
                      Create password
                    </label>
                    <div className="relative mt-1">
                      <Input
                        id="invite-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={10}
                        placeholder="At least 10 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-subtle)] hover:text-[var(--text-main)]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="flex flex-1 gap-1">
                        {[1, 2, 3, 4].map((level) => (
                          <span
                            key={level}
                            className="h-1 flex-1 rounded-full transition-colors"
                            style={{
                              background:
                                password.length > 0 && strength.score >= level
                                  ? strength.score >= 3
                                    ? "var(--success)"
                                    : "var(--warning)"
                                  : "var(--border-default)",
                            }}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-[10px] text-[var(--text-subtle)]">
                        {password.length > 0 ? strength.label : "Min 10 chars"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="invite-confirm" className="block text-xs font-medium text-[var(--text-main)]">
                      Confirm password
                    </label>
                    <Input
                      id="invite-confirm"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={10}
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      required
                      className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
                    />
                    <span className="text-[var(--text-muted)]">
                      I accept the{" "}
                      <Link href="/legal/terms-and-conditions" className="font-semibold text-[var(--primary-ink)] underline">
                        Terms
                      </Link>{" "}
                      and acknowledge the{" "}
                      <Link href="/legal/privacy-policy" className="font-semibold text-[var(--primary-ink)] underline">
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>
                  <Button type="submit" size="lg" className="w-full" disabled={busy || Boolean(acceptedMsg)}>
                    <Lock className="h-4 w-4" />
                    {busy ? "Setting up account..." : "Accept & create password"}
                  </Button>
                  <p className="pt-1 text-center text-xs text-[var(--text-muted)]">
                    Already have an account?{" "}
                    <Link href={`/login?next=${nextParam}`} className="font-semibold text-[var(--primary-ink)] hover:underline">
                      Sign in to accept →
                    </Link>
                  </p>
                </form>
              ) : preview.emailMatches ? (
                <div className="mt-6 space-y-2.5">
                  <p className="text-center text-xs text-[var(--text-subtle)]">
                    Signed in as <span className="font-medium text-[var(--text-main)]">{preview.currentEmail}</span>
                  </p>
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => void acceptExistingSession()}
                    disabled={busy || Boolean(acceptedMsg)}
                  >
                    {busy ? "Joining workspace..." : "Accept & enter workspace"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="mt-6 space-y-2.5">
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
                </div>
              )}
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
