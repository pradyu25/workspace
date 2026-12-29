-- Peerup Collective — Row-Level Security, Authorisation Helpers & Triggers
-- Enforces strict tenant isolation, private DM protection (no admin snooping),
-- immutable audit logs, and cycle-free task dependencies at the database layer.

-- ── Helper Functions ─────────────────────────────────────────────────────────
create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from organisation_members om
    where om.organisation_id = target_org
      and om.user_id = auth.uid()
      and om.status = 'active'
  );
$$;

create or replace function public.has_org_role(target_org uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from organisation_members om
    where om.organisation_id = target_org
      and om.user_id = auth.uid()
      and om.status = 'active'
      and om.role = any(allowed_roles)
  );
$$;

create or replace function public.is_channel_member(target_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from channel_memberships cm
    join organisation_members om
      on om.organisation_id = cm.organisation_id
     and om.user_id = cm.user_id
     and om.status = 'active'
    where cm.channel_id = target_channel
      and cm.user_id = auth.uid()
  );
$$;

create or replace function public.can_access_channel(target_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from channels c
    where c.id = target_channel
      and public.is_org_member(c.organisation_id)
      and (
        -- DMs, groups, and private channels are strictly member-only (never exposed to admins by role alone)
        (c.kind in ('dm', 'group', 'private') and public.is_channel_member(c.id))
        or (c.kind in ('public', 'announcement'))
        or (c.kind = 'project' and (
          public.is_channel_member(c.id)
          or exists (
            select 1 from projects p
            where p.id = c.project_id
              and (
                p.visibility = 'organisation'
                or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = auth.uid())
              )
          )
        ))
        or (c.kind = 'department' and exists (
          select 1 from department_memberships dm
          where dm.department_id = c.department_id and dm.user_id = auth.uid()
        ))
      )
  );
$$;

-- ── Circular Dependency Guard Trigger ────────────────────────────────────────
create or replace function public.prevent_task_dependency_cycle()
returns trigger
language plpgsql
as $$
declare
  found_cycle boolean;
begin
  if new.predecessor_task_id = new.successor_task_id then
    raise exception 'A task cannot depend on itself';
  end if;

  with recursive graph(node_id) as (
    select new.successor_task_id
    union
    select td.successor_task_id
    from task_dependencies td
    join graph g on td.predecessor_task_id = g.node_id
    where td.project_id = new.project_id
  )
  select exists (select 1 from graph where node_id = new.predecessor_task_id)
    into found_cycle;

  if found_cycle then
    raise exception 'Circular task dependency detected';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_task_dependency_cycle on task_dependencies;
create trigger trg_prevent_task_dependency_cycle
  before insert or update on task_dependencies
  for each row execute function public.prevent_task_dependency_cycle();

