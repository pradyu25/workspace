"use client";

import { FormEvent, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BrandMark, Button, Input } from "@/components/ui/primitives";
import { AmbientMeshBackdrop, BorderBeam, GlassPanel } from "@/components/ui/magic-ui";
import { ThreeScene } from "@/components/ui/three-scene";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { publicEnv } from "@/lib/env";

const subscribeLocation = () => () => {};
const getLocationSearch = () => window.location.search;
const getServerSearch = () => "";

function safeNextPath(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return "/workspace";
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

export default function SignupPage() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  // Optional analytics consent MUST remain unticked by default
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const search = useSyncExternalStore(subscribeLocation, getLocationSearch, getServerSearch);
  const nextPath = safeNextPath(new URLSearchParams(search).get("next"));

  const strength = passwordStrength(password);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!termsAccepted) {
      setError("You must accept the Terms and Conditions and acknowledge the Privacy Policy to continue.");
      return;
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setError("Account registration is not yet connected in this environment.");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const redirectNext = safeNextPath(params.get("next"));

    setBusy(true);
    const { error: signUpError } = await createClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectNext)}`,
        data: {
          display_name: displayName,
          terms_version: publicEnv.termsVersion,
          privacy_version: publicEnv.privacyPolicyVersion,
          optional_analytics_consent: analyticsConsent,
        },
      },
    });
    setBusy(false);

    if (signUpError) {
      setError("Could not complete registration. Please check your details and try again.");
      return;
    }

    setNotice("Check your email to confirm your account, then sign in to launch your workspace.");
  }

  return (
    <main id="main-content" className="relative grid min-h-screen place-items-center overflow-hidden bg-[var(--bg-app)] px-4 py-10">
      <AmbientMeshBackdrop intensity="hero" />
      <ThreeScene variant="hero" className="fixed inset-0 z-0 opacity-85" />
      <GlassPanel elevated className="relative z-10 w-full max-w-md p-8">
        <BorderBeam duration={8} />
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark size={34} />
            <span className="text-base font-semibold tracking-[-0.02em]">Peerup Collective</span>
          </Link>
          <ThemeToggle compact />
        </div>
        <h1 className="mt-7 text-2xl font-semibold tracking-[-0.025em]">Create account</h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">Start or join an isolated organisation workspace.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="block text-xs font-medium">Full name</label>
            <Input id="name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="email" className="block text-xs font-medium">Work email</label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="password" className="block text-xs font-medium">Password</label>
            <div className="relative mt-1.5">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={10}
                required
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
            <div className="mt-2 flex items-center justify-between gap-2">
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
                {password.length > 0 ? strength.label : "Min 10 chars required"}
              </span>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-3.5 text-xs">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
              />
              <span>
                I accept the{" "}
                <Link href="/legal/terms-and-conditions" className="font-semibold text-[var(--primary-ink)] underline">
                  Terms and Conditions
                </Link>{" "}
                and acknowledge the{" "}
                <Link href="/legal/privacy-policy" className="font-semibold text-[var(--primary-ink)] underline">
                  Privacy Policy
                </Link>{" "}
                <span className="text-[var(--text-subtle)]">(Required)</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 border-t border-[var(--border-default)] pt-2.5">
              <input
                type="checkbox"
                checked={analyticsConsent}
                onChange={(e) => setAnalyticsConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
              />
              <span className="text-[var(--text-muted)]">
                Allow minimal first-party product analytics (no messages, credentials, or ad tracking).{" "}
                <span className="font-medium">(Optional)</span>
              </span>
            </label>
          </div>

          {error && <p role="alert" className="rounded-lg border border-[var(--danger)]/25 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-[var(--success)]/25 bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--success)]">{notice}</p>}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
          Already have an account?{" "}
          <Link
            href={nextPath !== "/workspace" ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
            className="font-semibold text-[var(--primary-ink)] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </GlassPanel>
    </main>
  );
}
