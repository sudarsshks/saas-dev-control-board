-- ============================================================================
-- 002_rls_and_triggers.sql
-- Helper Functions, Triggers for Permanent Activity Logging & RLS Policies
-- ============================================================================

-- Helper: Get current user's role
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true;
$$;

-- Helper: Check if current user is active
create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and is_active = true
  );
$$;

-- Helper: Resolve username snapshot safely
create or replace function public.resolve_username(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select username from public.profiles where id = p_user_id),
    'Unknown User'
  );
$$;

-- Trigger: Auto-update updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_issues_updated_at on public.issues;
create trigger trg_issues_updated_at
  before update on public.issues
  for each row execute function public.set_updated_at();

-- Trigger: First profile becomes owner; prevent non-owners from elevating privileges
create or replace function public.guard_profile_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_count integer;
  v_invite_role text;
begin
  select count(*) into v_owner_count from public.profiles where role = 'owner';

  if v_owner_count = 0 then
    new.role = 'owner';
  elsif new.email is not null then
    select role into v_invite_role
    from public.team_invitations
    where lower(email) = lower(new.email) and accepted_at is null
    limit 1;

    if v_invite_role is not null then
      new.role = v_invite_role;
      update public.team_invitations
      set accepted_at = now()
      where lower(email) = lower(new.email) and accepted_at is null;
    else
      new.role = 'collaborator';
    end if;
  else
    new.role = 'collaborator';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_insert on public.profiles;
create trigger trg_guard_profile_insert
  before insert on public.profiles
  for each row execute function public.guard_profile_insert();

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_role text;
begin
  v_caller_role = public.get_my_role();

  -- Non-owners cannot alter role, is_active, or is_verified arbitrarily
  if v_caller_role is distinct from 'owner' then
    new.role = old.role;
    new.is_active = old.is_active;
    -- Allow setting is_verified = true only if auth.users now has an email
    if new.is_verified = true and old.is_verified = false then
      if not exists (select 1 from auth.users where id = new.id and email is not null) then
        new.is_verified = old.is_verified;
      end if;
    else
      new.is_verified = old.is_verified;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_update on public.profiles;
create trigger trg_guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Trigger: Automatic permanent activity logging for ISSUES
create or replace function public.log_issue_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_old_assignee text;
  v_new_assignee text;
begin
  v_actor_id = coalesce(auth.uid(), new.created_by);
  v_actor_name = public.resolve_username(v_actor_id);

  if tg_op = 'INSERT' then
    insert into public.activity_logs (
      issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, new_value
    ) values (
      new.id, v_actor_id, v_actor_name, new.title, 'issue_created', new.status
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Soft delete
    if old.deleted_at is null and new.deleted_at is not null then
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'issue_deleted', 'active', 'deleted'
      );
    end if;

    -- Restore
    if old.deleted_at is not null and new.deleted_at is null then
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'issue_restored', 'deleted', 'active'
      );
    end if;

    -- Status change
    if old.status is distinct from new.status then
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'status_changed', old.status, new.status
      );
    end if;

    -- Priority change
    if old.priority is distinct from new.priority then
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'priority_changed', old.priority, new.priority
      );
    end if;

    -- Category change
    if old.category is distinct from new.category then
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'category_changed', old.category, new.category
      );
    end if;

    -- Assignment change
    if old.assigned_to is distinct from new.assigned_to then
      v_old_assignee = case when old.assigned_to is null then 'Unassigned' else public.resolve_username(old.assigned_to) end;
      v_new_assignee = case when new.assigned_to is null then 'Unassigned' else public.resolve_username(new.assigned_to) end;
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'assignment_changed', v_old_assignee, v_new_assignee
      );
    end if;

    -- Title or description edit
    if (old.title is distinct from new.title) or (old.description is distinct from new.description) then
      insert into public.activity_logs (
        issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value, new_value
      ) values (
        new.id, v_actor_id, v_actor_name, new.title, 'issue_updated', old.title, new.title
      );
    end if;

    return new;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_log_issue_activity on public.issues;
create trigger trg_log_issue_activity
  after insert or update on public.issues
  for each row execute function public.log_issue_activity();

-- Trigger: Automatic activity logging for COMMENTS
create or replace function public.log_comment_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_issue_title text;
begin
  v_actor_id = coalesce(auth.uid(), new.user_id);
  v_actor_name = public.resolve_username(v_actor_id);
  select title into v_issue_title from public.issues where id = new.issue_id;

  insert into public.activity_logs (
    issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, new_value
  ) values (
    new.issue_id, v_actor_id, v_actor_name, v_issue_title, 'comment_added', left(new.comment, 120)
  );
  return new;
