-- Moyenda direct-client content, admin, booking, inquiry and Storage policies.
-- Run after schema.sql and migrations 002-007. Includes migration 008 (completion) at the end.
-- No demo rows are inserted. This script is additive and does not drop existing tables.

alter table public.packages
  add column if not exists image_path text;

alter table public.accommodation
  add column if not exists image_path text;

alter table public.blog_posts
  add column if not exists image_url text,
  add column if not exists author_name text;

create table if not exists public.destinations (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 2 and 160),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,120}$'),
  summary     text check (char_length(summary) <= 400),
  description text check (char_length(description) <= 5000),
  image_path  text check (image_path is null or image_path ~* '^assets/images/[A-Za-z0-9][A-Za-z0-9._-]{0,180}[.](avif|gif|jpe?g|png|svg|webp)$'),
  status      text not null default 'draft' check (status in ('draft', 'published')),
  sort_order  int not null default 0
);

create table if not exists public.activities (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 2 and 160),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,120}$'),
  category    text check (char_length(category) <= 80),
  summary     text check (char_length(summary) <= 400),
  description text check (char_length(description) <= 5000),
  image_path  text check (image_path is null or image_path ~* '^assets/images/[A-Za-z0-9][A-Za-z0-9._-]{0,180}[.](avif|gif|jpe?g|png|svg|webp)$'),
  status      text not null default 'draft' check (status in ('draft', 'published')),
  sort_order  int not null default 0
);

create table if not exists public.gallery_items (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  title       text not null check (char_length(title) between 2 and 160),
  alt_text    text not null check (char_length(alt_text) between 2 and 300),
  category    text check (char_length(category) <= 80),
  image_path  text check (image_path is null or image_path ~* '^assets/images/[A-Za-z0-9][A-Za-z0-9._-]{0,180}[.](avif|gif|jpe?g|png|svg|webp)$'),
  storage_path text check (storage_path is null or (storage_path ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,299}$' and storage_path !~ '(^|/)\.\.?(/|$)')),
  status      text not null default 'draft' check (status in ('draft', 'published')),
  sort_order  int not null default 0,
  constraint gallery_items_one_image_source check (num_nonnulls(image_path, storage_path) = 1)
);

alter table public.gallery_items add column if not exists storage_path text;
alter table public.gallery_items alter column image_path drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.gallery_items'::regclass
      and conname = 'gallery_items_one_image_source'
  ) then
    alter table public.gallery_items
      add constraint gallery_items_one_image_source
      check (num_nonnulls(image_path, storage_path) = 1);
  end if;
end
$$;

create table if not exists public.website_content (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  content_key text not null unique check (content_key in (
                'intro_title', 'intro_description', 'hero_eyebrow', 'contact_prompt')),
  value       text not null check (char_length(value) between 1 and 5000),
  status      text not null default 'draft' check (status in ('draft', 'published'))
);

create table if not exists public.customer_inquiries (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 2 and 120),
  email       text not null check (char_length(email) between 5 and 200 and email like '%_@_%._%'),
  phone       text check (phone is null or char_length(phone) <= 40),
  subject     text not null check (char_length(subject) between 2 and 160),
  message     text not null check (char_length(message) between 2 and 3000),
  status      text not null default 'new' check (status in ('new', 'replied', 'closed')),
  internal_note text check (internal_note is null or char_length(internal_note) <= 2000)
);
create index if not exists customer_inquiries_created_idx
  on public.customer_inquiries (created_at desc);

create or replace function public.can_manage_homepage_content()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role in ('owner', 'editor')
  );
$$;

create or replace function public.can_delete_homepage_content()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.can_manage_homepage_content() from public, anon, authenticated;
revoke all on function public.can_delete_homepage_content() from public, anon, authenticated;
grant execute on function public.can_manage_homepage_content() to authenticated;
grant execute on function public.can_delete_homepage_content() to authenticated;

create index if not exists destinations_published_order_idx
  on public.destinations (status, sort_order, created_at desc);
