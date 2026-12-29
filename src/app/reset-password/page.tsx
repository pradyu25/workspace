"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { BrandMark, Button, Input } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (password.length < 10) {
      setError("Password must be at least 10 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    const { error: updateError } = await createClient().auth.updateUser({ password });
    setBusy(false);

    if (updateError) {
      setError("Your recovery session may have expired. Request a new reset link.");
      return;
    }

    setNotice("Password updated successfully. Redirecting to your workspace...");
    window.setTimeout(() => {
      router.push("/workspace");
      router.refresh();
    }, 1200);
  }

  return (
    <main id="main-content" className="grid min-h-screen place-items-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-chrome)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-lg)]">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <span className="text-sm font-semibold">Peerup Collective</span>
          </Link>
          <ThemeToggle compact />
        </div>
        <h1 className="mt-7 text-2xl font-semibold tracking-[-0.025em]">Set a new password</h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          Choose a strong password of at least 10 characters for your account.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="new-password" className="block text-xs font-medium">New password</label>
            <Input
              id="new-password"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className="block text-xs font-medium">Confirm password</label>
            <Input
              id="confirm-password"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1.5"
            />
          </div>

          {error && <p role="alert" className="rounded-lg border border-[var(--danger)]/25 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-[var(--success)]/25 bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--success)]">{notice}</p>}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Updating password..." : "Update password"}
          </Button>
        </form>
      </div>
    </main>
  );
}
