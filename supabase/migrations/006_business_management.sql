-- Moyenda Tour Guide - comprehensive business management tables
-- Additive migration. Preserves all existing data and is safe to rerun.

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text check (email is null or (char_length(email) between 5 and 200 and email like '%_@_%._%')),
  phone text check (phone is null or char_length(phone) <= 40),
  country text check (country is null or char_length(country) <= 100),
  notes text check (notes is null or char_length(notes) <= 3000)
);

create table if not exists public.tour_guides (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text,
  email text,
  experience text check (experience is null or char_length(experience) <= 3000),
  specialisations text[],
  languages text[],
  status text not null default 'available' check (status in ('available','unavailable','inactive'))
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 120),
  registration_number text not null,
  vehicle_type text,
  passenger_capacity integer not null default 1 check (passenger_capacity between 1 and 100),
  driver_name text,
  driver_phone text,
  status text not null default 'available' check (status in ('available','assigned','maintenance','inactive')),
  maintenance_notes text
);

create table if not exists public.tour_assignments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  booking_id uuid references public.bookings(id) on delete cascade,
  guide_id uuid references public.tour_guides(id) on delete set null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  start_at timestamptz,
  end_at timestamptz,
  notes text,
  constraint assignment_dates check (end_at is null or start_at is null or end_at > start_at)
);
create unique index if not exists tour_assignment_booking_unique on public.tour_assignments(booking_id);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  customer_id uuid references public.customers(id) on delete set null,
  quotation_request_id uuid references public.quotation_requests(id) on delete set null,
  quotation_number text unique,
  package_id uuid references public.packages(id) on delete set null,
  accommodation_id uuid references public.accommodation(id) on delete set null,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  tax numeric(12,2) not null default 0 check (tax >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  valid_until date,
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected','expired','cancelled')),
  terms text,
  internal_note text
);

create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  line_total numeric(12,2) not null default 0 check (line_total >= 0)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  payment_date date not null default current_date,
  payment_method text not null,
  transaction_reference text,
  payment_type text not null default 'payment' check (payment_type in ('deposit','partial','final','refund')),
  refunded_from uuid references public.payments(id),
  internal_note text,
  constraint refund_reference_required check (payment_type <> 'refund' or refunded_from is not null)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expense_date date not null default current_date,
  category text not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text,
  supplier text,
  receipt_path text,
  internal_note text
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  booking_id uuid references public.bookings(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  title text,
  body text,
  status text not null default 'pending' check (status in ('pending','approved','rejected'))
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  description text,
  promo_code text,
  discount_percent numeric(5,2) check (discount_percent is null or discount_percent between 0 and 100),
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft','active','paused','ended'))
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null,
  title text not null,
  message text,
  reference_table text,
  reference_id uuid,
  read_at timestamptz
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb
);

alter table public.bookings
  add column if not exists customer_id uuid references public.customers(id) on delete set null,
  add column if not exists package_id uuid references public.packages(id) on delete set null,
  add column if not exists guide_id uuid references public.tour_guides(id) on delete set null,
  add column if not exists vehicle_id uuid references public.vehicles(id) on delete set null,
  add column if not exists end_date date,
  add column if not exists special_requirements text;

alter table public.quotation_requests
  add column if not exists customer_id uuid references public.customers(id) on delete set null,
  add column if not exists package_id uuid references public.packages(id) on delete set null,
  add column if not exists accommodation_id uuid references public.accommodation(id) on delete set null,
  add column if not exists quotation_id uuid references public.quotations(id) on delete set null;

create index if not exists bookings_dates_idx on public.bookings(tour_date, end_date, status);
create index if not exists payments_booking_idx on public.payments(booking_id, payment_date);
create index if not exists expenses_date_idx on public.expenses(expense_date desc);
create index if not exists reviews_status_idx on public.reviews(status, created_at desc);
create index if not exists activity_logs_created_idx on public.activity_logs(created_at desc);

alter table public.customers enable row level security;
alter table public.tour_guides enable row level security;
alter table public.vehicles enable row level security;
alter table public.tour_assignments enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.reviews enable row level security;
alter table public.campaigns enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.activity_logs(actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), TG_OP, TG_TABLE_NAME, old.id::text,
            jsonb_build_object('operation', TG_OP, 'table', TG_TABLE_NAME));
    return old;
  end if;
  insert into public.activity_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), TG_OP, TG_TABLE_NAME, coalesce(new.id::text, old.id::text),
          jsonb_build_object('operation', TG_OP, 'table', TG_TABLE_NAME));
  return new;
