-- Peerup Collective — Teams Management & Independent / Daily Tasks Schema
-- Runs after 20261226002000_rls_and_functions.sql
-- Enables non-project (independent) daily tasks, team task assignment,
-- and complete RLS policies for teams, team_memberships, and task_assignments.

-- ── Backfill organisation_id on existing project tasks ───────────────────────
update tasks t
set organisation_id = p.organization_id
from projects p
where t.project_id = p.id
  and t.organisation_id is null;

-- ── Allow Independent (Non-Project) & Daily Tasks ────────────────────────────
alter table tasks alter column project_id drop not null;

alter table tasks
  add column if not exists team_id uuid references teams(id) on delete set null,
  add column if not exists is_daily boolean not null default false;

do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'tasks_org_or_project_check'
  ) then
    alter table tasks
      add constraint tasks_org_or_project_check
      check (project_id is not null or organisation_id is not null);
  end if;
end $$;

create index if not exists tasks_org_due_date_idx on tasks(organisation_id, due_date);
create index if not exists tasks_team_status_idx on tasks(team_id, status);
create index if not exists tasks_daily_idx on tasks(organisation_id, is_daily, due_date) where is_daily = true;

-- ── Update Tasks RLS for Independent & Project Tasks ─────────────────────────
drop policy if exists tasks_select on tasks;
create policy tasks_select on tasks for select
  using (
    (
      project_id is not null and exists (
        select 1 from projects p
        where p.id = tasks.project_id
          and public.is_org_member(p.organization_id)
      )
    )
    or (
      project_id is null
      and organisation_id is not null
      and public.is_org_member(organisation_id)
    )
  );

drop policy if exists tasks_write on tasks;
create policy tasks_write on tasks for all
  using (
    (
      project_id is not null and exists (
        select 1 from projects p
        where p.id = tasks.project_id
          and p.archived_at is null
          and public.is_org_member(p.organization_id)
      )
    )
    or (
      project_id is null
      and organisation_id is not null
      and public.is_org_member(organisation_id)
    )
  )
  with check (
    (
      project_id is not null and exists (
        select 1 from projects p
        where p.id = tasks.project_id
          and p.archived_at is null
          and public.is_org_member(p.organization_id)
      )
    )
    or (
      project_id is null
      and organisation_id is not null
      and public.is_org_member(organisation_id)
    )
  );

-- ── Teams & Team Memberships RLS Policies ────────────────────────────────────
drop policy if exists teams_select on teams;
create policy teams_select on teams for select
  using (public.is_org_member(organisation_id));

drop policy if exists teams_write on teams;
create policy teams_write on teams for all
  using (public.has_org_role(organisation_id, array['owner', 'super_admin', 'department_manager', 'project_manager']))
  with check (public.has_org_role(organisation_id, array['owner', 'super_admin', 'department_manager', 'project_manager']));

drop policy if exists team_memberships_select on team_memberships;
create policy team_memberships_select on team_memberships for select
  using (public.is_org_member(organisation_id));

drop policy if exists team_memberships_write on team_memberships;
create policy team_memberships_write on team_memberships for all
  using (public.has_org_role(organisation_id, array['owner', 'super_admin', 'department_manager', 'project_manager']))
  with check (public.has_org_role(organisation_id, array['owner', 'super_admin', 'department_manager', 'project_manager']));

-- ── Task Assignments RLS Policies ────────────────────────────────────────────
drop policy if exists task_assignments_select on task_assignments;
create policy task_assignments_select on task_assignments for select
  using (
    exists (
      select 1 from tasks t
      where t.id = task_assignments.task_id
        and (
          (t.organisation_id is not null and public.is_org_member(t.organisation_id))
          or exists (
            select 1 from projects p
            where p.id = t.project_id and public.is_org_member(p.organization_id)
          )
        )
    )
  );

drop policy if exists task_assignments_write on task_assignments;
create policy task_assignments_write on task_assignments for all
  using (
    exists (
      select 1 from tasks t
      where t.id = task_assignments.task_id
        and (
          (t.organisation_id is not null and public.is_org_member(t.organisation_id))
          or exists (
            select 1 from projects p
            where p.id = t.project_id and public.is_org_member(p.organization_id)
          )
        )
    )
  )
  with check (
    exists (
      select 1 from tasks t
      where t.id = task_assignments.task_id
        and (
          (t.organisation_id is not null and public.is_org_member(t.organisation_id))
          or exists (
            select 1 from projects p
            where p.id = t.project_id and public.is_org_member(p.organization_id)
          )
        )
    )
  );
