-- Peerup Collective — Enterprise Multi-Tenant Schema Extension
-- Runs after 20261226000000_initial.sql
-- Uses UTC timestamps (timestamptz), UUID primary keys, strict FKs, tenant identifiers,
-- uniqueness constraints, full-text search indexes, and immutable history tables.

-- ── Enums ────────────────────────────────────────────────────────────────────
do $$ begin
  create type org_member_status as enum ('active', 'invited', 'suspended', 'deactivated');
exception when duplicate_object then null; end $$;

do $$ begin
  create type visibility_scope as enum ('private', 'team', 'department', 'organisation');
exception when duplicate_object then null; end $$;

do $$ begin
  create type schedule_health as enum (
    'on_track', 'upcoming', 'due_today', 'at_risk', 'overdue',
    'blocked', 'completed_on_time', 'completed_late'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type progress_method as enum ('task_based', 'weighted', 'milestone_based');
exception when duplicate_object then null; end $$;

do $$ begin
  create type channel_kind as enum ('public', 'private', 'project', 'department', 'announcement', 'dm', 'group');
exception when duplicate_object then null; end $$;

do $$ begin
  create type approval_mode as enum ('single', 'sequential', 'parallel', 'conditional');
exception when duplicate_object then null; end $$;

do $$ begin
  create type approval_status as enum ('pending', 'approved', 'rejected', 'escalated', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type scan_status as enum ('unscanned', 'pending', 'clean', 'quarantined', 'blocked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type privacy_request_status as enum ('submitted', 'verified', 'in_progress', 'completed', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type upload_intent_status as enum ('initiated', 'uploading', 'finalized', 'expired', 'failed');
exception when duplicate_object then null; end $$;

-- ── Identity & Organisational Structure ──────────────────────────────────────
alter table organisations
  add column if not exists brand_primary_color text not null default '#3455DB',
  add column if not exists logo_url text,
  add column if not exists default_timezone text not null default 'UTC',
  add column if not exists working_days integer[] not null default array[1,2,3,4,5],
  add column if not exists working_hours jsonb not null default '{"start":"09:00","end":"17:00"}'::jsonb,
  add column if not exists holiday_calendar jsonb not null default '[]'::jsonb,
  add column if not exists default_workflow_stages jsonb not null default '[{"key":"backlog","label":"Backlog","wipLimit":null,"requiresApproval":false},{"key":"todo","label":"To do","wipLimit":null,"requiresApproval":false},{"key":"in_progress","label":"In progress","wipLimit":5,"requiresApproval":false},{"key":"in_review","label":"In review","wipLimit":5,"requiresApproval":true},{"key":"done","label":"Completed","wipLimit":null,"requiresApproval":false}]'::jsonb,
  add column if not exists storage_quota_bytes bigint not null default 536870912,
  add column if not exists storage_used_bytes bigint not null default 0,
  add column if not exists member_quota integer not null default 100,
  add column if not exists external_sharing_enabled boolean not null default false,
  add column if not exists preferences jsonb not null default '{}'::jsonb;

alter table profiles
  add column if not exists email text,
  add column if not exists job_title text,
  add column if not exists timezone text not null default 'UTC',
  add column if not exists theme text not null default 'system',
  add column if not exists locale text not null default 'en-GB';

alter table organisation_members
  add column if not exists status org_member_status not null default 'active',
  add column if not exists weekly_capacity_hours numeric(5,2) not null default 40,
  add column if not exists invited_by uuid references profiles(id) on delete set null,
  add column if not exists joined_at timestamptz not null default now(),
  add column if not exists deactivated_at timestamptz;

create table if not exists departments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  name text not null,
  description text,
  head_user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, name)
);

create table if not exists teams (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  name text not null,
  description text,
  lead_user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, name)
);

