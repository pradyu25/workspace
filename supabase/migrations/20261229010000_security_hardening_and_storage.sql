-- Peerup Collective — Security Hardening, RLS Tightening, Immutability, Constraints, Indexes & Private Storage Bucket
-- Apply after 20261229000000_peerup_teams_and_daily_tasks.sql

-- 1. Fix legacy default role ('member' is not a valid BUILT_IN_ROLES key)
alter table if exists public.organisation_members
  alter column role set default 'team_member';

-- 2. Harden SECURITY DEFINER helper functions (revoke PUBLIC/anon execute)
do $$
begin
  if exists (select 1 from pg_proc where proname = 'is_org_member') then
    revoke execute on function public.is_org_member(uuid) from public, anon;
  end if;
  if exists (select 1 from pg_proc where proname = 'has_org_role') then
    revoke execute on function public.has_org_role(uuid, text[]) from public, anon;
  end if;
  if exists (select 1 from pg_proc where proname = 'is_channel_member') then
    revoke execute on function public.is_channel_member(uuid) from public, anon;
  end if;
  if exists (select 1 from pg_proc where proname = 'can_access_channel') then
    revoke execute on function public.can_access_channel(uuid) from public, anon;
  end if;
end $$;

-- 3. Audit & security event immutability triggers (tamper resistance)
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Audit and security logs are immutable and cannot be modified or deleted.';
end;
$$;

drop trigger if exists trg_audit_events_immutable on public.audit_events;
create trigger trg_audit_events_immutable
  before update or delete on public.audit_events
  for each row execute function public.prevent_audit_mutation();

drop trigger if exists trg_security_events_immutable on public.security_events;
create trigger trg_security_events_immutable
  before update or delete on public.security_events
  for each row execute function public.prevent_audit_mutation();

-- 4. Auto-provision profiles row on Supabase Auth user signup
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(coalesce(new.email, 'user'), '@', 1))
  )
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email);
  return new;
end;
$$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'users') then
    drop trigger if exists on_auth_user_created on auth.users;
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function public.handle_new_auth_user();
  end if;
end $$;

-- 5. Enable FORCE ROW LEVEL SECURITY on core tenant tables
alter table if exists public.organisations force row level security;
alter table if exists public.organisation_members force row level security;
alter table if exists public.projects force row level security;
alter table if exists public.tasks force row level security;
alter table if exists public.task_assignments force row level security;
alter table if exists public.documents force row level security;
alter table if exists public.files force row level security;
alter table if exists public.channels force row level security;
alter table if exists public.messages force row level security;
alter table if exists public.approval_requests force row level security;
alter table if exists public.approval_decisions force row level security;
alter table if exists public.audit_events force row level security;
alter table if exists public.notifications force row level security;
alter table if exists public.invitations force row level security;

-- 6. Tighten overly permissive RLS policies
drop policy if exists audit_events_insert on public.audit_events;
create policy audit_events_insert on public.audit_events
  for insert to authenticated
  with check (
    actor_id = auth.uid()
    and (organisation_id is null or public.is_org_member(organisation_id))
  );

drop policy if exists notifications_self on public.notifications;
drop policy if exists notifications_select_self on public.notifications;
create policy notifications_select_self on public.notifications
  for select to authenticated
  using (recipient_id = auth.uid());
drop policy if exists notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- Restrict tasks visibility to owner/assignee/project member/org-visible (excluding external guests)
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
  for select to authenticated
  using (
    owner_id = auth.uid()
    or exists (select 1 from public.task_assignments ta where ta.task_id = tasks.id and ta.user_id = auth.uid())
    or exists (
      select 1 from public.projects p
      where p.id = tasks.project_id
        and public.is_org_member(p.organization_id)
        and (
          public.has_org_role(p.organization_id, array['owner', 'super_admin'])
          or p.owner_id = auth.uid()
          or p.manager_id = auth.uid()
          or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.user_id = auth.uid())
          or (p.visibility = 'organisation' and not public.has_org_role(p.organization_id, array['external_guest']))
        )
    )
    or (
      tasks.project_id is null
      and tasks.organisation_id is not null
      and public.has_org_role(tasks.organisation_id, array['owner', 'super_admin'])
    )
  );

-- 7. Data integrity CHECK constraints (idempotent)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_org_storage_used_nonneg') then
    alter table public.organisations add constraint chk_org_storage_used_nonneg check (storage_used_bytes >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_projects_progress_range') then
    alter table public.projects add constraint chk_projects_progress_range check (progress_percent >= 0 and progress_percent <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_tasks_weight_pos') then
    alter table public.tasks add constraint chk_tasks_weight_pos check (weight > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_tasks_est_hours_nonneg') then
    alter table public.tasks add constraint chk_tasks_est_hours_nonneg check (estimated_hours >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_files_version_pos') then
    alter table public.files add constraint chk_files_version_pos check (current_version >= 1);
  end if;
end $$;

-- 8. Performance & security lookup indexes
create index if not exists idx_org_members_user_status on public.organisation_members(user_id, status);
create index if not exists idx_project_members_user on public.project_members(user_id);
create index if not exists idx_team_memberships_user on public.team_memberships(user_id);
create index if not exists idx_channel_memberships_user on public.channel_memberships(user_id);
create index if not exists idx_task_assignments_user on public.task_assignments(user_id);
create index if not exists idx_approval_requests_entity on public.approval_requests(entity_type, entity_id);
create index if not exists idx_file_permissions_file_user on public.file_permissions(file_id, user_id);
create index if not exists idx_upload_intents_expiry_status on public.upload_intents(expires_at, status);
create index if not exists idx_documents_org_archived on public.documents(organisation_id, archived_at);

-- 9. Private Supabase Storage bucket & tenant-scoped RLS policies
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('peerup-private-files', 'peerup-private-files', false, 26214400)
    on conflict (id) do update set public = false, file_size_limit = 26214400;
  end if;
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    drop policy if exists peerup_private_files_select on storage.objects;
    create policy peerup_private_files_select on storage.objects
      for select to authenticated
      using (
        bucket_id = 'peerup-private-files'
        and (storage.foldername(name))[1] = 'org'
        and public.is_org_member(((storage.foldername(name))[2])::uuid)
      );

    drop policy if exists peerup_private_files_insert on storage.objects;
    create policy peerup_private_files_insert on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'peerup-private-files'
        and (storage.foldername(name))[1] = 'org'
        and public.is_org_member(((storage.foldername(name))[2])::uuid)
      );

    drop policy if exists peerup_private_files_delete on storage.objects;
    create policy peerup_private_files_delete on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'peerup-private-files'
        and (storage.foldername(name))[1] = 'org'
        and public.has_org_role(((storage.foldername(name))[2])::uuid, array['owner', 'super_admin', 'project_manager'])
      );
  end if;
end $$;
