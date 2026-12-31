"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BrandMark, Button, Input } from "@/components/ui/primitives";
import {
  AmbientMeshBackdrop,
  BorderBeam,
  GlassPanel,
  MagicShimmerPill,
} from "@/components/ui/magic-ui";
import { ThreeScene } from "@/components/ui/three-scene";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { publicEnv } from "@/lib/env";

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/workspace";
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNext(searchParams.get("next"));
  const [email, setEmail] = useState(() => searchParams.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(() => {
    const code = searchParams.get("error");
    if (code === "auth_callback_failed" || code === "missing_auth_code") {
      return "Your sign-in link expired or could not be verified. Please try again.";
    }
    return "";
  });
  const [notice, setNotice] = useState(() =>
    searchParams.get("invited") === "1"
      ? "Invitation accepted and password created. Sign in below with your email and password."
      : ""
  );
  const [busy, setBusy] = useState(false);

  const authConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    if (!authConfigured) {
      setError("Sign-in is not available until workspace authentication is connected.");
      setBusy(false);
      return;
    }

    const { error: signInError } = await createClient().auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      setError("Invalid email or password. Please check your credentials and try again.");
      setBusy(false);
      return;
    }
    router.replace(nextPath);
  }

  async function handleOAuth(provider: "google" | "azure") {
    setError("");
    if (!authConfigured) {
      setError("Single sign-on is not connected in this environment.");
      return;
    }
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });
    if (oauthError) {
      setError("Unable to start single sign-on right now. Please try again.");
    }
  }

  async function handlePasswordReset() {
    setError("");
    setNotice("");
    if (!email) {
      setError("Enter your email address above to receive a password reset link.");
      return;
    }
    if (!authConfigured) {
      setError("Password recovery is not connected in this environment.");
      return;
    }
    await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    // Always return neutral message to prevent account enumeration
    setNotice("If an account exists for that email, a password reset link has been sent.");
  }

  return (
    <main id="main-content" className="relative grid min-h-screen overflow-hidden bg-[var(--bg-app)] lg:grid-cols-[1.05fr_0.95fr]">
      <AmbientMeshBackdrop intensity="hero" />

      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--sidebar-border)] bg-[var(--bg-sidebar)] p-12 text-white lg:flex">
        <ThreeScene variant="hero" className="pointer-events-none absolute inset-0 z-0 opacity-90" />
        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <BrandMark size={36} />
            <span className="text-base font-semibold tracking-[-0.02em]">Peerup Collective</span>
          </Link>
        </div>
        <div className="relative z-10">
          <MagicShimmerPill className="border-white/15 bg-white/10 text-white">
            Isolated Multi-Tenant Workspace
          </MagicShimmerPill>
          <h2 className="mt-5 max-w-md text-3xl font-semibold leading-tight tracking-[-0.03em]">
            Every project, approval, and document — governed under one roof.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-6 text-zinc-400">
            Session security powered by PKCE authentication, strict role-based access control, and immutable audit logging.
          </p>
        </div>
        <p className="relative z-10 font-mono text-[11px] text-zinc-500">Zero ad tracking · Private by default</p>
      </div>

      <div className="relative z-10 grid place-items-center px-4 py-12 sm:px-8">
        <GlassPanel elevated className="w-full max-w-md p-8">
          <BorderBeam duration={8} />
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2.5 lg:hidden">
              <BrandMark size={32} />
              <span className="text-sm font-semibold">Peerup Collective</span>
            </Link>
            <div className="ml-auto">
              <ThemeToggle compact />
            </div>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-[-0.025em]">Sign in</h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">Access your organisation workspace securely.</p>

          {!authConfigured && (
            <div role="status" className="mt-5 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
              Authentication is not yet connected in this environment.
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[var(--text-main)]">Email</label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-medium text-[var(--text-main)]">Password</label>
                <button type="button" onClick={handlePasswordReset} className="text-xs font-medium text-[var(--primary-ink)] hover:underline">
                  Forgot password?
                </button>
              </div>
              <div className="relative mt-1.5">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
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
            </div>

            {error && <p role="alert" className="rounded-lg border border-[var(--danger)]/25 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">{error}</p>}
            {notice && <p role="status" className="rounded-lg border border-[var(--success)]/25 bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--success)]">{notice}</p>}

            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          {publicEnv.oauthProviders.length > 0 && (
            <div className="mt-5 space-y-2 border-t border-[var(--border-default)] pt-5">
              {publicEnv.oauthProviders.includes("google") && (
                <Button variant="secondary" className="w-full" onClick={() => handleOAuth("google")}>
                  Continue with Google
                </Button>
              )}
              {publicEnv.oauthProviders.includes("azure") && (
                <Button variant="secondary" className="w-full" onClick={() => handleOAuth("azure")}>
                  Continue with Microsoft
                </Button>
              )}
            </div>
          )}

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            New to Peerup Collective?{" "}
            <Link href="/signup" className="font-semibold text-[var(--primary-ink)] hover:underline">
              Create an account
            </Link>
          </p>
          <div className="mt-5 flex items-center justify-center gap-3 border-t border-[var(--border-default)] pt-4 text-[11px] text-[var(--text-subtle)]">
            <Link href="/legal/terms-and-conditions" prefetch={false} className="hover:text-[var(--text-main)]">Terms</Link>
            <span>·</span>
            <Link href="/legal/privacy-policy" prefetch={false} className="hover:text-[var(--text-main)]">Privacy</Link>
            <span>·</span>
            <Link href="/privacy-center" prefetch={false} className="hover:text-[var(--text-main)]">Privacy Center</Link>
          </div>
        </GlassPanel>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <LoginForm />
    </Suspense>
  );
}
