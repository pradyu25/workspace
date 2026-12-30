-- Peerup Collective — Project File Explorer OS Enhancements
-- Additive, idempotent migration for Recycle Bin restore, Quick Access favorites, and fast project-scoped indexes

alter table if exists public.folders
  add column if not exists is_starred boolean not null default false,
  add column if not exists original_parent_folder_id uuid;

alter table if exists public.files
  add column if not exists is_starred boolean not null default false,
  add column if not exists original_folder_id uuid;

create index if not exists idx_folders_project_parent_deleted
  on public.folders (organisation_id, project_id, parent_folder_id, deleted_at);

create index if not exists idx_files_project_folder_deleted
  on public.files (organisation_id, project_id, folder_id, deleted_at);

create index if not exists idx_files_starred
  on public.files (organisation_id, is_starred)
  where is_starred = true and deleted_at is null;

create index if not exists idx_folders_starred
  on public.folders (organisation_id, is_starred)
  where is_starred = true and deleted_at is null;

create index if not exists idx_documents_project_archived
  on public.documents (organisation_id, project_id, archived_at);

create index if not exists idx_channels_project_kind
  on public.channels (organisation_id, project_id, kind);
