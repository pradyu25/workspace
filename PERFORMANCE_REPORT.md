# Performance Report

## Build Output Observations

- **Compiler:** Next.js 16.5.3 Turbopack with `cacheComponents: true` and `partialPrefetching: true`.
- **Compile time:** `633ms` (incremental) / `2.1s` TypeScript check / `794ms` generating 61 static/partial-prerendered pages.
- **Architecture optimisations applied:**
  - Server-rendered public & legal pages (all 11 legal policy routes statically prerendered).
  - Direct-to-storage signed upload intents avoid routing large file payloads through serverless functions.
  - Database indexes including GIN full-text search indexes on `projects`, `tasks`, `files`, `documents`, and `messages`.
  - Conservative PostgreSQL pool sizing (`DATABASE_POOL_MAX`, default 10) for serverless deployments.

## Unmeasured Metrics

Core Web Vitals (LCP, INP, CLS) have **not** been benchmarked against a deployed production environment with live data and representative throttling. Measure with Lighthouse / Web Vitals in staging prior to production launch.
