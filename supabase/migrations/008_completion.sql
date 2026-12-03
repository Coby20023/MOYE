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
    'facebook_url','instagram_url','tiktok_url','youtube_url','x_url',
    'footer_text','accent_color'
  ) or key like 'bg\_%'
);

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
         ('destinations','packages','guides','gallery','backgrounds','site','activities','accommodation','blog')
    )
  );
