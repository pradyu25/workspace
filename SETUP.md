# Local Setup

## Prerequisites

- Node.js 24+ (tested on `v24.19.0`) and npm 11+ (lockfile: `package-lock.json`)
- PostgreSQL 15+ (self-hosted, Docker, or Supabase project)
- Optional: Supabase Auth/Storage/Realtime project for sign-in, private file uploads, and live messaging

## Steps

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local` and configure:
   - `DATABASE_URL` and `DATABASE_SSL`
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, required only for signed private storage upload/download URLs)
   - `PEERUP_SIGNING_SECRET` (minimum 32 random characters; `ORBIT_SIGNING_SECRET` accepted as fallback)
3. Apply migrations: `npm run db:migrate`.
4. (Development/testing only) Load `supabase/seed.sql` manually via `psql`. **Never run seed data against production.**
5. Create a private Supabase Storage bucket matching `SUPABASE_STORAGE_BUCKET` (default: `peerup-private-files`).
6. Run `npm run dev` and verify `GET /api/health`.
