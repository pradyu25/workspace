"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { BrandMark, Button, Input } from "@/components/ui/primitives";
import { publicEnv } from "@/lib/env";

export default function SignupPage() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  // Optional analytics consent MUST remain unticked by default
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!termsAccepted) {
      setError("You must accept the Terms and Conditions and acknowledge the Privacy Policy to continue.");
      return;
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setError("Supabase authentication is not configured in this environment.");
      return;
    }

    setBusy(true);
    const { error: signUpError } = await createClient().auth.signUp({
      email,
      password,
      options: {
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
      setError(signUpError.message);
      return;
    }

    setNotice("Account registration submitted. Verify your email (if SMTP confirmation is enabled) then sign in.");
  }

  return (
    <main id="main-content" className="grid min-h-screen place-items-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-md)]">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark size={34} />
          <span className="text-base font-semibold text-[var(--text-main)]">Peerup Collective</span>
        </Link>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight text-[var(--text-main)]">Create account</h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">Start or join an isolated organisation workspace.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-[var(--text-main)]">Full name</label>
            <Input id="name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-[var(--text-main)]">Work email</label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-[var(--text-main)]">Password</label>
            <Input id="password" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5" />
            <p className="mt-1 text-xs text-[var(--text-subtle)]">Minimum 10 characters recommended.</p>
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/60 p-3.5 text-xs">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 rounded"
              />
              <span className="text-[var(--text-main)]">
                I accept the{" "}
                <Link href="/legal/terms-and-conditions" className="font-semibold text-[var(--primary)] underline">
                  Terms and Conditions
                </Link>{" "}
                and acknowledge the{" "}
                <Link href="/legal/privacy-policy" className="font-semibold text-[var(--primary)] underline">
                  Privacy Policy
                </Link>{" "}
                <span className="text-[var(--text-subtle)]">(Required)</span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer border-t border-[var(--border-default)] pt-2.5">
              <input
                type="checkbox"
                checked={analyticsConsent}
                onChange={(e) => setAnalyticsConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded"
              />
              <span className="text-[var(--text-muted)]">
                Allow minimal, first-party optional product analytics (no messages, credentials, or ad tracking).{" "}
                <span className="font-medium">(Optional — disabled by default)</span>
              </span>
            </label>
          </div>

          {error && <p role="alert" className="rounded-lg bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">{error}</p>}
          {notice && <p role="status" className="rounded-lg bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--success)]">{notice}</p>}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
