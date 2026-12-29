export type IssueCategory =
  | 'general_ui'
  | 'additions'
  | 'teacher_portal'
  | 'admin_portal'
  | 'uni_portal'
  | 'others';

export type IssueStatus = 'not_started' | 'in_progress' | 'done';

export type IssuePriority = 'critical' | 'high' | 'medium' | 'low';

export type UserRole = 'owner' | 'developer' | 'collaborator';

export type ActivityActionType =
  | 'issue_created'
  | 'issue_updated'
  | 'status_changed'
  | 'priority_changed'
  | 'category_changed'
  | 'assignment_changed'
  | 'comment_added'
  | 'attachment_uploaded'
  | 'attachment_removed'
  | 'issue_deleted'
  | 'issue_restored';

export interface Profile {
  id: string;
  username: string;
  email: string | null;
  avatar_url?: string | null;
  role: UserRole;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ProjectVisibility = 'team' | 'private';

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  visibility: ProjectVisibility;
  member_ids: string[];
  owner_id: string;
  created_at: string;
  updated_at: string;
  total_issues: number;
  open_issues: number;
  critical_issues: number;
  is_default: boolean;
}

export interface Issue {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  status: IssueStatus;
  priority: IssuePriority;
  position: number;
  created_by: string;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  comment_count?: number;
  attachment_count?: number;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  issue_id: string | null;
  project_id?: string | null;
  project_name?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface IssueComment {
  id: string;
  issue_id: string;
  user_id: string;
  parent_id?: string | null;
  comment: string;
  created_at: string;
}

export interface IssueAttachment {
  id: string;
  issue_id: string;
  uploaded_by: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  url?: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  issue_id: string | null;
  user_id: string | null;
  username_snapshot: string;
  issue_title_snapshot: string | null;
  action_type: ActivityActionType;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export interface TeamInvitation {
  id: string;
  email: string;
  role: UserRole;
  invited_by: string;
  accepted_at: string | null;
  created_at: string;
}

export type SortOption =
  | 'priority_desc'
  | 'priority_asc'
  | 'created_desc'
  | 'created_asc'
  | 'updated_desc';

export interface IssueFilters {
  search: string;
  categories: IssueCategory[];
  statuses: IssueStatus[];
  priorities: IssuePriority[];
  assignedTo: string | null; // 'unassigned' or profile id or null
  createdBy: string | null;
  sortBy: SortOption;
  includeDeleted?: boolean;
}
