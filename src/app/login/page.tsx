"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { BrandMark, Button, Input } from "@/components/ui/primitives";
import { publicEnv } from "@/lib/env";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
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
      setError("Supabase authentication is not configured in this environment.");
      setBusy(false);
      return;
    }

    const { error: signInError } = await createClient().auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      setError(signInError.message);
      setBusy(false);
      return;
    }
    router.push("/workspace");
  }

  async function handleOAuth(provider: "google" | "azure") {
    if (!authConfigured) {
      setError("Configure Supabase Auth before using OAuth sign-in.");
      return;
    }
    await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/workspace` },
    });
  }

  async function handlePasswordReset() {
    if (!email) {
      setError("Enter your email address first to request a recovery link.");
      return;
    }
    if (!authConfigured) {
      setError("Supabase authentication is not configured.");
      return;
    }
    const { error: resetError } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (resetError) setError(resetError.message);
    else setNotice("If an account exists for that email, a password reset link has been requested.");
  }

  return (
    <main id="main-content" className="grid min-h-screen place-items-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-md)]">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark size={34} />
          <span className="text-base font-semibold text-[var(--text-main)]">Peerup Collective</span>
        </Link>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight text-[var(--text-main)]">Sign in</h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">Access your organisation workspace securely.</p>

        {!authConfigured && (
          <div role="status" className="mt-5 rounded-lg border border-amber-300/60 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
            Authentication environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) are not yet configured.
          </div>
        )}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-[var(--text-main)]">Email</label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-[var(--text-main)]">Password</label>
              <button type="button" onClick={handlePasswordReset} className="text-xs font-medium text-[var(--primary)] hover:underline">
                Forgot password?
              </button>
            </div>
            <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5" />
          </div>

          {error && <p role="alert" className="rounded-lg bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">{error}</p>}
          {notice && <p role="status" className="rounded-lg bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--success)]">{notice}</p>}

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
          <Link href="/signup" className="font-semibold text-[var(--primary)] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
