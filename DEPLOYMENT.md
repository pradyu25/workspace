# Deployment Guide (Vercel & Self-Hosted)

## Provider Terms & Zero-Cost Controls

- **Vercel Hobby vs Pro:** Verify current Vercel Hobby terms before commercial organisational deployment. Hobby is restricted to non-commercial personal use. Do not activate paid plans or automatic overages without explicit authorisation.
- **Supabase Free Tier:** Confirm current project limits (database size, storage quota, bandwidth, inactivity pausing, and backup availability). Free plans do not automatically guarantee point-in-time recovery.
- **Large files:** Upload intents issue direct-to-storage signed URLs so large files do not transit Vercel Functions.

## Vercel Checklist

1. Import the repository into Vercel (Node.js runtime).
2. Configure all required environment variables from `.env.example` in Project Settings (keep `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` server-only).
3. Apply PostgreSQL migrations (`npm run db:migrate`) against the target database before traffic cutover.
4. Configure Supabase Auth redirect URLs (`/workspace`, `/login`, `/invite/*`) and optional Google/Microsoft OAuth callbacks.
5. Configure SMTP in Supabase Auth for production email confirmation/recovery; otherwise Peerup Collective provides expiring single-use in-app invitation links.
6. Verify `GET /api/health` returns `200` with `database: "connected"`.
7. Complete the legal readiness gate (set `NEXT_PUBLIC_OPERATOR_*` and `NEXT_PUBLIC_GOVERNING_JURISDICTION`).

## Self-Hosted Alternative

Run PostgreSQL, MinIO or local S3-compatible private storage, ClamAV, and the Next.js standalone server (`npm run build && npm run start`) on user-owned infrastructure via Docker Compose or systemd. Replace Supabase Auth with an OIDC provider if moving completely off Supabase.

## Rollback

Revert to the previous Vercel deployment in Project Deployments. Schema migrations are additive (`add column if not exists`, `create table if not exists`); keep backups exported via `npm run backup:export` prior to applying new migrations.