end $$;

create or replace function public.prevent_activity_log_mutation()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  raise exception 'Activity logs are append-only';
end $$;

drop trigger if exists activity_logs_no_update on public.activity_logs;
create trigger activity_logs_no_update before update or delete on public.activity_logs
for each row execute function public.prevent_activity_log_mutation();

drop trigger if exists customers_activity on public.customers;
create trigger customers_activity after insert or update or delete on public.customers
for each row execute function public.log_activity();

drop trigger if exists bookings_activity on public.bookings;
create trigger bookings_activity after insert or update or delete on public.bookings
for each row execute function public.log_activity();

drop trigger if exists payments_activity on public.payments;
create trigger payments_activity after insert or update or delete on public.payments
for each row execute function public.log_activity();

drop trigger if exists expenses_activity on public.expenses;
create trigger expenses_activity after insert or update or delete on public.expenses
for each row execute function public.log_activity();

drop trigger if exists packages_activity on public.packages;
create trigger packages_activity after insert or update or delete on public.packages
for each row execute function public.log_activity();

create or replace function public.require_payment_record()
returns trigger language plpgsql security definer set search_path=public as $$
declare received_total numeric(12,2);
declare refunded_total numeric(12,2);
declare net_total numeric(12,2);
declare expected_status text;
begin
  select coalesce(sum(amount) filter (where payment_type <> 'refund'),0),
         coalesce(sum(amount) filter (where payment_type = 'refund'),0)
    into received_total, refunded_total
  from public.payments where booking_id=new.id;
  net_total := received_total - refunded_total;
  expected_status := case
    when refunded_total > 0 and net_total <= 0 then 'refunded'
    when coalesce(new.agreed_amount,0) > 0 and net_total >= new.agreed_amount then 'fully_paid'
    when net_total > 0 then 'deposit_paid'
    else 'unpaid'
  end;
  if coalesce(new.payment_status,'unpaid') <> expected_status then
    raise exception 'Payment status must reflect the recorded payment ledger (expected: %)', expected_status;
  end if;
  if new.status = 'fully_paid' and expected_status <> 'fully_paid' then
    raise exception 'Fully paid booking status requires recorded payments totaling the agreed amount';
  end if;
  if new.status = 'deposit_paid' and net_total <= 0 then
    raise exception 'Deposit paid booking status requires a recorded payment';
  end if;
  return new;
end $$;

drop trigger if exists bookings_require_payment_record on public.bookings;
create trigger bookings_require_payment_record before insert or update on public.bookings
for each row execute function public.require_payment_record();

