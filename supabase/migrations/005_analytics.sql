-- Moyenda Tour Guide - safe analytics migration
-- Creates analytics structures only when absent and preserves existing records.

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  page text not null check (char_length(page) <= 100),
  referrer text check (char_length(referrer) <= 200),
  country text check (char_length(country) <= 80),
  city text check (char_length(city) <= 80),
  device text check (device in ('mobile', 'tablet', 'desktop')),
  visitor_id text not null check (char_length(visitor_id) <= 64)
);

alter table public.page_views enable row level security;

create index if not exists page_views_created_idx
  on public.page_views (created_at desc);

grant insert on public.page_views to anon, authenticated;
grant select on public.page_views to authenticated;

drop policy if exists "Anyone can record a view" on public.page_views;
create policy "Anyone can record a view"
  on public.page_views for insert to anon, authenticated with check (true);

drop policy if exists "Admins read views" on public.page_views;
create policy "Admins read views"
  on public.page_views for select to authenticated
  using (exists (
    select 1 from public.admin_users a where a.user_id = auth.uid()
  ));

drop function if exists public.analytics_summary(integer);

create function public.analytics_summary(p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 365)));
begin
  if not exists (select 1 from public.admin_users where user_id = auth.uid()) then
    raise exception 'Not allowed';
  end if;

  return jsonb_build_object(
    'total_views', (select count(*) from public.page_views where created_at >= since),
    'unique_visitors', (select count(distinct visitor_id) from public.page_views where created_at >= since),
    'today_views', (select count(*) from public.page_views where created_at >= date_trunc('day', now())),
    'all_time_views', (select count(*) from public.page_views),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', d, 'views', v, 'visitors',
        (select count(distinct pv.visitor_id) from public.page_views pv
         where pv.created_at::date = d)
      ) order by d), '[]'::jsonb)
      from (
        select created_at::date as d, count(*) as v
        from public.page_views
        where created_at >= since
        group by 1
      ) t
    ),
    'countries', (
      select coalesce(jsonb_agg(jsonb_build_object('name', n, 'views', v) order by v desc), '[]'::jsonb)
      from (select coalesce(country, 'Unknown') as n, count(*) as v
            from public.page_views where created_at >= since group by 1 order by 2 desc limit 10) t
    ),
    'cities', (
      select coalesce(jsonb_agg(jsonb_build_object('name', n, 'views', v) order by v desc), '[]'::jsonb)
      from (select coalesce(city, 'Unknown') || coalesce(', ' || country, '') as n, count(*) as v
            from public.page_views where created_at >= since group by 1 order by 2 desc limit 10) t
    ),
    'pages', (
      select coalesce(jsonb_agg(jsonb_build_object('name', n, 'views', v) order by v desc), '[]'::jsonb)
      from (select page as n, count(*) as v
            from public.page_views where created_at >= since group by 1 order by 2 desc limit 10) t
    ),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('name', n, 'views', v) order by v desc), '[]'::jsonb)
      from (select coalesce(device, 'Unknown') as n, count(*) as v
            from public.page_views where created_at >= since group by 1 order by 2 desc) t
    ),
    'referrers', (
      select coalesce(jsonb_agg(jsonb_build_object('name', n, 'views', v) order by v desc), '[]'::jsonb)
      from (select coalesce(referrer, 'Direct') as n, count(*) as v
            from public.page_views where created_at >= since group by 1 order by 2 desc limit 10) t
    )
  );
end;
$$;

revoke all on function public.analytics_summary(int) from public, anon;
grant execute on function public.analytics_summary(int) to authenticated;
