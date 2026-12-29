# Peerup Collective

Peerup Collective is an independent, industry-neutral, multi-tenant enterprise project management and collaboration platform built with Next.js App Router (16.5.3), React 19, TypeScript (strict), Tailwind CSS v4, PostgreSQL, Supabase (Auth, Realtime, private Storage), Tiptap, Yjs, dnd-kit, Recharts, and Motion.

> **Product name notice:** "Peerup Collective" (`peerup.in`) is the configured workspace brand. Verify trademark and legal disclosures prior to public launch.

## Features Implemented

- **Multi-tenant foundations:** PostgreSQL schema with row-level security (RLS) across organisations, departments, teams, roles, permissions, projects, tasks, messaging, files, documents, approvals, automations, privacy records, and audit logs.
- **Auth & RBAC:** Supabase Auth sign-in/sign-up/OAuth/password recovery, single-use expiring invitation links, 10 built-in roles with 34 granular permissions, and strict member-only DM/private channel access.
- **Project management:** Executive dashboard, My Work, project directory (grid & table), 12-tab project workspace, `dnd-kit` + keyboard-accessible Kanban board, interactive Gantt timeline with critical path & accessible table alternative, timezone-aware deadline health engine, and task/weighted/milestone progress engine with mandatory closure approval gate.
- **Collaboration:** Authorised channels and messages, private file management with upload intents/immutable versions/quotas/honest malware scan status, open-source Tiptap + Yjs collaborative document editor, and calendar with `.ics` export.
- **Enterprise operations:** Transactional approval engine (single/sequential/parallel + segregation of duties), workload & capacity view, first-party reports with formula-safe CSV export & print styles, loop-guarded automation rules, and administration center.
- **Privacy & legal:** Zero advertising trackers, optional analytics disabled by default, Privacy Center (consent management + privacy/copyright request form), and 11 version-controlled legal policy templates with a readiness gate banner.

## Quick Start

1. Copy `.env.example` to `.env.local` and supply PostgreSQL (`DATABASE_URL`) and Supabase credentials.
2. Run `npm install`.
3. Apply migrations: `npm run db:migrate` (and optionally `supabase/seed.sql` in local/test DBs only).
4. Start development server: `npm run dev`.

## Scripts

- `npm run dev` — start Next.js development server
- `npm run build` — production build (Turbopack + Cache Components)
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript check
- `npm run test` — Vitest unit tests (skips DB integration tests when `DATABASE_URL` is unset)
- `npm run test:coverage` — unit test coverage report
- `npm run db:migrate` — apply SQL migrations in `supabase/migrations/`
- `npm run db:security-check` — verify RLS is enabled on public tables
- `npm run backup:export` — export JSON metadata snapshot from PostgreSQL
- `npm run licenses:generate` — regenerate `DEPENDENCY_LICENSES.md`

See `TEST_REPORT.md` and `KNOWN_LIMITATIONS.md` for honest verification status and external requirements.