create index if not exists activities_published_order_idx
  on public.activities (status, sort_order, created_at desc);
create index if not exists gallery_items_published_order_idx
  on public.gallery_items (status, sort_order, created_at desc);

alter table public.destinations enable row level security;
alter table public.activities enable row level security;
alter table public.gallery_items enable row level security;
alter table public.website_content enable row level security;
alter table public.customer_inquiries enable row level security;

grant select on public.destinations, public.activities, public.gallery_items, public.website_content
  to anon, authenticated;
grant insert, update, delete on public.destinations, public.activities, public.gallery_items, public.website_content
  to authenticated;
grant select, insert, update, delete on public.packages, public.accommodation, public.blog_posts,
  public.site_settings, public.destinations, public.activities, public.gallery_items,
  public.website_content, public.customer_inquiries to authenticated;
grant select on public.packages, public.accommodation, public.blog_posts, public.site_settings,
  public.destinations, public.activities, public.gallery_items, public.website_content,
  public.instagram_media to anon, authenticated;
grant insert on public.bookings, public.customer_inquiries to anon, authenticated;
grant select, update, delete on public.bookings, public.customer_inquiries to authenticated;
grant select on public.admin_users, public.faq_entries, public.bookings, public.unanswered_questions,
  public.conversations, public.messages, public.instagram_sync_status to authenticated;
grant update on public.faq_entries, public.unanswered_questions to authenticated;
grant insert on public.faq_entries to authenticated;
grant delete on public.faq_entries, public.unanswered_questions to authenticated;

drop policy if exists "public read published destinations" on public.destinations;
create policy "public read published destinations" on public.destinations
  for select to anon, authenticated using (status = 'published');
drop policy if exists "admins read all destinations" on public.destinations;
create policy "admins read all destinations" on public.destinations
  for select to authenticated using (public.is_admin());
drop policy if exists "editors insert destinations" on public.destinations;
create policy "editors insert destinations" on public.destinations
  for insert to authenticated with check (public.can_manage_homepage_content());
drop policy if exists "editors update destinations" on public.destinations;
create policy "editors update destinations" on public.destinations
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
drop policy if exists "owners delete destinations" on public.destinations;
create policy "owners delete destinations" on public.destinations
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "public read published activities" on public.activities;
create policy "public read published activities" on public.activities
  for select to anon, authenticated using (status = 'published');
drop policy if exists "admins read all activities" on public.activities;
create policy "admins read all activities" on public.activities
  for select to authenticated using (public.is_admin());
drop policy if exists "editors insert activities" on public.activities;
create policy "editors insert activities" on public.activities
  for insert to authenticated with check (public.can_manage_homepage_content());
drop policy if exists "editors update activities" on public.activities;
create policy "editors update activities" on public.activities
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
drop policy if exists "owners delete activities" on public.activities;
create policy "owners delete activities" on public.activities
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "public read published gallery" on public.gallery_items;
create policy "public read published gallery" on public.gallery_items
  for select to anon, authenticated using (status = 'published');
drop policy if exists "admins read all gallery" on public.gallery_items;
create policy "admins read all gallery" on public.gallery_items
  for select to authenticated using (public.is_admin());
drop policy if exists "editors insert gallery" on public.gallery_items;
create policy "editors insert gallery" on public.gallery_items
  for insert to authenticated with check (public.can_manage_homepage_content());
drop policy if exists "editors update gallery" on public.gallery_items;
create policy "editors update gallery" on public.gallery_items
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
drop policy if exists "owners delete gallery" on public.gallery_items;
create policy "owners delete gallery" on public.gallery_items
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "public read published website content" on public.website_content;
create policy "public read published website content" on public.website_content
  for select to anon, authenticated using (status = 'published');
drop policy if exists "admins read all website content" on public.website_content;
create policy "admins read all website content" on public.website_content
  for select to authenticated using (public.is_admin());
drop policy if exists "editors insert website content" on public.website_content;
create policy "editors insert website content" on public.website_content
  for insert to authenticated with check (public.can_manage_homepage_content());
