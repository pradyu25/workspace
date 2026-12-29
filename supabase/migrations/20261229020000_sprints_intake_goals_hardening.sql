-- Peerup Collective — Sprints/Cycles, Billable Time Tracking, Intake/Triage, Initiatives/OKRs & Retention Settings
-- Apply after 20261229010000_security_hardening_and_storage.sql

-- 1. Organisation retention policy setting
alter table if exists public.organisations
  add column if not exists retention_days integer not null default 365;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_org_retention_days_min') then
    alter table public.organisations add constraint chk_org_retention_days_min check (retention_days >= 30);
  end if;
end $$;

-- 2. Extend time_entries for billable tracking
alter table if exists public.time_entries
  add column if not exists is_billable boolean not null default true;

create index if not exists idx_time_entries_org_user_started
  on public.time_entries(organisation_id, user_id, started_at desc);

-- 3. Sprints / Cycles
create table if not exists public.sprints (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  name text not null,
  goal text,
  status text not null default 'planned' check (status in ('planned', 'active', 'completed', 'cancelled')),
  start_date date not null,
  end_date date not null,
  capacity_points integer not null default 0 check (capacity_points >= 0),
  velocity_points integer,
  completed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_sprints_dates check (end_date >= start_date)
);

create table if not exists public.sprint_tasks (
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  sprint_id uuid not null references public.sprints(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  story_points integer not null default 1 check (story_points >= 0),
  added_at timestamptz not null default now(),
  primary key (sprint_id, task_id)
);

create index if not exists idx_sprints_org_status on public.sprints(organisation_id, status, start_date desc);
create index if not exists idx_sprint_tasks_task on public.sprint_tasks(task_id);

-- 4. Intake / Triage Queue
create table if not exists public.intake_items (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  description text,
  source text not null default 'internal' check (source in ('internal', 'customer', 'email', 'form', 'slack', 'github')),
  requester_name text,
  requester_email text,
  priority task_priority not null default 'medium',
  status text not null default 'triage' check (status in ('triage', 'accepted', 'declined', 'duplicate')),
  converted_task_id uuid references public.tasks(id) on delete set null,
  triaged_by uuid references public.profiles(id) on delete set null,
  triaged_at timestamptz,
  decision_note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_intake_org_status on public.intake_items(organisation_id, status, created_at desc);

-- 5. Initiatives & Key Results (OKRs / Goals)
create table if not exists public.initiatives (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'on_track' check (status in ('planned', 'on_track', 'at_risk', 'off_track', 'completed')),
  owner_id uuid references public.profiles(id) on delete set null,
  target_date date,
  progress_percent numeric(5,2) not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.key_results (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  initiative_id uuid not null references public.initiatives(id) on delete cascade,
  linked_project_id uuid references public.projects(id) on delete set null,
  title text not null,
  unit text not null default '%',
  start_value numeric(12,2) not null default 0,
  current_value numeric(12,2) not null default 0,
  target_value numeric(12,2) not null default 100,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_initiatives_org on public.initiatives(organisation_id, status);
create index if not exists idx_key_results_init on public.key_results(initiative_id);
create index if not exists idx_task_checklists_task on public.task_checklists(task_id, position);
create index if not exists idx_task_comments_task on public.task_comments(task_id, created_at asc);

-- 6. Enable & FORCE Row-Level Security on new tables
alter table public.sprints enable row level security;
alter table public.sprints force row level security;
alter table public.sprint_tasks enable row level security;
alter table public.sprint_tasks force row level security;
alter table public.intake_items enable row level security;
alter table public.intake_items force row level security;
alter table public.initiatives enable row level security;
alter table public.initiatives force row level security;
alter table public.key_results enable row level security;
alter table public.key_results force row level security;

drop policy if exists sprints_org_select on public.sprints;
create policy sprints_org_select on public.sprints
  for select to authenticated
  using (public.is_org_member(organisation_id));

drop policy if exists sprints_org_write on public.sprints;
create policy sprints_org_write on public.sprints
  for all to authenticated
  using (public.has_org_role(organisation_id, array['owner','super_admin','department_manager','project_manager','team_lead']))
  with check (public.has_org_role(organisation_id, array['owner','super_admin','department_manager','project_manager','team_lead']));

drop policy if exists sprint_tasks_org_select on public.sprint_tasks;
create policy sprint_tasks_org_select on public.sprint_tasks
  for select to authenticated
  using (public.is_org_member(organisation_id));

drop policy if exists sprint_tasks_org_write on public.sprint_tasks;
create policy sprint_tasks_org_write on public.sprint_tasks
  for all to authenticated
  using (public.has_org_role(organisation_id, array['owner','super_admin','department_manager','project_manager','team_lead','team_member']))
  with check (public.has_org_role(organisation_id, array['owner','super_admin','department_manager','project_manager','team_lead','team_member']));

drop policy if exists intake_org_select on public.intake_items;
create policy intake_org_select on public.intake_items
  for select to authenticated
  using (public.is_org_member(organisation_id));

drop policy if exists intake_org_write on public.intake_items;
create policy intake_org_write on public.intake_items
  for all to authenticated
  using (public.is_org_member(organisation_id))
  with check (public.is_org_member(organisation_id));

drop policy if exists initiatives_org_select on public.initiatives;
create policy initiatives_org_select on public.initiatives
  for select to authenticated
  using (public.is_org_member(organisation_id));

drop policy if exists initiatives_org_write on public.initiatives;
create policy initiatives_org_write on public.initiatives
  for all to authenticated
  using (public.has_org_role(organisation_id, array['owner','super_admin','executive','department_manager','project_manager']))
  with check (public.has_org_role(organisation_id, array['owner','super_admin','executive','department_manager','project_manager']));

drop policy if exists key_results_org_select on public.key_results;
create policy key_results_org_select on public.key_results
  for select to authenticated
  using (public.is_org_member(organisation_id));

drop policy if exists key_results_org_write on public.key_results;
create policy key_results_org_write on public.key_results
  for all to authenticated
  using (public.has_org_role(organisation_id, array['owner','super_admin','executive','department_manager','project_manager']))
  with check (public.has_org_role(organisation_id, array['owner','super_admin','executive','department_manager','project_manager']));
