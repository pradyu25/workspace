create extension if not exists "pgcrypto";
create type project_status as enum ('planned','active','on_hold','completed','cancelled');
create type task_status as enum ('todo','in_progress','in_review','done','cancelled');
create type task_priority as enum ('low','medium','high','urgent');

create table if not exists organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists organisation_members (
  organisation_id uuid not null references organisations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  primary key (organisation_id, user_id)
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organisations(id) on delete cascade,
  name text not null,
  description text,
  status project_status not null default 'planned',
  start_date date,
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text,
  status task_status not null default 'todo',
  priority task_priority not null default 'medium',
  position integer not null default 0,
  due_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists task_assignments (
  task_id uuid not null references tasks(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create table if not exists audit_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references organisations(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists projects_organisation_idx on projects(organization_id);
create index if not exists tasks_project_status_idx on tasks(project_id, status);
create index if not exists tasks_due_date_idx on tasks(due_date);
create index if not exists audit_events_org_created_idx on audit_events(organisation_id, created_at desc);
create index if not exists tasks_search_idx on tasks using gin(to_tsvector('english', coalesce(title,'') || ' ' || coalesce(description,'')));

alter table organisations enable row level security;
alter table profiles enable row level security;
alter table organisation_members enable row level security;
alter table projects enable row level security;
alter table tasks enable row level security;
alter table task_assignments enable row level security;
alter table audit_events enable row level security;