drop policy if exists "editors update website content" on public.website_content;
create policy "editors update website content" on public.website_content
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
drop policy if exists "owners delete website content" on public.website_content;
create policy "owners delete website content" on public.website_content
  for delete to authenticated using (public.can_delete_homepage_content());

-- Replace broad legacy admin policies: viewers are read-only, editors may insert/update,
-- and only owners may delete.
drop policy if exists "admins manage packages" on public.packages;
drop policy if exists "admins read all packages" on public.packages;
drop policy if exists "editors insert packages" on public.packages;
drop policy if exists "editors update packages" on public.packages;
drop policy if exists "owners delete packages" on public.packages;
create policy "admins read all packages" on public.packages
  for select to authenticated using (public.is_admin());
create policy "editors insert packages" on public.packages
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update packages" on public.packages
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete packages" on public.packages
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage accommodation" on public.accommodation;
drop policy if exists "admins read all accommodation" on public.accommodation;
drop policy if exists "editors insert accommodation" on public.accommodation;
drop policy if exists "editors update accommodation" on public.accommodation;
drop policy if exists "owners delete accommodation" on public.accommodation;
create policy "admins read all accommodation" on public.accommodation
  for select to authenticated using (public.is_admin());
create policy "editors insert accommodation" on public.accommodation
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update accommodation" on public.accommodation
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete accommodation" on public.accommodation
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage blog" on public.blog_posts;
drop policy if exists "admins read all blog posts" on public.blog_posts;
drop policy if exists "editors insert blog posts" on public.blog_posts;
drop policy if exists "editors update blog posts" on public.blog_posts;
drop policy if exists "owners delete blog posts" on public.blog_posts;
create policy "admins read all blog posts" on public.blog_posts
  for select to authenticated using (public.is_admin());
create policy "editors insert blog posts" on public.blog_posts
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update blog posts" on public.blog_posts
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete blog posts" on public.blog_posts
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage settings" on public.site_settings;
drop policy if exists "admins read settings" on public.site_settings;
drop policy if exists "editors insert settings" on public.site_settings;
drop policy if exists "editors update settings" on public.site_settings;
drop policy if exists "owners delete settings" on public.site_settings;
create policy "admins read settings" on public.site_settings
  for select to authenticated using (public.is_admin());
create policy "editors insert settings" on public.site_settings
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update settings" on public.site_settings
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete settings" on public.site_settings
  for delete to authenticated using (public.can_delete_homepage_content());

-- Existing booking requests are public inserts only; all reads/updates remain admin-gated.
drop policy if exists "public can submit bookings" on public.bookings;
drop policy if exists "admins manage bookings" on public.bookings;
drop policy if exists "admins read bookings" on public.bookings;
drop policy if exists "editors update bookings" on public.bookings;
drop policy if exists "owners delete bookings" on public.bookings;
create policy "public can submit bookings" on public.bookings
  for insert to anon, authenticated with check (status = 'requested' and internal_note is null);
create policy "admins read bookings" on public.bookings
  for select to authenticated using (public.is_admin());
create policy "editors update bookings" on public.bookings
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete bookings" on public.bookings
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage customer inquiries" on public.customer_inquiries;
drop policy if exists "public submit customer inquiries" on public.customer_inquiries;
drop policy if exists "admins read customer inquiries" on public.customer_inquiries;
drop policy if exists "editors update customer inquiries" on public.customer_inquiries;
drop policy if exists "owners delete customer inquiries" on public.customer_inquiries;
create policy "public submit customer inquiries" on public.customer_inquiries
  for insert to anon, authenticated with check (status = 'new' and internal_note is null);
create policy "admins read customer inquiries" on public.customer_inquiries
  for select to authenticated using (public.is_admin());
create policy "editors update customer inquiries" on public.customer_inquiries
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete customer inquiries" on public.customer_inquiries
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage faq" on public.faq_entries;
drop policy if exists "admins read all faq" on public.faq_entries;
drop policy if exists "editors insert faq" on public.faq_entries;
drop policy if exists "editors update faq" on public.faq_entries;
drop policy if exists "owners delete faq" on public.faq_entries;
create policy "admins read all faq" on public.faq_entries
  for select to authenticated using (public.is_admin());
