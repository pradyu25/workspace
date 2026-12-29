"use client";

import { Suspense, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BrandMark, Button, Card } from "@/components/ui/primitives";

function AcceptInviteContent() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function accept() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: params.token }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to accept invitation");
      setMessage(`Invitation accepted. Joined organisation as ${body.data.role}.`);
      setTimeout(() => router.push("/workspace"), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to accept invitation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="w-full max-w-md p-8 text-center">
      <div className="flex justify-center">
        <BrandMark size={40} />
      </div>
      <h1 className="mt-5 text-xl font-semibold text-[var(--text-main)]">Accept workspace invitation</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        This link is single-use, expiring, and bound to your invited email identity.
      </p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">{error}</p>}
      {message && <p role="status" className="mt-4 rounded-lg bg-[var(--success-soft)] p-3 text-xs text-[var(--success)]">{message}</p>}
      <div className="mt-6 flex flex-col gap-2">
        <Button size="lg" onClick={accept} disabled={busy}>
          {busy ? "Verifying..." : "Accept invitation"}
        </Button>
        <Link href="/login" className="mt-2 text-xs font-medium text-[var(--primary-ink)] hover:underline">
          Sign in with a different account
        </Link>
      </div>
    </Card>
  );
}

export default function AcceptInvitePage() {
  return (
    <main id="main-content" className="grid min-h-screen place-items-center bg-[var(--bg-app)] px-4">
      <Suspense fallback={<div className="h-64 w-full max-w-md animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />}>
        <AcceptInviteContent />
      </Suspense>
    </main>
  );
}
