-- ============================================================================
-- 001_initial_schema.sql
-- SaaS Development Control Board: Core Tables, Constraints & Indexes
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(trim(username)) >= 2 and char_length(trim(username)) <= 60),
  email text,
  role text not null default 'collaborator' check (role in ('owner', 'developer', 'collaborator')),
  is_verified boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_active on public.profiles(is_active);

-- 2. ISSUES
create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 2 and char_length(trim(title)) <= 200),
  description text not null default '',
  category text not null check (
    category in ('general_ui', 'additions', 'teacher_portal', 'admin_portal', 'uni_portal', 'others')
  ),
  status text not null default 'not_started' check (
    status in ('not_started', 'in_progress', 'done')
  ),
  priority text not null default 'medium' check (
    priority in ('critical', 'high', 'medium', 'low')
  ),
  position integer not null default 0,
  created_by uuid not null references public.profiles(id),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_issues_status on public.issues(status) where deleted_at is null;
create index if not exists idx_issues_category on public.issues(category) where deleted_at is null;
create index if not exists idx_issues_priority on public.issues(priority) where deleted_at is null;
create index if not exists idx_issues_assigned_to on public.issues(assigned_to) where deleted_at is null;
create index if not exists idx_issues_created_by on public.issues(created_by);
create index if not exists idx_issues_updated_at on public.issues(updated_at desc);

-- 3. COMMENTS
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  comment text not null check (char_length(trim(comment)) >= 1 and char_length(comment) <= 5000),
  created_at timestamptz not null default now()
);

create index if not exists idx_comments_issue_id on public.comments(issue_id, created_at asc);

-- 4. ATTACHMENTS
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  file_name text not null,
  file_path text not null unique,
  file_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  created_at timestamptz not null default now()
);

create index if not exists idx_attachments_issue_id on public.attachments(issue_id, created_at desc);

-- 5. ACTIVITY LOGS (Permanent, append-only)
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid references public.issues(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  username_snapshot text not null,
  issue_title_snapshot text,
  action_type text not null check (
    action_type in (
      'issue_created',
      'issue_updated',
      'status_changed',
      'priority_changed',
      'category_changed',
      'assignment_changed',
      'comment_added',
      'attachment_uploaded',
      'attachment_removed',
      'issue_deleted',
      'issue_restored'
    )
  ),
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_issue_id on public.activity_logs(issue_id, created_at desc);
create index if not exists idx_activity_logs_created_at on public.activity_logs(created_at desc);
create index if not exists idx_activity_logs_action_type on public.activity_logs(action_type);

-- 6. TEAM INVITATIONS
create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role text not null default 'developer' check (role in ('owner', 'developer', 'collaborator')),
  invited_by uuid not null references public.profiles(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_team_invitations_email_pending
  on public.team_invitations(lower(email))
  where accepted_at is null;
