import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, Lock, MessageSquare, ShieldCheck, FolderKanban } from "lucide-react";
import { BrandMark } from "@/components/ui/primitives";

const CAPABILITIES = [
  { icon: FolderKanban, title: "Projects, Kanban & Gantt", text: "Task dependencies, critical path analysis, baselines, and timezone-aware deadline health." },
  { icon: MessageSquare, title: "Real-Time Communication", text: "Authorised project channels, direct messages, threads, and strict member-only privacy." },
  { icon: FileText, title: "Collaborative Documents", text: "Open-source Tiptap and Yjs rich-text workspace with version snapshots and XSS sanitization." },
  { icon: Lock, title: "Private File Storage", text: "Tenant-bound paths, upload intents, immutable versions, quotas, and short-lived downloads." },
  { icon: ShieldCheck, title: "Approvals & Governance", text: "Sequential or parallel approval workflows with segregation of duties and immutable audit logs." },
  { icon: CheckCircle2, title: "Privacy by Design", text: "Zero ad trackers, optional analytics disabled by default, and 11 legal policy templates." },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg-app)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <span className="text-base font-semibold tracking-tight text-[var(--text-main)]">Peerup Collective</span>
          </Link>
          <nav aria-label="Primary navigation" className="flex items-center gap-3 text-sm">
            <Link href="/legal" className="hidden text-[var(--text-muted)] hover:text-[var(--text-main)] sm:inline">
              Legal
            </Link>
            <Link href="/privacy-center" className="hidden text-[var(--text-muted)] hover:text-[var(--text-main)] sm:inline">
              Privacy
            </Link>
            <Link href="/login" className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]">
              Sign in
            </Link>
            <Link href="/workspace" className="rounded-lg bg-[var(--primary)] px-3.5 py-1.5 font-medium text-white hover:bg-[var(--primary-hover)]">
              Open workspace
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">
              Multi-tenant Enterprise Collaboration
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-tight text-[var(--text-main)] sm:text-5xl">
              Plan projects, coordinate teams, and govern decisions in one workspace.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-[var(--text-muted)]">
              Peerup Collective brings together project management, Kanban boards, interactive Gantt timelines, real-time messaging, private file management, collaborative documents, approvals, and enterprise administration — built exclusively on open-source libraries.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--primary-hover)]"
              >
                Create workspace account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                Sign in to existing organisation
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-default)] bg-[#111827] p-6 text-white shadow-[var(--shadow-lg)]">
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
              <span className="text-xs font-medium text-gray-300">Architecture Overview</span>
              <span className="rounded-full bg-[#3455DB]/30 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200">
                PostgreSQL + RLS
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ["Tenant Isolation", "Row-Level Security"],
                ["Authentication", "Supabase Auth + OAuth"],
                ["Schedule Engine", "UTC + Timezone Aware"],
                ["Permissions", "10 Roles / 34 Scopes"],
                ["Documents", "Tiptap + Yjs CRDT"],
                ["Governance", "Immutable Audit Trail"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
                  <p className="text-[11px] text-gray-400">{k}</p>
                  <p className="mt-1 font-semibold text-white">{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <section aria-labelledby="capabilities-heading" className="mt-20">
          <h2 id="capabilities-heading" className="text-xl font-semibold text-[var(--text-main)]">
            Core capabilities
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
                <span className="inline-grid h-9 w-9 place-items-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-[var(--text-main)]">{title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-subtle)] sm:px-6">
          <p>Peerup Collective — Independent provisional product name. Open-source stack.</p>
          <div className="flex flex-wrap gap-4">
            <Link href="/legal/privacy-policy" className="hover:text-[var(--text-main)]">Privacy Policy</Link>
            <Link href="/legal/terms-and-conditions" className="hover:text-[var(--text-main)]">Terms</Link>
            <Link href="/legal/accessibility-statement" className="hover:text-[var(--text-main)]">Accessibility</Link>
            <Link href="/legal/security-policy" className="hover:text-[var(--text-main)]">Security</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
