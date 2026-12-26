# Security Controls

- **Tenant isolation:** Every organisation-owned table carries an organisation foreign key and RLS policies. API handlers additionally enforce active membership and explicit permission checks.
- **Private DM privacy:** Direct messages, group chats, and private channels are strictly member-only at both the SQL policy (`can_access_channel`) and TypeScript (`canAccessPrivateChannel`) layers. Administrators do not gain access by role alone.
- **Privilege escalation & mass assignment:** All mutating APIs validate strict Zod schemas; deactivated/suspended members evaluate to zero effective permissions.
- **XSS & download safety:** Rich-text HTML is sanitised server-side (`sanitizeRichTextHtml`), dangerous upload extensions (`.exe`, `.html`, `.svg`, scripts) are blocked, storage paths reject traversal, and download headers apply `sandbox` CSP and `nosniff`.
- **CSV injection defense:** `escapeCsvCell()` neutralises formula prefixes (`=`, `+`, `-`, `@`).
- **Headers:** `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS, and CSP.
- **Malware scanning honesty:** Files are explicitly marked `unscanned` unless `CLAMAV_SCAN_URL` is configured.
- **Secrets:** `SUPABASE_SERVICE_ROLE_KEY` is restricted to server-only `src/lib/supabase/admin.ts`.
