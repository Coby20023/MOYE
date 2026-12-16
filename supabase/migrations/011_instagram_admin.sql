-- Instagram admin connection and management RPCs.
-- Run after 002_instagram.sql. Credentials are only accessible through guarded RPCs.

alter table public.instagram_sync_status
  add column if not exists ig_username text,
  add column if not exists ig_user_id text,
  add column if not exists page_id text,
  add column if not exists token_expires_at timestamptz;

create table if not exists public.instagram_credentials (
  id           smallint primary key default 1 check (id = 1),
  app_id       text not null,
  app_secret   text not null,
  access_token text not null,
  ig_user_id   text not null,
  ig_username  text,
  page_id      text not null,
  updated_at   timestamptz not null default now()
);

alter table public.instagram_credentials enable row level security;
revoke all on public.instagram_credentials from public, anon, authenticated;

create or replace function public.instagram_save_connection(
  p_app_id text,
  p_app_secret text,
  p_access_token text,
  p_expires_at timestamptz,
  p_ig_user_id text,
  p_ig_username text,
  p_page_id text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  account_changed boolean;
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if nullif(btrim(p_app_id), '') is null
    or nullif(btrim(p_app_secret), '') is null
    or nullif(btrim(p_access_token), '') is null
    or nullif(btrim(p_ig_user_id), '') is null
    or nullif(btrim(p_page_id), '') is null then
    raise exception 'Instagram connection fields are required' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.instagram_credentials
    where id = 1 and ig_user_id is distinct from p_ig_user_id
  ) into account_changed;

  if account_changed then
    delete from public.instagram_media;
    update public.instagram_sync_status
    set last_attempt_at = null,
        last_success_at = null,
        last_error = null,
        last_error_code = null,
        posts_stored = 0
    where id = 1;
  end if;

  insert into public.instagram_credentials (
    id, app_id, app_secret, access_token, ig_user_id, ig_username, page_id, updated_at
  ) values (
    1, btrim(p_app_id), p_app_secret, p_access_token, btrim(p_ig_user_id),
    nullif(btrim(p_ig_username), ''), btrim(p_page_id), now()
  )
  on conflict (id) do update set
    app_id = excluded.app_id,
    app_secret = excluded.app_secret,
    access_token = excluded.access_token,
    ig_user_id = excluded.ig_user_id,
    ig_username = excluded.ig_username,
    page_id = excluded.page_id,
    updated_at = now();

  insert into public.instagram_sync_status (
    id, ig_username, ig_user_id, page_id, token_expires_at, token_status,
    last_error, last_error_code
  ) values (
    1, nullif(btrim(p_ig_username), ''), btrim(p_ig_user_id), btrim(p_page_id),
    p_expires_at, 'ok', null, null
  )
  on conflict (id) do update set
    ig_username = excluded.ig_username,
    ig_user_id = excluded.ig_user_id,
    page_id = excluded.page_id,
    token_expires_at = excluded.token_expires_at,
    token_status = 'ok',
    last_error = null,
    last_error_code = null;
end;
$$;

create or replace function public.instagram_get_credentials()
returns table (
  app_id text,
  app_secret text,
  access_token text,
  ig_user_id text,
  ig_username text,
  page_id text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  return query
  select c.app_id, c.app_secret, c.access_token, c.ig_user_id, c.ig_username, c.page_id
  from public.instagram_credentials c
  where c.id = 1;
end;
$$;

create or replace function public.instagram_save_media(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_count integer;
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Instagram media must be a JSON array' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as item(value)
    where nullif(btrim(item.value ->> 'id'), '') is null
      or upper(coalesce(item.value ->> 'media_type', '')) not in ('IMAGE', 'VIDEO', 'CAROUSEL_ALBUM')
      or nullif(btrim(item.value ->> 'permalink'), '') is null
      or nullif(btrim(item.value ->> 'timestamp'), '') is null
  ) then
    raise exception 'Instagram media is missing a required field' using errcode = '22023';
  end if;

  insert into public.instagram_media (
    id, media_type, caption, media_url, thumbnail_url, permalink, posted_at, synced_at
  )
  select
    btrim(item.value ->> 'id'),
    upper(item.value ->> 'media_type'),
    item.value ->> 'caption',
    nullif(item.value ->> 'media_url', ''),
    nullif(item.value ->> 'thumbnail_url', ''),
    btrim(item.value ->> 'permalink'),
    (item.value ->> 'timestamp')::timestamptz,
    now()
  from jsonb_array_elements(p_items) as item(value)
  on conflict (id) do update set
    media_type = excluded.media_type,
    caption = excluded.caption,
    media_url = excluded.media_url,
    thumbnail_url = excluded.thumbnail_url,
    permalink = excluded.permalink,
    posted_at = excluded.posted_at,
    synced_at = now();

  get diagnostics saved_count = row_count;
  return saved_count;
end;
$$;

create or replace function public.instagram_record_sync(
  p_ok boolean,
  p_error text,
  p_error_code integer,
  p_count integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_ok is null then
    raise exception 'Sync result is required' using errcode = '22023';
  end if;

  insert into public.instagram_sync_status as current_status (
    id, last_attempt_at, last_success_at, last_error, last_error_code, posts_stored, token_status
  ) values (
    1, now(), case when p_ok then now() else null end,
    case when p_ok then null else left(p_error, 500) end,
    case when p_ok then null else p_error_code end,
    case when p_ok then greatest(coalesce(p_count, 0), 0) else 0 end,
    case when p_ok then 'ok' when p_error_code = 190 then 'expired' else 'error' end
  )
  on conflict (id) do update set
    last_attempt_at = now(),
    last_success_at = case when p_ok then now() else current_status.last_success_at end,
    last_error = case when p_ok then null else left(p_error, 500) end,
    last_error_code = case when p_ok then null else p_error_code end,
    posts_stored = case when p_ok then greatest(coalesce(p_count, 0), 0) else current_status.posts_stored end,
    token_status = case when p_ok then 'ok' when p_error_code = 190 then 'expired' else 'error' end;
end;
$$;

create or replace function public.instagram_disconnect()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  delete from public.instagram_credentials where id = 1;
  delete from public.instagram_media;

  insert into public.instagram_sync_status (
    id, last_attempt_at, last_success_at, last_error, last_error_code, posts_stored,
    token_status, ig_username, ig_user_id, page_id, token_expires_at
  ) values (1, null, null, null, null, 0, 'unknown', null, null, null, null)
  on conflict (id) do update set
    last_attempt_at = null,
    last_success_at = null,
    last_error = null,
    last_error_code = null,
    posts_stored = 0,
    token_status = 'unknown',
    ig_username = null,
    ig_user_id = null,
    page_id = null,
    token_expires_at = null;
end;
$$;

revoke all on function public.instagram_save_connection(text, text, text, timestamptz, text, text, text)
  from public, anon, authenticated;
revoke all on function public.instagram_get_credentials()
  from public, anon, authenticated;
revoke all on function public.instagram_save_media(jsonb)
  from public, anon, authenticated;
revoke all on function public.instagram_record_sync(boolean, text, integer, integer)
  from public, anon, authenticated;
revoke all on function public.instagram_disconnect()
  from public, anon, authenticated;

grant execute on function public.instagram_save_connection(text, text, text, timestamptz, text, text, text)
  to authenticated;
grant execute on function public.instagram_get_credentials() to authenticated;
grant execute on function public.instagram_save_media(jsonb) to authenticated;
grant execute on function public.instagram_record_sync(boolean, text, integer, integer)
  to authenticated;
grant execute on function public.instagram_disconnect() to authenticated;
