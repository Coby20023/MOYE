-- Moyenda AI assistant: additive conversation security and custom knowledge.
-- Run after 006_business_management.sql. Existing rows are preserved.

alter table public.conversations
  add column if not exists ai_token text,
  add column if not exists enabled boolean not null default true,
  add column if not exists handed_off_at timestamptz,
  add column if not exists handover_reason text;

alter table public.messages
  add column if not exists intent text,
  add column if not exists escalated boolean not null default false,
  add column if not exists feedback text;

create table if not exists public.ai_knowledge (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) between 2 and 160),
  category text not null check (category in (
    'company','packages','destinations','activities','accommodation',
    'booking','quotation','payment','contact','travel','policy','other'
  )),
  content text not null check (char_length(content) between 10 and 12000),
  status text not null default 'draft' check (status in ('draft','approved','disabled'))
);

create table if not exists public.ai_settings (
  key text primary key check (char_length(key) between 2 and 80),
  value text not null check (char_length(value) <= 4000),
  updated_at timestamptz not null default now()
);

insert into public.ai_settings (key, value)
values
  ('enabled', 'true'),
  ('ai_enabled', 'true'),
  ('welcome_message', 'Hello. I can help you discover Malawi, plan a trip, compare Moyenda tours, or start a booking or quotation enquiry. What would you like to explore?'),
  ('suggested_prompts', 'Explore Malawi|Find a safari|Discover hiking adventures|Help me plan a trip|Request a quotation|How do I book?|Talk to Moyenda')
on conflict (key) do nothing;

create table if not exists public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  helpful boolean not null,
  comment text check (comment is null or char_length(comment) <= 1000)
);

create index if not exists ai_knowledge_status_idx
  on public.ai_knowledge(status, category, updated_at desc);
create index if not exists ai_conversations_handover_idx
  on public.conversations(handed_off_at desc);
create index if not exists ai_messages_created_idx
  on public.messages(conversation_id, created_at desc);

alter table public.ai_knowledge enable row level security;
alter table public.ai_settings enable row level security;
alter table public.ai_feedback enable row level security;

drop policy if exists "admins manage ai knowledge" on public.ai_knowledge;
create policy "admins manage ai knowledge" on public.ai_knowledge
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins manage ai settings" on public.ai_settings;
create policy "admins manage ai settings" on public.ai_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins read ai feedback" on public.ai_feedback;
create policy "admins read ai feedback" on public.ai_feedback
  for select to authenticated using (public.is_admin());

grant select, insert, update, delete on public.ai_knowledge to authenticated;
grant select, insert, update, delete on public.ai_settings to authenticated;
grant select on public.ai_feedback to authenticated;

-- The public role has no select or write access to AI knowledge/settings.
revoke all on public.ai_knowledge from anon, authenticated;
revoke all on public.ai_settings from anon, authenticated;
revoke all on public.ai_feedback from anon, authenticated;

-- Restore authenticated administrator access after revoking public privileges.
grant select, insert, update, delete on public.ai_knowledge to authenticated;
grant select, insert, update, delete on public.ai_settings to authenticated;
grant select on public.ai_feedback to authenticated;
