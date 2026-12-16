-- Add optional story attribution and cover image fields used by the admin.
alter table public.blog_posts
  add column if not exists image_url text,
  add column if not exists author_name text;

-- Allow story cover uploads to use the Stories folder.
drop policy if exists "editors upload Moyenda gallery files" on storage.objects;
create policy "editors upload Moyenda gallery files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'moyenda-gallery'
    and public.can_manage_homepage_content()
    and (
      array_length(storage.foldername(name), 1) is null
      or (storage.foldername(name))[1] in
         ('destinations','packages','guides','gallery','backgrounds','site','activities','accommodation','blog','stories')
    )
  );