end;
$$;

drop trigger if exists trg_log_comment_activity on public.comments;
create trigger trg_log_comment_activity
  after insert on public.comments
  for each row execute function public.log_comment_activity();

-- Trigger: Automatic activity logging for ATTACHMENTS
create or replace function public.log_attachment_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_issue_title text;
begin
  if tg_op = 'INSERT' then
    v_actor_id = coalesce(auth.uid(), new.uploaded_by);
    v_actor_name = public.resolve_username(v_actor_id);
    select title into v_issue_title from public.issues where id = new.issue_id;

    insert into public.activity_logs (
      issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, new_value
    ) values (
      new.issue_id, v_actor_id, v_actor_name, v_issue_title, 'attachment_uploaded', new.file_name
    );
    return new;
  elsif tg_op = 'DELETE' then
    v_actor_id = coalesce(auth.uid(), old.uploaded_by);
    v_actor_name = public.resolve_username(v_actor_id);
    select title into v_issue_title from public.issues where id = old.issue_id;

    insert into public.activity_logs (
      issue_id, user_id, username_snapshot, issue_title_snapshot, action_type, old_value
    ) values (
      old.issue_id, v_actor_id, v_actor_name, v_issue_title, 'attachment_removed', old.file_name
    );
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_log_attachment_activity on public.attachments;
create trigger trg_log_attachment_activity
  after insert or delete on public.attachments
  for each row execute function public.log_attachment_activity();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.issues enable row level security;
alter table public.comments enable row level security;
alter table public.attachments enable row level security;
alter table public.activity_logs enable row level security;
alter table public.team_invitations enable row level security;

-- PROFILES RLS
create policy "Active users can view profiles"
  on public.profiles for select
  to authenticated
  using (true);

create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "Users can update own profile or owner can update any"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.get_my_role() = 'owner')
  with check (id = auth.uid() or public.get_my_role() = 'owner');

-- ISSUES RLS
create policy "Active users can view non-deleted issues (owners see all)"
  on public.issues for select
  to authenticated
  using (
    public.is_active_member()
    and (deleted_at is null or public.get_my_role() = 'owner')
  );

create policy "Active members can create issues as themselves"
  on public.issues for insert
  to authenticated
  with check (
    public.is_active_member()
    and created_by = auth.uid()
  );

create policy "Developers and owners can update issues (or creator if collaborator)"
  on public.issues for update
  to authenticated
  using (
    public.is_active_member()
    and (
      public.get_my_role() in ('owner', 'developer')
      or created_by = auth.uid()
    )
  )
  with check (
    public.is_active_member()
    and (
      public.get_my_role() in ('owner', 'developer')
      or (created_by = auth.uid() and deleted_at is null)
    )
  );

-- Soft-delete/restore only by owner (hard delete disabled via RLS)
create policy "Only owners can hard-delete issues"
  on public.issues for delete
  to authenticated
  using (public.get_my_role() = 'owner');

-- COMMENTS RLS
create policy "Active members can read comments"
  on public.comments for select
  to authenticated
  using (public.is_active_member());

create policy "Active members can add comments as themselves"
  on public.comments for insert
  to authenticated
  with check (
    public.is_active_member()
    and user_id = auth.uid()
  );

-- ATTACHMENTS RLS
create policy "Active members can view attachments"
  on public.attachments for select
  to authenticated
  using (public.is_active_member());

create policy "Active members can upload attachments as themselves"
  on public.attachments for insert
  to authenticated
  with check (
    public.is_active_member()
    and uploaded_by = auth.uid()
  );

create policy "Owners, developers, or uploader can remove attachments"
  on public.attachments for delete
  to authenticated
  using (
    public.is_active_member()
    and (
      public.get_my_role() in ('owner', 'developer')
      or uploaded_by = auth.uid()
    )
  );

-- ACTIVITY LOGS RLS (Read-only for authenticated members; inserts only via triggers)
create policy "Active members can view activity logs"
  on public.activity_logs for select
  to authenticated
  using (public.is_active_member());

-- TEAM INVITATIONS RLS
create policy "Owners can manage team invitations"
  on public.team_invitations for all
  to authenticated
  using (public.get_my_role() = 'owner')
  with check (public.get_my_role() = 'owner');