create policy "editors insert faq" on public.faq_entries
  for insert to authenticated with check (public.can_manage_homepage_content());
create policy "editors update faq" on public.faq_entries
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete faq" on public.faq_entries
  for delete to authenticated using (public.can_delete_homepage_content());

drop policy if exists "admins manage unanswered" on public.unanswered_questions;
drop policy if exists "admins read unanswered" on public.unanswered_questions;
drop policy if exists "editors update unanswered" on public.unanswered_questions;
drop policy if exists "owners delete unanswered" on public.unanswered_questions;
create policy "admins read unanswered" on public.unanswered_questions
  for select to authenticated using (public.is_admin());
create policy "editors update unanswered" on public.unanswered_questions
  for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content());
create policy "owners delete unanswered" on public.unanswered_questions
  for delete to authenticated using (public.can_delete_homepage_content());

-- Direct frontend image uploads use a public read bucket, but writes remain role-restricted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moyenda-gallery', 'moyenda-gallery', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read Moyenda gallery files" on storage.objects;
create policy "public read Moyenda gallery files" on storage.objects
  for select to anon, authenticated using (bucket_id = 'moyenda-gallery');
drop policy if exists "editors upload Moyenda gallery files" on storage.objects;
create policy "editors upload Moyenda gallery files" on storage.objects
  for insert to authenticated with check (bucket_id = 'moyenda-gallery' and public.can_manage_homepage_content());
drop policy if exists "editors update Moyenda gallery files" on storage.objects;
create policy "editors update Moyenda gallery files" on storage.objects
  for update to authenticated using (bucket_id = 'moyenda-gallery' and public.can_manage_homepage_content())
  with check (bucket_id = 'moyenda-gallery' and public.can_manage_homepage_content());
drop policy if exists "owners delete Moyenda gallery files" on storage.objects;
create policy "owners delete Moyenda gallery files" on storage.objects
  for delete to authenticated using (bucket_id = 'moyenda-gallery' and public.can_delete_homepage_content());

-- ============================================================================
-- Migration 008 (completion work) is included below so a fresh setup needs only this file + the earlier ones.
-- It is idempotent: running it again after supabase/migrations/008_completion.sql is harmless.
-- ============================================================================
-- Moyenda Tour Guide - migration 008: completion work
-- Additive and idempotent. Run AFTER 001-007 (schema.sql ... 007_ai_assistant.sql).
-- It never drops tables or deletes rows. Safe to run more than once.
--
-- Adds:
--   1. Uploaded-image URL columns (destinations, activities, packages, accommodation, tour guides, gallery)
--   2. Destination extras: location, category, tags, featured, separate card image / featured image / extra images
--   3. Packages: destination link, activity list, per-package price visibility
--   4. Tour guides: photo, biography, public visibility, public contact line + a safe public view
--   5. Reviews: reviewer name, featured flag, stricter public insert policy, spam throttle, public stats
--   6. Booking status "rejected"
--   7. More editable site_settings keys (logo, social links, footer, homepage images)
--   8. Storage: path-prefix rule for uploads

-- ---------------------------------------------------------------------------
-- 1 + 2 + 3. Image and content columns
-- ---------------------------------------------------------------------------
alter table public.destinations
  add column if not exists location text,
  add column if not exists category text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists featured boolean not null default false,
  add column if not exists card_image_url text,        -- picture shown on the destination CARD (independent of gallery)
  add column if not exists featured_image_url text,    -- large picture for the destination's detail view
  add column if not exists gallery_urls text[] not null default '{}'; -- extra pictures for this destination

alter table public.activities
  add column if not exists image_url text;

alter table public.accommodation
  add column if not exists image_url text;

