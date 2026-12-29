import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FolderKanban,
  Lock,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const CAPABILITIES = [
  {
    icon: FolderKanban,
    title: "Projects, Kanban & Gantt",
    text: "Drag-and-drop stages, critical path schedules, date axes, baselines, and timezone-safe deadline tracking.",
  },
  {
    icon: MessageSquare,
    title: "Channels & Direct Messaging",
    text: "Strictly member-only project channels, direct messages, and team coordination isolated per tenant.",
  },
  {
    icon: FileText,
    title: "Rich Documents & Snapshots",
    text: "Structured Tiptap editor with version snapshots, keyboard shortcuts, and strict HTML sanitization.",
  },
  {
    icon: Lock,
    title: "Private File Storage",
    text: "Tenant-bound paths, transactional upload quotas, signed downloads, and malware-policy gating.",
  },
  {
    icon: ShieldCheck,
    title: "Approvals & Audit Trail",
    text: "Enforced segregation of duties, sequential or parallel sign-offs, and tamper-resistant audit logs.",
  },
  {
    icon: CheckCircle2,
    title: "Privacy by Design",
    text: "Zero ad trackers, optional analytics disabled by default, and dedicated Privacy Center governance.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-main)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-glass)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Peerup Collective</span>
          </Link>
          <nav aria-label="Primary navigation" className="flex items-center gap-2.5 text-sm">
            <Link href="/legal" className="hidden px-2 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] sm:inline">
              Legal
            </Link>
            <Link href="/privacy-center" className="hidden px-2 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] sm:inline">
              Privacy
            </Link>
            <ThemeToggle />
            <Link
              href="/login"
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-main)] hover:border-[var(--border-chrome)] hover:bg-[var(--bg-subtle)]"
            >
              Sign in
            </Link>
            <Link
              href="/workspace"
              className="rounded-lg bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]"
            >
              Open workspace
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-chrome)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              <span className="live-dot" />
              Precision Project Operating System
            </span>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[54px]">
              Execute projects, govern decisions, and align teams in one quiet workspace.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-[var(--text-muted)]">
              Designed for high-trust teams who demand speed, clarity, and strict multi-tenant security. Switch effortlessly between{" "}
              <span className="font-medium text-[var(--text-main)]">Obsidian Crimson</span> and{" "}
              <span className="font-medium text-[var(--text-main)]">Graphite Sunshine</span> themes.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--primary-text)] shadow-[var(--shadow-sm)] hover:bg-[var(--primary-hover)]"
              >
                Create workspace account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-main)] hover:border-[var(--border-chrome)] hover:bg-[var(--bg-subtle)]"
              >
                Sign in to existing organisation
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-chrome)] bg-[var(--bg-sidebar)] p-6 text-white shadow-[var(--shadow-lg)]">
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3.5">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-400">
                <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent-bar)" }} />
                System Architecture
              </span>
              <span
                className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] font-medium"
                style={{ color: "var(--accent-bar)" }}
              >
                HARDENED RLS
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ["Tenant Isolation", "Force RLS + Org Scoping"],
                ["Identity", "Supabase Auth + PKCE"],
                ["Schedule Engine", "Critical Path + Baselines"],
                ["Permissions", "10 Roles / Custom Scopes"],
                ["Storage", "Private Signed Intents"],
                ["Governance", "Immutable Audit Triggers"],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 transition-colors hover:border-white/20"
                >
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">{k}</p>
                  <p className="mt-1.5 font-medium text-white">{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <section aria-labelledby="capabilities-heading" className="mt-24">
          <div className="mb-8 flex items-end justify-between gap-4 border-b border-[var(--border-default)] pb-4">
            <h2 id="capabilities-heading" className="text-xl font-semibold tracking-[-0.02em]">
              Built for end-to-end execution
            </h2>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-subtle)]">
              06 Core Pillars
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="chrome-card rounded-xl p-5">
                <span className="inline-grid h-9 w-9 place-items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--primary-ink)]">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="mt-4 text-sm font-semibold tracking-[-0.01em]">{title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-subtle)] sm:px-6">
          <p>Peerup Collective — Precision multi-tenant workspace.</p>
          <div className="flex flex-wrap gap-4">
            <Link href="/legal/privacy-policy" prefetch={false} className="hover:text-[var(--text-main)]">Privacy Policy</Link>
            <Link href="/legal/terms-and-conditions" prefetch={false} className="hover:text-[var(--text-main)]">Terms</Link>
            <Link href="/legal/accessibility-statement" prefetch={false} className="hover:text-[var(--text-main)]">Accessibility</Link>
            <Link href="/legal/security-policy" prefetch={false} className="hover:text-[var(--text-main)]">Security</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
