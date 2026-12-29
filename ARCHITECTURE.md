# Architecture

Peerup Collective uses a modular full-stack Next.js App Router architecture suited for Vercel deployment and self-hosted Node.js runtimes.

## Layers

1. **Presentation (`src/app/**`, `src/components/**`)**
   - Shared `AppShell` (`src/components/layout/app-shell.tsx`) with collapsible dark sidebar, mobile drawer, breadcrumbs, `Cmd/Ctrl+K` command palette, quick-create menu, keyboard shortcuts guide, and light/dark/system theme toggle.
   - Feature components: `KanbanBoard`, `GanttTimeline`, `ScheduleHealthChart`, `DocEditor`.
   - Public pages (`/`, `/login`, `/signup`, `/invite/[token]`, `/legal`, `/legal/[slug]`, `/privacy-center`).
2. **Routing Proxy (`src/proxy.ts`)**
   - Next.js 16 `proxy.ts` convention refreshes Supabase Auth cookies when configured and attaches `X-Request-Id`.
3. **API Route Handlers (`src/app/api/**`)**
   - Consistent `{ data }` / `{ error, details }` JSON envelopes (`src/lib/api/response.ts`).
   - Shared Zod v4 validation schemas (`src/lib/api/schemas.ts`).
   - Server-side auth & permission guards (`src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`).
4. **Domain Engines (`src/lib/domain/**`)**
   - Pure TypeScript business logic with unit tests: deadlines, progress, dependencies/CPM, approvals/SoD, automations, recurrence, notifications, security sanitizers, privacy consent, and analytics PII stripping.
5. **Data Layer (`src/lib/db.ts`, `supabase/migrations/**`)**
   - Pooled `pg` client with `withTransaction()`.
   - Version-controlled SQL migrations defining multi-tenant tables, constraints, triggers, full-text GIN indexes, and RLS policies.
6. **External Adapters (`src/lib/supabase/**`)**
   - Browser SSR client, server cookie client, and narrowly scoped server-only service-role helper (never imported into client bundles).
