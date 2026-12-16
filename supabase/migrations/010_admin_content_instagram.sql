-- Admin content validation and server-side Instagram connection.
-- Safe to apply repeatedly after migrations 002-009.

alter table public.blog_posts
  add column if not exists image_url text,
  add column if not exists author_name text;

alter table public.blog_posts
  drop constraint if exists blog_posts_image_url_https;
alter table public.blog_posts
  add constraint blog_posts_image_url_https
  check (image_url is null or (image_url ~ '^https://[^ ]+$' and char_length(image_url) <= 700));
alter table public.blog_posts
  drop constraint if exists blog_posts_author_name_length;
alter table public.blog_posts
  add constraint blog_posts_author_name_length
  check (author_name is null or char_length(author_name) <= 120);

-- Packages intentionally have no slug column: their public detail URLs use the package UUID.
-- Keep all optional fields optional, but validate any value that is supplied.
create or replace function public.package_activities_valid(activities_value text[])
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select coalesce(
    cardinality(activities_value) <= 25
    and not exists (
      select 1
      from unnest(activities_value) as activity(value)
      where activity.value is null
         or char_length(btrim(activity.value)) not between 1 and 100
    ),
    false
  );
$$;
revoke all on function public.package_activities_valid(text[]) from public, anon;
grant execute on function public.package_activities_valid(text[]) to authenticated, service_role;

alter table public.packages
  drop constraint if exists packages_title_nonblank_check;
alter table public.packages
  add constraint packages_title_nonblank_check
  check (char_length(btrim(title)) between 2 and 160);
alter table public.packages
  drop constraint if exists packages_activities_valid_check;
alter table public.packages
  add constraint packages_activities_valid_check
  check (public.package_activities_valid(activities));

-- Content write access is limited to owners and editors; viewers can only read.
drop policy if exists "admins manage packages" on public.packages;
drop policy if exists "editors insert packages" on public.packages;
drop policy if exists "editors update packages" on public.packages;
drop policy if exists "owners delete packages" on public.packages;
drop policy if exists "admins read all packages" on public.packages;
create policy "admins read all packages" on public.packages
  for select to authenticated using (public.is_admin());
create policy "editors insert packages" on public.packages
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update packages" on public.packages
  for update to authenticated using (public.can_manage_homepage_content())
  with check (public.can_manage_homepage_content());
create policy "owners delete packages" on public.packages
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage blog" on public.blog_posts;
drop policy if exists "editors insert blog posts" on public.blog_posts;
drop policy if exists "editors update blog posts" on public.blog_posts;
drop policy if exists "owners delete blog posts" on public.blog_posts;
drop policy if exists "admins read all blog posts" on public.blog_posts;
create policy "admins read all blog posts" on public.blog_posts
  for select to authenticated using (public.is_admin());
create policy "editors insert blog posts" on public.blog_posts
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update blog posts" on public.blog_posts
  for update to authenticated using (public.can_manage_homepage_content())
  with check (public.can_manage_homepage_content());
create policy "owners delete blog posts" on public.blog_posts
  for delete to authenticated using (public.can_delete_homepage_content());

grant select, insert, update, delete on public.packages, public.blog_posts to authenticated;
grant select on public.packages, public.blog_posts to anon;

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

alter table public.instagram_sync_status
  add column if not exists last_synced_at timestamptz,
  add column if not exists token_expires_at timestamptz,
  add column if not exists account_username text,
  add column if not exists ig_account_id text,
  add column if not exists page_id text;

alter table public.instagram_sync_status
  drop constraint if exists instagram_sync_status_account_username_length;
alter table public.instagram_sync_status
  add constraint instagram_sync_status_account_username_length
  check (account_username is null or char_length(account_username) <= 100);
alter table public.instagram_sync_status
  drop constraint if exists instagram_sync_status_instagram_id_length;
alter table public.instagram_sync_status
  add constraint instagram_sync_status_instagram_id_length
  check (ig_account_id is null or char_length(ig_account_id) <= 128);
