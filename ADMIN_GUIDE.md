# Administrator Guide

- **RBAC Matrix:** Review the 10 built-in roles and 34 permission scopes in `/admin` → `Roles`. Create custom roles via `POST /api/organisations/[id]/roles`.
- **Invitations:** Generate single-use expiring invitation links from `/team` (no external SMTP required).
- **Audit Trail:** Inspect immutable `audit_events` and `security_events` under `/admin` → `Audit`.
- **Storage Quotas & Malware Scanning:** Configure `PEERUP_MAX_UPLOAD_BYTES`, `PEERUP_DEFAULT_ORG_STORAGE_QUOTA_BYTES`, and optional `CLAMAV_SCAN_URL` in environment variables.
- **Legal Readiness Gate:** Populate `NEXT_PUBLIC_OPERATOR_LEGAL_NAME`, `NEXT_PUBLIC_OPERATOR_CONTACT_EMAIL`, `NEXT_PUBLIC_OPERATOR_ADDRESS`, and `NEXT_PUBLIC_GOVERNING_JURISDICTION` before public launch.
- **Backup Export:** Run `npm run backup:export` against an authorised `DATABASE_URL` and store exports in an encrypted off-site destination.
