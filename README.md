# Orbit Workspace

Orbit Workspace is an original enterprise project management and collaboration application built with Next.js, TypeScript, PostgreSQL, and Supabase.

## Development

1. Copy `.env.example` to `.env.local`.
2. Configure `DATABASE_URL` for PostgreSQL.
3. Apply `supabase/migrations/20261226000000_initial.sql` to the database.
4. Configure Supabase Auth values for sign-in.
5. Run `npm install`.
6. Run `npm run dev`.

## API

- `GET /api/health` - database health
- `GET|POST /api/projects` - list or create projects
- `GET|POST /api/tasks` - list or create tasks

API responses use JSON and explicit HTTP status codes. Mutating endpoints validate request bodies before database access.

## Deployment

Set the environment variables in `.env.example` in the Vercel project. Apply the PostgreSQL migration before starting the application. Supabase storage and realtime require additional project configuration described by the Supabase dashboard.