alter table public.instagram_sync_status
  drop constraint if exists instagram_sync_status_page_id_length;
alter table public.instagram_sync_status
  add constraint instagram_sync_status_page_id_length
  check (page_id is null or char_length(page_id) <= 128);
alter table public.instagram_sync_status
  drop constraint if exists instagram_sync_status_last_error_length;
alter table public.instagram_sync_status
  add constraint instagram_sync_status_last_error_length
  check (last_error is null or char_length(last_error) <= 500);

alter table public.instagram_media
  drop constraint if exists instagram_media_media_url_https;
alter table public.instagram_media
  add constraint instagram_media_media_url_https
  check (media_url is null or (media_url ~ '^https://[^ ]+$' and char_length(media_url) <= 2000));
alter table public.instagram_media
  drop constraint if exists instagram_media_thumbnail_url_https;
alter table public.instagram_media
  add constraint instagram_media_thumbnail_url_https
  check (thumbnail_url is null or (thumbnail_url ~ '^https://[^ ]+$' and char_length(thumbnail_url) <= 2000));
alter table public.instagram_media
  drop constraint if exists instagram_media_permalink_https;
alter table public.instagram_media
  add constraint instagram_media_permalink_https
  check (permalink ~ '^https://(www\.)?instagram\.com/[^ ]+$' and char_length(permalink) <= 2000);

-- These rows contain Meta secrets and tokens. The browser has no table grants or RLS policy.
create table if not exists public.instagram_credentials (
  id                  boolean primary key default true check (id),
  app_id              text not null check (app_id ~ '^[0-9]{5,30}$'),
  app_secret          text not null check (char_length(app_secret) between 16 and 256),
  access_token        text not null check (char_length(access_token) between 20 and 4096),
  token_expires_at    timestamptz not null,
  page_id             text not null check (char_length(page_id) between 1 and 128),
  ig_account_id       text not null check (char_length(ig_account_id) between 1 and 128),
  account_username    text not null check (char_length(account_username) between 1 and 100),
  cron_secret         text not null check (char_length(cron_secret) between 32 and 128),
  sync_function_url   text not null check (sync_function_url ~ '^https://[^ ]+/functions/v1/instagram-sync$')
);
alter table public.instagram_credentials enable row level security;
revoke all on public.instagram_credentials from public, anon, authenticated;
grant all on public.instagram_credentials to service_role;

-- One-time RSA key pairs let the browser encrypt App Secret/token fields before POSTing.
-- Private keys are short-lived and only readable by the service-role Edge Functions.
create table if not exists public.instagram_connect_sessions (
  id          uuid primary key default gen_random_uuid(),
  private_jwk jsonb not null,
  expires_at  timestamptz not null
);
alter table public.instagram_connect_sessions enable row level security;
revoke all on public.instagram_connect_sessions from public, anon, authenticated;
grant all on public.instagram_connect_sessions to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Cron invokes the deployed Edge Function using a random secret kept in the service-only table.
-- It is read at execution time, not embedded in cron.job or this migration.
create or replace function public.invoke_instagram_sync()
returns void
language plpgsql
security definer
set search_path = public, net, pg_temp
as $$
declare
  connection record;
begin
  select sync_function_url, cron_secret into connection
  from public.instagram_credentials where id = true;
  if not found then
    return;
  end if;
  perform net.http_post(
    url := connection.sync_function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || connection.cron_secret
    ),
    body := '{"source":"pg_cron"}'::jsonb
  );
end;
$$;
revoke all on function public.invoke_instagram_sync() from public, anon, authenticated;
grant execute on function public.invoke_instagram_sync() to service_role;

do $$
declare
  existing_job record;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'moyenda-instagram-sync'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;
  perform cron.schedule(
    'moyenda-instagram-sync',
    '*/30 * * * *',
    'select public.invoke_instagram_sync();'
  );
end;
$$;
