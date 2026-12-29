import Link from "next/link";
import { BrandMark } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--bg-app)] px-4 py-12 text-center">
      <div className="max-w-md rounded-2xl border border-[var(--border-chrome)] bg-[var(--bg-surface)] p-10 shadow-[var(--shadow-lg)]">
        <div className="flex justify-center">
          <BrandMark size={40} />
        </div>
        <p className="mt-6 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary-ink)]">
          404 · Not Found
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-main)]">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          The page or workspace record you requested does not exist or may have been moved.
        </p>
        <Link
          href="/workspace"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]"
        >
          Return to Workspace
        </Link>
      </div>
    </main>
  );
}
