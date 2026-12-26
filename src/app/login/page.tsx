"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setError("Supabase authentication is not configured.");
      setBusy(false);
      return;
    }

    const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      setBusy(false);
      return;
    }

    router.push("/workspace");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f7fb] px-5">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl border border-[#e7e9f0] bg-white p-8 shadow-[0_24px_60px_rgba(36,44,74,.08)]">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#5d5fef] text-sm font-bold text-white">O</span>
          <span className="font-semibold">Orbit Workspace</span>
        </Link>
        <h1 className="mt-10 text-3xl font-semibold tracking-tight text-[#192238]">Welcome back</h1>
        <p className="mt-2 text-sm text-[#667085]">Sign in to continue to your workspace.</p>
        <label className="mt-8 block text-sm font-medium text-[#344054]" htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-[#dfe3ec] px-4 outline-none focus:border-[#7778f6] focus:ring-4 focus:ring-[#7778f6]/10" />
        <label className="mt-5 block text-sm font-medium text-[#344054]" htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-[#dfe3ec] px-4 outline-none focus:border-[#7778f6] focus:ring-4 focus:ring-[#7778f6]/10" />
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="mt-6 h-12 w-full rounded-xl bg-[#5d5fef] text-sm font-semibold text-white hover:bg-[#4d4fd8] disabled:opacity-60">
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
