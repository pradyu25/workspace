# Known Limitations & External Blockers

1. **No live PostgreSQL or Supabase credentials in build environment:** Runtime persistence, Supabase Auth sign-in/OAuth, Realtime broadcast subscriptions, and private Storage signed URLs could not be live-tested here. Routes explicitly return `503` when unconfigured and display truthful empty/configuration banners (no mock data).
2. **Playwright & axe-core not installed:** E2E multi-user workflows and automated browser accessibility audits are specified under `tests/` and ready to run once installed against a staging instance.
3. **Malware scanning optional:** Without `CLAMAV_SCAN_URL`, uploaded files are explicitly labelled `unscanned` rather than claiming verification.
4. **Legal templates unexecuted:** All 11 legal policy pages contain visibly marked operator-configuration placeholders and must be reviewed by qualified counsel before public launch.
5. **Product name notice:** Confirm trademark availability for "Peerup Collective" before commercial launch (`peerup.in` domain configured).
6. **Provider plan verification required:** Verify current Vercel Hobby/Pro terms for commercial use and Supabase free-tier quotas/backups before deploying.
7. **Package manager:** Uses `npm` with `package-lock.json` (since `pnpm` is not installed in this environment).
8. **Three.js / R3F:** Omitted intentionally in favor of a fast, accessible 2D Gantt timeline with tabular alternative to keep bundle weight and GPU usage minimal; optional lazy-loaded 3D dependency explorer can be added if needed.
9. **Project-level deep sub-tabs:** On `/projects/[id]`, Calendar/Chat/Files/Documents/Approvals/Activity/Settings currently link directly to the dedicated full-page module routes rather than embedding filtered inline views.