create table if not exists department_memberships (
  organisation_id uuid not null references organisations(id) on delete cascade,
  department_id uuid not null references departments(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (department_id, user_id)
);

create table if not exists team_memberships (
  organisation_id uuid not null references organisations(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table if not exists roles (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  key text not null,
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, key)
);

create table if not exists permissions (
  key text primary key,
  category text not null,
  description text not null
);

create table if not exists role_permissions (
  role_id uuid not null references roles(id) on delete cascade,
  permission_key text not null references permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

create table if not exists user_role_assignments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role_id uuid not null references roles(id) on delete cascade,
  scope_type text not null default 'organisation',
  scope_id uuid,
  assigned_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  email text not null,
  role_key text not null default 'team_member',
  token_hash text not null unique,
  invited_by uuid references profiles(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references profiles(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ── Project & Task Extensions ────────────────────────────────────────────────
alter table projects
  add column if not exists project_code text,
  add column if not exists client_name text,
  add column if not exists department_id uuid references departments(id) on delete set null,
  add column if not exists team_id uuid references teams(id) on delete set null,
  add column if not exists owner_id uuid references profiles(id) on delete set null,
  add column if not exists manager_id uuid references profiles(id) on delete set null,
  add column if not exists priority task_priority not null default 'medium',
  add column if not exists budget numeric(14,2),
  add column if not exists currency text not null default 'USD',
  add column if not exists estimated_hours numeric(10,2) not null default 0,
  add column if not exists progress_method progress_method not null default 'task_based',
  add column if not exists progress_percent numeric(5,2) not null default 0,
  add column if not exists visibility visibility_scope not null default 'organisation',
  add column if not exists original_due_date date,
  add column if not exists requires_closure_approval boolean not null default false,
  add column if not exists closure_approved_at timestamptz,
  add column if not exists tags text[] not null default array[]::text[],
  add column if not exists custom_fields jsonb not null default '{}'::jsonb,
  add column if not exists board_config jsonb not null default '{}'::jsonb,
  add column if not exists archived_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists version integer not null default 1;

create table if not exists project_members (
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  project_role text not null default 'member',
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists project_templates (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  name text not null,
  description text,
  default_stages jsonb not null default '[]'::jsonb,
  default_tasks jsonb not null default '[]'::jsonb,
  default_milestones jsonb not null default '[]'::jsonb,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists project_custom_fields (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  entity_type text not null default 'project',
  field_key text not null,
  label text not null,
  field_type text not null check (field_type in ('text', 'number', 'date', 'select', 'boolean')),
  options jsonb not null default '[]'::jsonb,
  required boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organisation_id, entity_type, field_key)
);

create table if not exists project_status_history (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  previous_status project_status,
  new_status project_status not null,
  changed_by uuid references profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists project_deadlines (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  label text not null,
  original_due_date date not null,
  current_due_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists project_deadline_revisions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  deadline_id uuid references project_deadlines(id) on delete set null,
  previous_date date not null,
  new_date date not null,
  reason text not null,
  changed_by uuid references profiles(id) on delete set null,
  approval_request_id uuid,
  created_at timestamptz not null default now()
);

alter table tasks
  add column if not exists organisation_id uuid references organisations(id) on delete cascade,
  add column if not exists task_code text,
  add column if not exists stage_key text not null default 'todo',
  add column if not exists owner_id uuid references profiles(id) on delete set null,
  add column if not exists parent_task_id uuid references tasks(id) on delete cascade,
  add column if not exists start_date date,
  add column if not exists estimated_hours numeric(8,2) not null default 0,
  add column if not exists actual_hours numeric(8,2) not null default 0,
  add column if not exists weight numeric(8,2) not null default 1,
  add column if not exists labels text[] not null default array[]::text[],
  add column if not exists custom_fields jsonb not null default '{}'::jsonb,
  add column if not exists requires_approval boolean not null default false,
  add column if not exists approved_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists blocked_reason text,
  add column if not exists recurrence_rule jsonb,
  add column if not exists recurrence_source_id uuid references tasks(id) on delete set null,
  add column if not exists recurrence_instance_date date,
  add column if not exists version integer not null default 1;

create unique index if not exists tasks_recurrence_idempotent_idx
  on tasks (recurrence_source_id, recurrence_instance_date)
  where recurrence_source_id is not null and recurrence_instance_date is not null;

create table if not exists task_dependencies (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  predecessor_task_id uuid not null references tasks(id) on delete cascade,
  successor_task_id uuid not null references tasks(id) on delete cascade,
  dependency_type text not null default 'finish_to_start' check (dependency_type in ('finish_to_start', 'start_to_start', 'finish_to_finish', 'start_to_finish')),
  lag_days integer not null default 0,
  created_at timestamptz not null default now(),
  check (predecessor_task_id <> successor_task_id),
  unique (predecessor_task_id, successor_task_id)
);

create table if not exists task_checklists (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  task_id uuid not null references tasks(id) on delete cascade,
  title text not null,
  is_completed boolean not null default false,
  position integer not null default 0,
  completed_by uuid references profiles(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists task_comments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  task_id uuid not null references tasks(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists task_status_history (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  task_id uuid not null references tasks(id) on delete cascade,
  previous_status task_status,
  new_status task_status not null,
  previous_stage text,
  new_stage text,
  changed_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists task_labels (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  name text not null,
  color text not null default '#3455DB',
  unique (organisation_id, name)
);

create table if not exists milestones (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text,
  due_date date not null,
  original_due_date date not null,
  weight numeric(8,2) not null default 1,
  requires_approval boolean not null default true,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists timeline_baselines (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  snapshot jsonb not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists project_risks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text,
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'mitigating', 'resolved', 'accepted')),
  owner_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workload_allocations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  week_start date not null,
  allocated_hours numeric(5,2) not null check (allocated_hours >= 0 and allocated_hours <= 168),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, user_id, week_start)
);

create table if not exists time_entries (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  user_id uuid not null references profiles(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  note text,
  is_manual boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists calendar_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  title text not null,
  description text,
  event_type text not null default 'meeting' check (event_type in ('meeting', 'deadline', 'milestone', 'holiday', 'personal')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'UTC',
  recurrence_rule jsonb,
  agenda text,
  notes text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);

-- ── Communication ────────────────────────────────────────────────────────────
create table if not exists channels (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  kind channel_kind not null default 'public',
  name text,
  description text,
  is_archived boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists channel_memberships (
  organisation_id uuid not null references organisations(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null default 'member',
  muted boolean not null default false,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  parent_message_id uuid references messages(id) on delete cascade,
  client_message_id text,
  body text not null,
  mentions uuid[] not null default array[]::uuid[],
  linked_project_id uuid references projects(id) on delete set null,
  linked_task_id uuid references tasks(id) on delete set null,
  is_pinned boolean not null default false,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (channel_id, sender_id, client_message_id)
);

create table if not exists message_reactions (
  message_id uuid not null references messages(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists message_revisions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  previous_body text not null,
  edited_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists read_receipts (
  channel_id uuid not null references channels(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  last_read_message_id uuid references messages(id) on delete set null,
  read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

-- ── Files & Documents ────────────────────────────────────────────────────────
create table if not exists folders (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  parent_folder_id uuid references folders(id) on delete cascade,
  name text not null,
  visibility visibility_scope not null default 'organisation',
  created_by uuid references profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  folder_id uuid references folders(id) on delete set null,
  name text not null,
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  checksum_sha256 text,
  current_version integer not null default 1,
  scan_status scan_status not null default 'unscanned',
  locked_by uuid references profiles(id) on delete set null,
  locked_at timestamptz,
  visibility visibility_scope not null default 'organisation',
  uploaded_by uuid references profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists file_versions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  version_number integer not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  checksum_sha256 text,
  uploaded_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (file_id, version_number)
);

create table if not exists upload_intents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  folder_id uuid references folders(id) on delete set null,
  file_id uuid references files(id) on delete set null,
  file_name text not null,
  mime_type text not null,
  expected_size_bytes bigint not null check (expected_size_bytes > 0),
  storage_path text not null unique,
  status upload_intent_status not null default 'initiated',
  created_by uuid not null references profiles(id) on delete cascade,
  expires_at timestamptz not null,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists file_permissions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  team_id uuid references teams(id) on delete cascade,
  can_view boolean not null default true,
  can_download boolean not null default true,
  can_edit boolean not null default false,
  can_share boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists file_share_links (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  token_hash text not null unique,
  allow_download boolean not null default true,
  max_downloads integer,
  download_count integer not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists file_comments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists task_attachments (
  task_id uuid not null references tasks(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  organisation_id uuid not null references organisations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, file_id)
);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  title text not null,
  category text not null default 'note' check (category in ('note', 'meeting_minutes', 'knowledge_base', 'project_doc', 'template')),
  content_html text not null default '',
  content_text text not null default '',
  visibility visibility_scope not null default 'organisation',
  version integer not null default 1,
  created_by uuid references profiles(id) on delete set null,
  updated_by uuid references profiles(id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists document_updates (
  id bigserial primary key,
  organisation_id uuid not null references organisations(id) on delete cascade,
  document_id uuid not null references documents(id) on delete cascade,
  update_base64 text not null,
  author_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists document_snapshots (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  document_id uuid not null references documents(id) on delete cascade,
  version integer not null,
  content_html text not null,
  snapshot_base64 text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

create table if not exists document_permissions (
  document_id uuid not null references documents(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  organisation_id uuid not null references organisations(id) on delete cascade,
  access_level text not null default 'view' check (access_level in ('view', 'comment', 'edit', 'admin')),
  primary key (document_id, user_id)
);

-- ── Operations, Workflows, Approvals, Governance ─────────────────────────────
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  recipient_id uuid not null references profiles(id) on delete cascade,
  category text not null,
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  dedup_key text,
  delivery_status text not null default 'delivered' check (delivery_status in ('pending', 'delivered', 'failed')),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (recipient_id, dedup_key)
);

create table if not exists notification_preferences (
  user_id uuid not null references profiles(id) on delete cascade,
  organisation_id uuid not null references organisations(id) on delete cascade,
  in_app_enabled boolean not null default true,
  browser_enabled boolean not null default false,
  email_enabled boolean not null default false,
  mentions_only boolean not null default false,
  digest_frequency text not null default 'immediate' check (digest_frequency in ('immediate', 'hourly', 'daily', 'off')),
  primary key (user_id, organisation_id)
);

create table if not exists approval_workflows (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  name text not null,
  entity_type text not null,
  mode approval_mode not null default 'sequential',
  steps jsonb not null default '[]'::jsonb,
  segregation_of_duties boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists approval_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  workflow_id uuid references approval_workflows(id) on delete set null,
  entity_type text not null,
  entity_id uuid not null,
  title text not null,
  summary text,
  requested_by uuid not null references profiles(id) on delete cascade,
  mode approval_mode not null default 'single',
  current_step integer not null default 0,
  steps jsonb not null default '[]'::jsonb,
  status approval_status not null default 'pending',
  due_at timestamptz,
  segregation_of_duties boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists approval_decisions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  request_id uuid not null references approval_requests(id) on delete cascade,
  step_index integer not null default 0,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  delegated_from uuid references profiles(id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected', 'delegated')),
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists automation_rules (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  name text not null,
  trigger_event text not null,
  conditions jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  is_enabled boolean not null default true,
  max_runs_per_hour integer not null default 60,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists automation_execution_logs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  rule_id uuid not null references automation_rules(id) on delete cascade,
  idempotency_key text not null unique,
  trigger_event text not null,
  status text not null check (status in ('succeeded', 'failed', 'skipped', 'loop_blocked')),
  error_message text,
  details jsonb not null default '{}'::jsonb,
  executed_at timestamptz not null default now()
);

create table if not exists scheduled_operations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  operation_type text not null,
  run_after timestamptz not null,
  idempotency_key text not null unique,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists analytics_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  event_name text not null,
  entity_type text,
  entity_id uuid,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists policy_versions (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  version text not null,
  title text not null,
  summary text,
  requires_reacceptance boolean not null default false,
  published_at timestamptz not null default now(),
  unique (slug, version)
);

create table if not exists consent_records (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  user_id uuid references profiles(id) on delete set null,
  subject_identifier text,
  purpose text not null check (purpose in ('terms_acceptance', 'privacy_acknowledgement', 'optional_analytics', 'optional_preferences')),
  policy_slug text not null,
  policy_version text not null,
  granted boolean not null,
  recorded_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create table if not exists privacy_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  requester_id uuid references profiles(id) on delete set null,
  requester_email text not null,
  request_type text not null check (request_type in ('access', 'export', 'rectification', 'erasure', 'restriction', 'objection', 'copyright_report')),
  details text,
  status privacy_request_status not null default 'submitted',
  handled_by uuid references profiles(id) on delete set null,
  resolution_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists data_retention_settings (
  organisation_id uuid primary key references organisations(id) on delete cascade,
  audit_log_retention_days integer not null default 365,
  deleted_file_recovery_days integer not null default 30,
  inactive_invitation_days integer not null default 14,
  message_retention_days integer,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists security_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  event_type text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'high', 'critical')),
  outcome text not null default 'recorded',
  correlation_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists integration_settings (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  provider text not null,
  is_enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (organisation_id, provider)
);

-- Extend existing audit_events with immutable detail fields
alter table audit_events
  add column if not exists previous_state jsonb,
  add column if not exists new_state jsonb,
  add column if not exists outcome text not null default 'success',
  add column if not exists reason text,
  add column if not exists correlation_id text;

-- ── Indexes & Full-Text Search ───────────────────────────────────────────────
create index if not exists projects_status_idx on projects(organization_id, status);
create index if not exists projects_due_date_idx on projects(due_date) where archived_at is null;
create index if not exists tasks_org_status_idx on tasks(organisation_id, status);
create index if not exists tasks_stage_pos_idx on tasks(project_id, stage_key, position);
create index if not exists messages_channel_created_idx on messages(channel_id, created_at desc);
create index if not exists messages_search_idx on messages using gin(to_tsvector('english', coalesce(body,'')));
create index if not exists documents_search_idx on documents using gin(to_tsvector('english', coalesce(title,'') || ' ' || coalesce(content_text,'')));
create index if not exists files_org_folder_idx on files(organisation_id, folder_id) where deleted_at is null;
create index if not exists files_search_idx on files using gin(to_tsvector('english', coalesce(name,'')));
create index if not exists projects_search_idx on projects using gin(to_tsvector('english', coalesce(name,'') || ' ' || coalesce(description,'')));
create index if not exists notifications_recipient_unread_idx on notifications(recipient_id, created_at desc) where read_at is null;
create index if not exists approvals_org_status_idx on approval_requests(organisation_id, status);
create index if not exists invitations_org_email_idx on invitations(organisation_id, lower(email));
create index if not exists consent_user_purpose_idx on consent_records(user_id, purpose, recorded_at desc);
create index if not exists security_events_org_created_idx on security_events(organisation_id, created_at desc);
create index if not exists calendar_events_org_range_idx on calendar_events(organisation_id, starts_at, ends_at);

-- ── Seed Standard Permission Definitions (reference metadata, no customer data)
insert into permissions (key, category, description) values
  ('org.read', 'organisation', 'View organisation settings and profile'),
  ('org.manage', 'organisation', 'Update organisation profile, branding, and defaults'),
  ('members.read', 'members', 'View member directory'),
  ('members.invite', 'members', 'Invite new members'),
  ('members.manage', 'members', 'Activate, deactivate, and assign roles to members'),
  ('roles.manage', 'roles', 'Create and modify custom roles and permissions'),
  ('projects.create', 'projects', 'Create new projects'),
  ('projects.read', 'projects', 'View accessible projects'),
  ('projects.edit', 'projects', 'Edit project details and settings'),
  ('projects.archive', 'projects', 'Archive and restore projects'),
  ('projects.delete', 'projects', 'Delete projects subject to retention policy'),
  ('tasks.create', 'tasks', 'Create tasks and subtasks'),
  ('tasks.edit', 'tasks', 'Edit and move tasks'),
  ('tasks.assign', 'tasks', 'Assign and reassign tasks'),
  ('tasks.delete', 'tasks', 'Delete tasks'),
  ('deadlines.manage', 'projects', 'Modify project and task deadlines'),
  ('approvals.submit', 'approvals', 'Submit approval requests'),
  ('approvals.decide', 'approvals', 'Approve or reject assigned requests'),
  ('approvals.manage', 'approvals', 'Configure approval workflows'),
  ('files.read', 'files', 'View accessible files'),
  ('files.upload', 'files', 'Upload files and new versions'),
  ('files.download', 'files', 'Download accessible files'),
  ('files.share', 'files', 'Create internal or external share links'),
  ('files.delete', 'files', 'Soft-delete or recover files'),
  ('channels.read', 'messaging', 'Access authorised channels'),
  ('channels.manage', 'messaging', 'Create and manage channels'),
  ('messages.send', 'messaging', 'Send messages in authorised channels'),
  ('documents.edit', 'documents', 'Create and edit collaborative documents'),
  ('reports.read', 'reports', 'View reports and dashboards'),
  ('data.export', 'governance', 'Export authorised records to CSV/JSON'),
  ('automations.manage', 'automations', 'Create and manage automation rules'),
  ('admin.access', 'admin', 'Access administration center'),
  ('security.logs', 'security', 'View audit logs and security events'),
  ('privacy.manage', 'privacy', 'Manage policies, retention, and privacy requests')
on conflict (key) do nothing;
