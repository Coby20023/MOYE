-- Moyenda Tour Guide - additive core feature migration
-- Run once after supabase/setup.sql. This migration does not remove or replace records.

-- Permit persisted appearance and price settings while preserving existing settings.
alter table public.site_settings drop constraint if exists site_settings_key_check;
alter table public.site_settings add constraint site_settings_key_check
  check (key in (
    'business_email', 'business_phone', 'business_address', 'whatsapp_number',
    'show_public_prices'
  ) or key like 'bg_%');

insert into public.site_settings (key, value)
values ('show_public_prices', 'true')
on conflict (key) do nothing;

-- Separate quotation requests from general inquiries.
create table if not exists public.quotation_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 200 and email like '%_@_%._%'),
  phone text not null check (char_length(phone) between 6 and 40),
  item_type text not null check (item_type in ('package', 'accommodation', 'custom')),
  item_name text check (char_length(item_name) <= 160),
  preferred_date date,
  people integer not null default 1 check (people between 1 and 50),
  requirements text check (char_length(requirements) <= 3000),
  status text not null default 'pending'
    check (status in ('pending', 'under_review', 'quote_sent', 'completed', 'cancelled')),
  internal_note text check (internal_note is null or char_length(internal_note) <= 2000)
);

create index if not exists quotation_requests_created_idx
  on public.quotation_requests (created_at desc);
create index if not exists quotation_requests_status_idx
  on public.quotation_requests (status, created_at desc);

alter table public.quotation_requests enable row level security;

drop policy if exists "public submit quotation requests" on public.quotation_requests;
create policy "public submit quotation requests"
  on public.quotation_requests for insert to anon, authenticated
  with check (status = 'pending' and internal_note is null);

drop policy if exists "admins read quotation requests" on public.quotation_requests;
create policy "admins read quotation requests"
  on public.quotation_requests for select to authenticated
  using (public.is_admin());

drop policy if exists "editors update quotation requests" on public.quotation_requests;
create policy "editors update quotation requests"
  on public.quotation_requests for update to authenticated
  using (public.can_manage_homepage_content())
  with check (public.can_manage_homepage_content());

drop policy if exists "owners delete quotation requests" on public.quotation_requests;
create policy "owners delete quotation requests"
  on public.quotation_requests for delete to authenticated
  using (public.can_delete_homepage_content());

grant select on public.quotation_requests to authenticated;
grant insert on public.quotation_requests to anon, authenticated;
grant update, delete on public.quotation_requests to authenticated;

-- Add booking workflow and payment amounts without changing existing statuses or records.
alter table public.bookings
  add column if not exists agreed_amount numeric(12,2)
    check (agreed_amount is null or agreed_amount >= 0),
  add column if not exists deposit_amount numeric(12,2)
    check (deposit_amount is null or deposit_amount >= 0),
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'deposit_paid', 'fully_paid', 'refunded')),
  add column if not exists payment_reference text
    check (payment_reference is null or char_length(payment_reference) <= 160);

alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in (
    'requested', 'under_review', 'quotation_sent', 'confirmed',
    'deposit_paid', 'fully_paid', 'tour_in_progress', 'tour_completed', 'cancelled',
    'contacted', 'paid'
  ));
