import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function LegalShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--bg-app)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark size={30} />
            <span className="text-sm font-semibold text-[var(--text-main)]">Peerup Collective</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/legal" className="hidden text-[var(--text-muted)] hover:text-[var(--text-main)] sm:inline">
              Legal Hub
            </Link>
            <Link href="/privacy-center" className="hidden text-[var(--text-muted)] hover:text-[var(--text-main)] sm:inline">
              Privacy Center
            </Link>
            <ThemeToggle compact />
            <Link
              href="/login"
              className="rounded-lg bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {children}
      </main>
    </div>
  );
}
