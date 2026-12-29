# API Reference

All endpoints return JSON (`{ data, ... }` on success, `{ error, details? }` on error). When `DATABASE_URL` is unset, database-backed routes return `503`. Protected routes require an authenticated Supabase session and active organisation membership (`401`/`403`).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Database & auth configuration health |
| `GET` | `/api/auth/me` | Active user, organisations, role, effective permissions |
| `GET/POST` | `/api/organisations` | List or create organisations (transactional owner setup) |
| `GET/PATCH` | `/api/organisations/[id]/members` | Directory & role/status/capacity management |
| `GET/POST` | `/api/organisations/[id]/departments` | List or create departments |
| `GET/POST` | `/api/organisations/[id]/teams` | List teams (with members & open task counts) or create a team |
| `GET/PATCH/DELETE` | `/api/organisations/[id]/teams/[teamId]` | View, update/sync members, or delete a team |
| `GET/POST` | `/api/organisations/[id]/roles` | Built-in matrix & custom role creation |
| `GET/POST/DELETE` | `/api/invitations` | Single-use expiring invitation links |
| `POST` | `/api/invitations/accept` | Atomic single-use invite acceptance |
| `GET/POST` | `/api/projects` | List (with schedule health) or create projects |
| `GET/PATCH/DELETE` | `/api/projects/[id]` | Detail (progress/schedule/members/risks), deadline revision reason, archive/restore |
| `GET/POST` | `/api/tasks` | List (filter by project, team, scope, daily, assignee) or create project/independent daily tasks |
| `PATCH/DELETE` | `/api/tasks/[id]` | Update (including team/assignees/project/daily) with atomic optimistic concurrency (`version`) & status history |
| `POST` | `/api/tasks/[id]/dependencies` | Add dependency with DAG cycle check |
| `GET/POST` | `/api/messages/channels` | Authorised channels (private DM protection) |
| `GET/POST` | `/api/messages` | Messages with idempotent `clientMessageId` |
| `GET` | `/api/files` | Accessible files, folders, storage quota |
| `POST` | `/api/files/upload-intent` | Policy/quota-checked signed upload intent |
| `POST` | `/api/files/finalize` | Immutable version creation & quota update |
| `GET` | `/api/files/[id]/download` | Short-lived (60s) download URL + safe headers |
| `GET/POST` | `/api/documents` | List or create collaborative docs |
| `GET/PATCH` | `/api/documents/[id]` | Fetch/update HTML + Yjs CRDT update + snapshots |
| `GET/POST` | `/api/calendar` | Events, milestones, project deadlines |
| `GET/POST` | `/api/approvals` | Approval requests |
| `POST` | `/api/approvals/[id]/decision` | Transactional decision with SoD & mandatory rejection reason |
| `GET` | `/api/workload` | Capacity, allocations, logged hours |
| `GET/PATCH` | `/api/notifications` | Inbox & mark read |
| `GET/POST` | `/api/automations` | Automation rules & execution logs |
| `GET` | `/api/reports` | Live schedule breakdown, summary, recent activity |
| `GET` | `/api/search` | Tenant & visibility-scoped search |
| `GET` | `/api/audit-logs` | Immutable audit & security events |
| `GET/POST` | `/api/privacy/consents` | Record/withdraw versioned consents |
| `GET/POST` | `/api/privacy/requests` | Privacy & copyright request intake |
| `GET` | `/api/privacy/policies` | 11 legal policy templates + readiness flag |
| `POST` | `/api/analytics/events` | Consent-gated, PII-stripped first-party analytics |
