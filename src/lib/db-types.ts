export interface OrganisationRecord {
  id: string;
  name: string;
  slug: string;
  brand_primary_color: string;
  default_timezone: string;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  member_quota: number;
  external_sharing_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectRecord {
  id: string;
  organization_id: string | null;
  project_code: string | null;
  name: string;
  description: string | null;
  client_name: string | null;
  status: "planned" | "active" | "on_hold" | "completed" | "cancelled";
  priority: "low" | "medium" | "high" | "urgent";
  start_date: string | null;
  due_date: string | null;
  original_due_date: string | null;
  progress_method: "task_based" | "weighted" | "milestone_based";
  progress_percent: number;
  visibility: "private" | "team" | "department" | "organisation";
  requires_closure_approval: boolean;
  closure_approved_at: string | null;
  tags: string[];
  archived_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeamRecord {
  id: string;
  organisation_id: string;
  department_id: string | null;
  name: string;
  description: string | null;
  lead_user_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskRecord {
  id: string;
  organisation_id: string | null;
  project_id: string | null;
  team_id: string | null;
  is_daily: boolean;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "in_review" | "done" | "cancelled";
  stage_key: string;
  priority: "low" | "medium" | "high" | "urgent";
  position: number;
  start_date: string | null;
  due_date: string | null;
  estimated_hours: number;
  actual_hours: number;
  weight: number;
  labels: string[];
  requires_approval: boolean;
  approved_at: string | null;
  completed_at: string | null;
  blocked_reason: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ChannelRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  kind: "public" | "private" | "project" | "department" | "announcement" | "dm" | "group";
  name: string | null;
  description: string | null;
  is_archived: boolean;
  created_at: string;
}

export interface MessageRecord {
  id: string;
  channel_id: string;
  sender_id: string;
  parent_message_id: string | null;
  body: string;
  is_pinned: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface FileRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  folder_id: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  current_version: number;
  scan_status: "unscanned" | "pending" | "clean" | "quarantined" | "blocked";
  locked_by: string | null;
  visibility: "private" | "team" | "department" | "organisation";
  created_at: string;
  updated_at: string;
}

export interface DocumentRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  title: string;
  category: "note" | "meeting_minutes" | "knowledge_base" | "project_doc" | "template";
  content_html: string;
  content_text: string;
  version: number;
  updated_at: string;
  created_at: string;
}
