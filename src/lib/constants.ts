import type {
  ActivityActionType,
  IssueCategory,
  IssuePriority,
  IssueStatus,
  SortOption,
  UserRole,
} from '@/types/database';

export const CATEGORY_META: Record<
  IssueCategory,
  { label: string; description: string; badgeClass: string }
> = {
  general_ui: {
    label: 'General / UI',
    description: 'Overall application design, navigation, UI bugs, responsiveness, layout improvements',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  additions: {
    label: 'Additions',
    description: 'New features, new functionality, feature suggestions, product enhancements',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  teacher_portal: {
    label: 'Teacher Portal',
    description: 'Teacher dashboard, attendance, assignments, class management, student performance',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  admin_portal: {
    label: 'Admin Portal',
    description: 'Institute, student, fee, staff management, permissions, administrative reporting',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  uni_portal: {
    label: 'Uni Portal',
    description: 'University-related functionality, academic integrations, university workflows',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  others: {
    label: 'Others',
    description: 'Infrastructure, API integrations, security, database, deployment, miscellaneous',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export const ALL_CATEGORIES: IssueCategory[] = [
  'general_ui',
  'additions',
  'teacher_portal',
  'admin_portal',
  'uni_portal',
  'others',
];

export const STATUS_META: Record<
  IssueStatus,
  {
    label: string;
    description: string;
    dotClass: string;
    columnBg: string;
    cardBorderAccent: string;
  }
> = {
  not_started: {
    label: 'Not Started',
    description: 'Reported issues waiting to be picked up',
    dotClass: 'bg-slate-400',
    columnBg: 'bg-slate-100/70',
    cardBorderAccent: 'border-l-4 border-l-red-500',
  },
  in_progress: {
    label: 'In Progress',
    description: 'Currently being developed, investigated, or fixed',
    dotClass: 'bg-blue-500',
    columnBg: 'bg-blue-50/50',
    cardBorderAccent: 'border-l-4 border-l-yellow-400',
  },
  done: {
    label: 'Done',
    description: 'Completed and verified issues',
    dotClass: 'bg-emerald-500',
    columnBg: 'bg-emerald-50/40',
    cardBorderAccent: 'border-l-4 border-l-emerald-500',
  },
};

export const ALL_STATUSES: IssueStatus[] = ['not_started', 'in_progress', 'done'];

export const PRIORITY_META: Record<
  IssuePriority,
  {
    label: string;
    weight: number;
    description: string;
    badgeClass: string;
    borderAccent: string;
    dotClass: string;
  }
> = {
  critical: {
    label: 'Critical',
    weight: 4,
    description: 'System-breaking bugs, security vulnerabilities, major failures',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    borderAccent: 'border-l-4 border-l-red-500',
    dotClass: 'bg-red-500',
  },
  high: {
    label: 'High',
    weight: 3,
    description: 'Important bugs, major missing features, workflow blockers',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    borderAccent: 'border-l-4 border-l-orange-500',
    dotClass: 'bg-orange-500',
  },
  medium: {
    label: 'Medium',
    weight: 2,
    description: 'Standard improvements, normal bugs, regular feature requests',
    badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    borderAccent: '',
    dotClass: 'bg-yellow-500',
  },
  low: {
    label: 'Low',
    weight: 1,
    description: 'Minor UI improvements, cosmetic changes, future enhancements',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    borderAccent: '',
    dotClass: 'bg-slate-400',
  },
};

export const ALL_PRIORITIES: IssuePriority[] = ['critical', 'high', 'medium', 'low'];

export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'priority_desc', label: 'Highest Priority First' },
  { value: 'priority_asc', label: 'Lowest Priority First' },
  { value: 'created_desc', label: 'Recently Created' },
  { value: 'created_asc', label: 'Oldest First' },
  { value: 'updated_desc', label: 'Recently Updated' },
];

export const ROLE_META: Record<
  UserRole,
  { label: string; description: string; badgeClass: string }
> = {
  owner: {
    label: 'Owner / Admin',
    description: 'Full access, manage members, delete & restore issues, manage settings',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  developer: {
    label: 'Developer',
    description: 'Create & edit issues, update status/priority, assign tasks, upload files',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  collaborator: {
    label: 'Collaborator',
    description: 'Report issues, add comments, upload supporting files, view board',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export const ACTION_LABELS: Record<ActivityActionType, string> = {
  issue_created: 'created',
  issue_updated: 'updated details of',
  status_changed: 'changed status of',
  priority_changed: 'changed priority of',
  category_changed: 'changed category of',
  assignment_changed: 'updated assignee for',
  comment_added: 'commented on',
  attachment_uploaded: 'uploaded attachment to',
  attachment_removed: 'removed attachment from',
  issue_deleted: 'deleted',
  issue_restored: 'restored',
};

export const ALLOWED_FILE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'pdf',
  'docx',
  'xlsx',
  'txt',
];

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