alter table public.packages
  add column if not exists image_url text,
  add column if not exists destination_id uuid references public.destinations(id) on delete set null,
  add column if not exists activities text[] not null default '{}',
  add column if not exists show_price boolean not null default true;

alter table public.gallery_items
  add column if not exists description text,
  add column if not exists image_url text;

-- URL sanity: uploaded images must be https URLs (no javascript:, data: etc.).
do $$
declare
  spec text[];
  specs text[][] := array[
    ['destinations','card_image_url'], ['destinations','featured_image_url'],
    ['activities','image_url'], ['accommodation','image_url'], ['packages','image_url'], ['gallery_items','image_url']
  ];
begin
  foreach spec slice 1 in array specs loop
    execute format('alter table public.%I drop constraint if exists %I', spec[1], spec[1] || '_' || spec[2] || '_https');
    execute format(
      'alter table public.%I add constraint %I check (%I is null or (%I ~ ''^https://[^ ]+$'' and char_length(%I) <= 700))',
      spec[1], spec[1] || '_' || spec[2] || '_https', spec[2], spec[2], spec[2]);
  end loop;
end $$;

create index if not exists destinations_order_idx on public.destinations (status, sort_order);
create index if not exists packages_destination_idx on public.packages (destination_id);

-- ---------------------------------------------------------------------------
-- 4. Tour guides: photo, bio, public visibility
-- ---------------------------------------------------------------------------
alter table public.tour_guides
  add column if not exists photo_url text,
  add column if not exists bio text check (bio is null or char_length(bio) <= 3000),
  add column if not exists public_contact text check (public_contact is null or char_length(public_contact) <= 200),
  add column if not exists is_public boolean not null default false,
  add column if not exists sort_order int not null default 0;

alter table public.tour_guides drop constraint if exists tour_guides_photo_url_https;
alter table public.tour_guides add constraint tour_guides_photo_url_https
  check (photo_url is null or (photo_url ~ '^https://[^ ]+$' and char_length(photo_url) <= 700));

-- The tour_guides table holds private phone/email and stays admin-only (RLS).
-- Visitors read this narrow view instead: only guides the admin made public, only the fields below.
create or replace view public.public_tour_guides as
  select id, full_name, photo_url, bio, experience, specialisations, languages,
         status as availability, public_contact, sort_order
  from public.tour_guides
  where is_public = true and status <> 'inactive';

revoke all on public.public_tour_guides from public;
grant select on public.public_tour_guides to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Reviews (Rate Us)
-- ---------------------------------------------------------------------------
alter table public.reviews
  add column if not exists reviewer_name text,
  add column if not exists featured boolean not null default false;

alter table public.reviews drop constraint if exists reviews_input_limits;
alter table public.reviews add constraint reviews_input_limits check (
  (title is null or char_length(title) <= 160) and
  (body is null or char_length(body) <= 2000) and
  (reviewer_name is null or char_length(reviewer_name) between 2 and 80)
) not valid;  -- "not valid": old rows are not re-checked; every new/updated row is.

-- Visitors may only insert a PENDING, non-featured review with a name and text.
-- They cannot attach it to a booking/customer, cannot approve it, and can never update or delete anything.
drop policy if exists "public submit pending reviews" on public.reviews;
create policy "public submit pending reviews" on public.reviews
  for insert to anon, authenticated
  with check (
    status = 'pending'
    and featured = false
    and booking_id is null
    and customer_id is null
    and rating between 1 and 5
    and reviewer_name is not null and char_length(btrim(reviewer_name)) between 2 and 80
    and body is not null and char_length(btrim(body)) between 5 and 2000
    and (title is null or char_length(title) <= 160)
  );

-- Spam throttle: at most 3 review submissions per client address per hour.
create or replace function public.throttle_review_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  headers json;
  client_ip text;
begin
  begin
    headers := current_setting('request.headers', true)::json;
  exception when others then
    headers := null;
  end;
  client_ip := coalesce(split_part(coalesce(headers->>'x-forwarded-for', ''), ',', 1), '');
  if client_ip = '' then
    client_ip := coalesce(headers->>'cf-connecting-ip', 'unknown');
  end if;
  if not public.hit_rate_limit('review:' || md5(client_ip), 3, 3600) then
    raise exception 'Too many reviews submitted. Please try again later.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_throttle on public.reviews;
