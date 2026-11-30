-- Elara Spa: the owner can upload a service photo from their phone.
-- Run in the Supabase SQL editor after 0015_service_photos.sql. Safe to re-run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'service-photos',
  'service-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Anyone can view a service photo; uploads go through the owner's server action
-- with the service-role key, so no anon/authenticated write policy is created.
drop policy if exists "service photos are public" on storage.objects;
create policy "service photos are public"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'service-photos');
