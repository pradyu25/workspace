# Test Report

Executed on local environment (`Node.js v24.19.0`, `npm 11.17.0`, Windows, no live `DATABASE_URL`, no Supabase credentials, no Docker/psql/Playwright).

## Executed & Passed

| Check | Command | Result |
| --- | --- | --- |
| ESLint | `npm run lint` | **Passed** — 0 errors, 0 warnings |
| TypeScript check | `next build` (internal `tsc`) | **Passed** — 0 errors |
| Production build | `npm run build` | **Passed** — 61/61 static & partial-prerendered routes compiled cleanly |
| Unit tests | `npm run test` | **Passed** — 23 passed, 0 failed, 1 skipped (`tests/integration/db-isolation.test.ts` requires `DATABASE_URL`) |
| Unit coverage | `npm run test:coverage` | **Domain engines (`src/lib/domain/*`)**: 84.24% stmts / 86.00% lines / 82.69% funcs |

## Not Yet Executed (External Prerequisites Required)

- **PostgreSQL RLS & Multi-tenant Integration Tests:** `tests/integration/db-isolation.test.ts` and `scripts/rls-security-check.mjs` require a live `DATABASE_URL` after running `npm run db:migrate`.
- **Playwright End-to-End Workflows (30 workflows):** Specification documented in `tests/e2e/peerup.spec.ts`; requires installing `@playwright/test` + browsers and running against a live PostgreSQL + Supabase Auth environment.
- **axe-core Accessibility Audit:** Specification documented in `tests/a11y/accessibility.spec.ts`; requires `@playwright/test` + `@axe-core/playwright` against a live server.
- **Live Supabase Storage & Realtime smoke tests:** Require live Supabase credentials and private bucket setup.