create or replace function public.recalculate_booking_payment(p_booking_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare received_total numeric(12,2);
declare refunded_total numeric(12,2);
declare net_total numeric(12,2);
declare agreed_total numeric(12,2);
declare derived_status text;
begin
  select coalesce(agreed_amount,0) into agreed_total
  from public.bookings where id=p_booking_id for update;
  if not found then return; end if;
  select coalesce(sum(amount) filter (where payment_type <> 'refund'),0),
         coalesce(sum(amount) filter (where payment_type = 'refund'),0)
    into received_total, refunded_total
  from public.payments where booking_id=p_booking_id;
  net_total := received_total - refunded_total;
  derived_status := case
    when refunded_total > 0 and net_total <= 0 then 'refunded'
    when agreed_total > 0 and net_total >= agreed_total then 'fully_paid'
    when net_total > 0 then 'deposit_paid'
    else 'unpaid'
  end;
  update public.bookings
  set payment_status=derived_status,
      status=case
        when status in ('deposit_paid','fully_paid') then
          case when derived_status='fully_paid' then 'fully_paid'
               when derived_status='deposit_paid' then 'deposit_paid'
               else 'confirmed' end
        else status
      end
  where id=p_booking_id;
end $$;

create or replace function public.sync_booking_payment_status()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op = 'INSERT' then
    perform public.recalculate_booking_payment(new.booking_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform public.recalculate_booking_payment(old.booking_id);
    return old;
  end if;
  perform public.recalculate_booking_payment(old.booking_id);
  if new.booking_id is distinct from old.booking_id then
    perform public.recalculate_booking_payment(new.booking_id);
  end if;
  return new;
end $$;

drop trigger if exists payments_sync_booking_status on public.payments;
create trigger payments_sync_booking_status after insert or update or delete on public.payments
for each row execute function public.sync_booking_payment_status();

create or replace function public.validate_refund_amount()
returns trigger language plpgsql security definer set search_path=public as $$
declare original_amount numeric(12,2);
declare original_type text;
declare original_booking uuid;
declare already_refunded numeric(12,2);
begin
  if new.payment_type <> 'refund' then return new; end if;
  select amount, payment_type, booking_id into original_amount, original_type, original_booking
    from public.payments where id=new.refunded_from for update;
  if not found or original_amount is null or original_type='refund' or original_booking is distinct from new.booking_id then
    raise exception 'Refund must reference an original payment for the same booking';
  end if;
  select coalesce(sum(amount),0) into already_refunded from public.payments
    where refunded_from=new.refunded_from and payment_type='refund' and id<>new.id;
  if already_refunded + new.amount > original_amount then
    raise exception 'Refund amount cannot exceed the referenced payment';
  end if;
  return new;
end $$;

drop trigger if exists payments_validate_refund on public.payments;
create trigger payments_validate_refund before insert or update on public.payments
for each row execute function public.validate_refund_amount();

-- Admin-only tables: viewers can read, editors/owners can manage through policies.
-- Public reviews are approved-only; public review submission is not enabled by default.
drop policy if exists "public read approved reviews" on public.reviews;
create policy "public read approved reviews" on public.reviews
  for select to anon, authenticated using (status='approved');

drop policy if exists "public submit pending reviews" on public.reviews;
create policy "public submit pending reviews" on public.reviews
  for insert to anon, authenticated
  with check (status='pending');

drop policy if exists "admins read reviews" on public.reviews;
create policy "admins read reviews" on public.reviews
  for select to authenticated using (public.is_admin());
drop policy if exists "editors moderate reviews" on public.reviews;
create policy "editors moderate reviews" on public.reviews
  for update to authenticated using (public.can_manage_homepage_content())
  with check (public.can_manage_homepage_content());
drop policy if exists "owners delete reviews" on public.reviews;
create policy "owners delete reviews" on public.reviews
  for delete to authenticated using (public.can_delete_homepage_content());
grant select on public.reviews to anon, authenticated;
grant insert on public.reviews to anon, authenticated;
grant update, delete on public.reviews to authenticated;

create or replace function public.manage_admin_table(table_name text)
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_admin()
$$;

-- Apply consistent admin RLS to business tables.
grant select on public.customers, public.tour_guides, public.vehicles, public.tour_assignments,
  public.quotations, public.quotation_items, public.payments, public.expenses, public.campaigns,
  public.notifications to authenticated;
grant insert, update on public.customers, public.tour_guides, public.vehicles, public.tour_assignments,
  public.quotations, public.quotation_items, public.payments, public.expenses, public.campaigns,
  public.notifications to authenticated;
grant select on public.activity_logs to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'customers','tour_guides','vehicles','tour_assignments','quotations','quotation_items',
    'payments','expenses','campaigns','notifications'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || ' read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || ' read', t);
    execute format('drop policy if exists %I on public.%I', t || ' insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_manage_homepage_content())', t || ' insert', t);
    execute format('drop policy if exists %I on public.%I', t || ' update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_manage_homepage_content()) with check (public.can_manage_homepage_content())', t || ' update', t);
  end loop;
end $$;

-- Owners alone may delete sensitive business records and manage staff roles.
do $$
declare t text;
begin
  foreach t in array array['customers','tour_guides','vehicles','tour_assignments','quotations','quotation_items','payments','expenses','campaigns','notifications'] loop
    execute format('drop policy if exists %I on public.%I', 'owners delete ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_delete_homepage_content())', 'owners delete ' || t, t);
  end loop;
end $$;
grant delete on public.customers, public.tour_guides, public.vehicles, public.tour_assignments,
  public.quotations, public.quotation_items, public.payments, public.expenses, public.campaigns,
  public.notifications to authenticated;

drop policy if exists "owners update staff roles" on public.admin_users;
create policy "owners update staff roles" on public.admin_users
  for update to authenticated
  using (public.can_delete_homepage_content())
  with check (public.can_delete_homepage_content());
revoke update on public.admin_users from authenticated;
grant update (role) on public.admin_users to authenticated;

create or replace function public.prevent_self_role_change()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.user_id = auth.uid() and new.role is distinct from old.role then
    raise exception 'Owners cannot change their own role';
  end if;
  return new;
end $$;
drop trigger if exists admin_users_prevent_self_role_change on public.admin_users;
create trigger admin_users_prevent_self_role_change before update on public.admin_users
for each row execute function public.prevent_self_role_change();

drop policy if exists "admins read activity logs" on public.activity_logs;
create policy "admins read activity logs" on public.activity_logs for select to authenticated
  using (public.is_admin());

-- Keep visitor submissions narrow: public forms cannot set staff-only notes or financial fields.
drop policy if exists "public can submit bookings" on public.bookings;
create policy "public can submit bookings" on public.bookings
  for insert to anon, authenticated
  with check (
    status = 'requested' and internal_note is null and agreed_amount is null
    and deposit_amount is null and payment_status = 'unpaid' and payment_reference is null
    and guide_id is null and vehicle_id is null
  );
revoke insert on public.bookings from anon, authenticated;
grant insert (full_name, email, phone, activity, destination, tour_date, participants, message, package_id)
  on public.bookings to anon, authenticated;

drop policy if exists "public submit quotation requests" on public.quotation_requests;
create policy "public submit quotation requests" on public.quotation_requests
  for insert to anon, authenticated
  with check (status='pending' and internal_note is null and quotation_id is null);
revoke insert on public.quotation_requests from anon, authenticated;
grant insert (full_name, email, phone, item_type, item_name, preferred_date, people, requirements, package_id, accommodation_id)
  on public.quotation_requests to anon, authenticated;

create or replace function public.attach_customer_to_request()
returns trigger language plpgsql security definer set search_path=public as $$
declare matched_customer uuid;
begin
  if new.email is null or new.customer_id is not null then return new; end if;
  perform pg_advisory_xact_lock(hashtext(lower(new.email)));
  select id into matched_customer from public.customers where lower(email)=lower(new.email) order by created_at limit 1;
  if matched_customer is null then
    insert into public.customers(full_name,email,phone)
    values (new.full_name,new.email,new.phone) returning id into matched_customer;
  end if;
  new.customer_id := matched_customer;
  return new;
end $$;

drop trigger if exists bookings_attach_customer on public.bookings;
create trigger bookings_attach_customer before insert on public.bookings
for each row execute function public.attach_customer_to_request();
drop trigger if exists quotation_requests_attach_customer on public.quotation_requests;
create trigger quotation_requests_attach_customer before insert on public.quotation_requests
for each row execute function public.attach_customer_to_request();

create or replace function public.prevent_assignment_overlap()
returns trigger language plpgsql security definer set search_path=public as $$
declare lock_key text;
begin
  if new.start_at is null or new.end_at is null then return new; end if;
  for lock_key in
    select resource_key from unnest(array[
      case when new.guide_id is null then null else 'guide:' || new.guide_id::text end,
      case when new.vehicle_id is null then null else 'vehicle:' || new.vehicle_id::text end
    ]) as resources(resource_key) where resource_key is not null order by resource_key
  loop
    perform pg_advisory_xact_lock(hashtext(lock_key));
  end loop;
  if new.guide_id is not null and exists (
    select 1 from public.tour_assignments a where a.guide_id=new.guide_id
      and a.booking_id is distinct from new.booking_id
      and a.start_at < new.end_at and a.end_at > new.start_at
  ) then raise exception 'This guide already has an overlapping tour assignment'; end if;
  if new.vehicle_id is not null and exists (
    select 1 from public.tour_assignments a where a.vehicle_id=new.vehicle_id
      and a.booking_id is distinct from new.booking_id
      and a.start_at < new.end_at and a.end_at > new.start_at
  ) then raise exception 'This vehicle already has an overlapping tour assignment'; end if;
  return new;
end $$;
drop trigger if exists tour_assignments_prevent_overlap on public.tour_assignments;
create trigger tour_assignments_prevent_overlap before insert or update on public.tour_assignments
for each row execute function public.prevent_assignment_overlap();

drop trigger if exists tour_assignments_activity on public.tour_assignments;
create trigger tour_assignments_activity after insert or update or delete on public.tour_assignments
for each row execute function public.log_activity();
drop trigger if exists quotations_activity on public.quotations;
create trigger quotations_activity after insert or update or delete on public.quotations
for each row execute function public.log_activity();
drop trigger if exists quotation_requests_activity on public.quotation_requests;
create trigger quotation_requests_activity after insert or update or delete on public.quotation_requests
for each row execute function public.log_activity();

revoke insert on public.reviews from anon, authenticated;
grant insert (rating, title, body) on public.reviews to anon, authenticated;