create trigger reviews_throttle before insert on public.reviews
  for each row
  when (auth.uid() is null)   -- staff (signed-in) inserts are not throttled
  execute function public.throttle_review_insert();

-- Public statistics: count + average of APPROVED reviews only.
create or replace function public.review_stats()
returns table (total bigint, average numeric)
language sql stable security definer set search_path = public
as $$
  select count(*)::bigint, coalesce(round(avg(rating)::numeric, 1), 0)
  from public.reviews where status = 'approved';
$$;
revoke all on function public.review_stats() from public;
grant execute on function public.review_stats() to anon, authenticated;

-- Public column grants: visitors can read only the review columns shown on the site.
revoke select on public.reviews from anon;
grant select (id, created_at, rating, title, body, reviewer_name, featured, status) on public.reviews to anon;
grant insert (rating, title, body, reviewer_name, status, featured, booking_id, customer_id) on public.reviews to anon;

-- ---------------------------------------------------------------------------
-- 6. Booking status "rejected"
-- ---------------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.bookings'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%' and pg_get_constraintdef(oid) ilike '%requested%'
  loop
    execute format('alter table public.bookings drop constraint %I', c.conname);
  end loop;
  alter table public.bookings add constraint bookings_status_check check (status in (
    'requested','under_review','quotation_sent','confirmed','deposit_paid','fully_paid',
    'tour_in_progress','tour_completed','cancelled','rejected','contacted','paid'));
end $$;

-- ---------------------------------------------------------------------------
-- 7. More editable site settings (all PUBLIC values; never store secrets here)
-- ---------------------------------------------------------------------------
alter table public.site_settings drop constraint if exists site_settings_key_check;
alter table public.site_settings add constraint site_settings_key_check check (
  key in (
    'business_email','business_phone','business_address','whatsapp_number','show_public_prices',
    'site_name','tagline','logo_url','home_hero_url','home_about_url',
    'founder_name','founder_title','founder_bio','founder_photo_url',
    'facebook_url','instagram_url','tiktok_url','youtube_url','x_url',
    'footer_text','accent_color','chatbot_enabled'
  ) or key like 'bg\_%'
);

insert into public.site_settings (key, value) values ('chatbot_enabled', 'true')
on conflict (key) do nothing;

drop policy if exists "public read chatbot setting" on public.site_settings;
create policy "public read chatbot setting" on public.site_settings
  for select to anon, authenticated using (key = 'chatbot_enabled');

-- Background settings store a small JSON document with an image URL, so allow longer values.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.site_settings'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%char_length(value)%'
  loop
    execute format('alter table public.site_settings drop constraint %I', c.conname);
  end loop;
  alter table public.site_settings add constraint site_settings_value_len check (char_length(value) <= 700);
end $$;

-- Homepage text blocks: allow a few more editable keys.
alter table public.website_content drop constraint if exists website_content_content_key_check;
alter table public.website_content add constraint website_content_content_key_check check (
  content_key in ('intro_title','intro_description','hero_eyebrow','contact_prompt',
                  'hero_title','hero_subtitle','about_summary','footer_blurb'));

-- ---------------------------------------------------------------------------
-- 8. Storage: uploads must go under a known folder, images only (bucket already limits type + 5 MB)
-- ---------------------------------------------------------------------------
drop policy if exists "editors upload Moyenda gallery files" on storage.objects;
create policy "editors upload Moyenda gallery files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'moyenda-gallery'
    and public.can_manage_homepage_content()
    and (
      -- legacy gallery/background uploads sit at the bucket root; new uploads use a known folder
      array_length(storage.foldername(name), 1) is null
      or (storage.foldername(name))[1] in
         ('destinations','packages','guides','gallery','backgrounds','site','activities','accommodation','blog','stories')
    )
  );
