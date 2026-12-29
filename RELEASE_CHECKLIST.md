# Release Checklist

- [x] `npm run lint` passes (0 errors, 0 warnings)
- [x] `npm run build` passes (61/61 routes, TypeScript strict clean)
- [x] `npm run test` passes (23/23 unit tests; domain line coverage 86%)
- [x] `DEPENDENCY_LICENSES.md` generated from lockfile
- [x] `.env.example` created without secrets
- [ ] Provision isolated PostgreSQL & Supabase project (Auth, private Storage bucket, Realtime)
- [ ] Apply migrations (`npm run db:migrate`) and verify `npm run db:security-check`
- [ ] Run `tests/integration/db-isolation.test.ts` with 2 isolated organisations
- [ ] Configure SMTP provider (optional) and OAuth callbacks if enabled
- [ ] Configure `CLAMAV_SCAN_URL` or accept explicit unscanned-file policy
- [ ] Populate operator legal variables (`NEXT_PUBLIC_OPERATOR_*`, `NEXT_PUBLIC_GOVERNING_JURISDICTION`) and review templates with counsel
- [ ] Run Playwright E2E suite (`tests/e2e/peerup.spec.ts`) and axe-core audit (`tests/a11y/accessibility.spec.ts`)
- [ ] Benchmark Core Web Vitals (LCP, INP, CLS) in staging
- [ ] Verify backup export (`npm run backup:export`) and restore drill into an isolated DB
- [ ] Verify hosting plan terms (Vercel Hobby vs Pro) before commercial launch