-- ── Updated-At Trigger ───────────────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'organisations', 'profiles', 'departments', 'teams', 'roles',
    'projects', 'project_templates', 'project_deadlines', 'tasks',
    'milestones', 'project_risks', 'workload_allocations', 'time_entries',
    'calendar_events', 'channels', 'folders', 'files', 'documents',
    'approval_workflows', 'approval_requests', 'automation_rules',
    'scheduled_operations', 'privacy_requests', 'data_retention_settings',
    'integration_settings'
  ] loop
    execute format('drop trigger if exists trg_touch_%I on %I', t, t);
    execute format('create trigger trg_touch_%I before update on %I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- ── Enable RLS on All Tables ─────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'departments', 'teams', 'department_memberships', 'team_memberships',
    'roles', 'permissions', 'role_permissions', 'user_role_assignments',
    'invitations', 'project_members', 'project_templates', 'project_custom_fields',
    'project_status_history', 'project_deadlines', 'project_deadline_revisions',
    'task_dependencies', 'task_checklists', 'task_comments', 'task_status_history',
    'task_labels', 'milestones', 'timeline_baselines', 'project_risks',
    'workload_allocations', 'time_entries', 'calendar_events', 'channels',
    'channel_memberships', 'messages', 'message_reactions', 'message_revisions',
    'read_receipts', 'folders', 'files', 'file_versions', 'upload_intents',
    'file_permissions', 'file_share_links', 'file_comments', 'task_attachments',
    'documents', 'document_updates', 'document_snapshots', 'document_permissions',
    'notifications', 'notification_preferences', 'approval_workflows',
    'approval_requests', 'approval_decisions', 'automation_rules',
    'automation_execution_logs', 'scheduled_operations', 'analytics_events',
    'policy_versions', 'consent_records', 'privacy_requests',
    'data_retention_settings', 'security_events', 'integration_settings'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ── Core RLS Policies ────────────────────────────────────────────────────────
-- Profiles
drop policy if exists profiles_self_select on profiles;
create policy profiles_self_select on profiles for select
  using (id = auth.uid() or exists (
    select 1 from organisation_members om1
    join organisation_members om2 on om1.organisation_id = om2.organisation_id
    where om1.user_id = auth.uid() and om1.status = 'active' and om2.user_id = profiles.id
  ));
drop policy if exists profiles_self_update on profiles;
create policy profiles_self_update on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Organisations
drop policy if exists orgs_member_select on organisations;
create policy orgs_member_select on organisations for select
  using (public.is_org_member(id));
drop policy if exists orgs_admin_update on organisations;
create policy orgs_admin_update on organisations for update
  using (public.has_org_role(id, array['owner', 'super_admin']))
  with check (public.has_org_role(id, array['owner', 'super_admin']));

-- Organisation members
drop policy if exists org_members_select on organisation_members;
create policy org_members_select on organisation_members for select
  using (public.is_org_member(organisation_id));
drop policy if exists org_members_admin_write on organisation_members;
create policy org_members_admin_write on organisation_members for all
  using (public.has_org_role(organisation_id, array['owner', 'super_admin']))
  with check (public.has_org_role(organisation_id, array['owner', 'super_admin']));

-- Projects
drop policy if exists projects_select on projects;
create policy projects_select on projects for select
  using (
    public.is_org_member(organization_id)
    and (
      visibility = 'organisation'
      or owner_id = auth.uid()
      or manager_id = auth.uid()
      or exists (select 1 from project_members pm where pm.project_id = projects.id and pm.user_id = auth.uid())
      or public.has_org_role(organization_id, array['owner', 'super_admin'])
    )
  );
drop policy if exists projects_insert on projects;
create policy projects_insert on projects for insert
  with check (public.has_org_role(organization_id, array['owner', 'super_admin', 'executive', 'department_manager', 'project_manager']));
drop policy if exists projects_update on projects;
create policy projects_update on projects for update
  using (
    public.is_org_member(organization_id)
    and (
      manager_id = auth.uid()
      or owner_id = auth.uid()
      or public.has_org_role(organization_id, array['owner', 'super_admin', 'department_manager', 'project_manager'])
    )
  );

-- Tasks
drop policy if exists tasks_select on tasks;
create policy tasks_select on tasks for select
  using (
    exists (
      select 1 from projects p
      where p.id = tasks.project_id
        and public.is_org_member(p.organization_id)
    )
  );
drop policy if exists tasks_write on tasks;
create policy tasks_write on tasks for all
  using (
    exists (
      select 1 from projects p
      where p.id = tasks.project_id
        and p.archived_at is null
        and public.is_org_member(p.organization_id)
    )
  );

-- Channels & Messages (Strict DM privacy — admins CANNOT read private DMs by role)
drop policy if exists channels_select on channels;
create policy channels_select on channels for select
  using (public.can_access_channel(id));
drop policy if exists messages_select on messages;
create policy messages_select on messages for select
  using (public.can_access_channel(channel_id));
drop policy if exists messages_insert on messages;
create policy messages_insert on messages for insert
  with check (sender_id = auth.uid() and public.can_access_channel(channel_id));
drop policy if exists messages_update_own on messages;
create policy messages_update_own on messages for update
  using (sender_id = auth.uid()) with check (sender_id = auth.uid());

-- Files
drop policy if exists files_select on files;
create policy files_select on files for select
  using (
    public.is_org_member(organisation_id)
    and (
      visibility = 'organisation'
      or uploaded_by = auth.uid()
      or exists (select 1 from file_permissions fp where fp.file_id = files.id and fp.user_id = auth.uid() and fp.can_view)
      or (project_id is not null and exists (select 1 from project_members pm where pm.project_id = files.project_id and pm.user_id = auth.uid()))
    )
  );

-- Notifications (recipient only)
drop policy if exists notifications_self on notifications;
create policy notifications_self on notifications for all
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- Audit logs (read by security/admins only, immutable — no update/delete policy)
drop policy if exists audit_events_read on audit_events;
create policy audit_events_read on audit_events for select
  using (public.has_org_role(organisation_id, array['owner', 'super_admin']));
drop policy if exists audit_events_insert on audit_events;
create policy audit_events_insert on audit_events for insert
  with check (public.is_org_member(organisation_id));

-- Policy versions are publicly readable
drop policy if exists policy_versions_public_read on policy_versions;
create policy policy_versions_public_read on policy_versions for select using (true);

-- Permissions catalogue is readable by authenticated users
drop policy if exists permissions_read on permissions;
create policy permissions_read on permissions for select using (auth.uid() is not null);
