-- ============================================================================
-- 003_storage_and_realtime.sql
-- Supabase Storage Bucket, Storage Policies, and Realtime Publication
-- ============================================================================

-- Create storage bucket for issue attachments
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'issue-attachments',
  'issue-attachments',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain'
  ]
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies
create policy "Active members can read issue attachments"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'issue-attachments'
    and public.is_active_member()
  );

create policy "Active members can upload issue attachments"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'issue-attachments'
    and public.is_active_member()
  );

create policy "Authorized members can delete issue attachments"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'issue-attachments'
    and public.is_active_member()
    and (
      public.get_my_role() in ('owner', 'developer')
      or owner = auth.uid()
    )
  );

-- Enable Realtime for collaborative tables
alter publication supabase_realtime add table public.issues;
alter publication supabase_realtime add table public.comments;
alter publication supabase_realtime add table public.attachments;
alter publication supabase_realtime add table public.activity_logs;
alter publication supabase_realtime add table public.profiles;
