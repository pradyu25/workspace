# Database Schema

Authoritative database: PostgreSQL with version-controlled SQL migrations in `supabase/migrations/`.

## Migrations

1. `20261226000000_initial.sql` — initial organisations, profiles, organisation_members, projects, tasks, task_assignments, audit_events.
2. `20261226001000_enterprise_schema.sql` — extends core tables and adds departments, teams, memberships, roles, permissions (34 seeded reference scopes), role_permissions, user_role_assignments, invitations, project_members, project_templates, project_custom_fields, project_status_history, project_deadlines, project_deadline_revisions, task_dependencies, task_checklists, task_comments, task_status_history, task_labels, milestones, timeline_baselines, project_risks, workload_allocations, time_entries, calendar_events, channels, channel_memberships, messages, message_reactions, message_revisions, read_receipts, folders, files, file_versions, upload_intents, file_permissions, file_share_links, file_comments, task_attachments, documents, document_updates, document_snapshots, document_permissions, notifications, notification_preferences, approval_workflows, approval_requests, approval_decisions, automation_rules, automation_execution_logs, scheduled_operations, analytics_events, policy_versions, consent_records, privacy_requests, data_retention_settings, security_events, integration_settings.
3. `20261226002000_rls_and_functions.sql` — helper functions (`is_org_member`, `has_org_role`, `is_channel_member`, `can_access_channel`), recursive cycle-prevention trigger on `task_dependencies`, `updated_at` triggers, and RLS enabled on all public tables with core policies.

## Verification

Run `npm run db:security-check` against any provisioned PostgreSQL instance to assert RLS is enabled on all public tables.
