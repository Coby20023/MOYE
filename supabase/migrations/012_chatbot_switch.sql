-- Add the public chatbot visibility setting.
alter table public.site_settings drop constraint if exists site_settings_key_check;
alter table public.site_settings add constraint site_settings_key_check check (
  key in (
    'business_email','business_phone','business_address','whatsapp_number','show_public_prices',
    'site_name','tagline','logo_url','home_hero_url','home_about_url',
    'facebook_url','instagram_url','tiktok_url','youtube_url','x_url',
    'footer_text','accent_color','chatbot_enabled'
  ) or key like 'bg\_%'
);

insert into public.site_settings (key, value) values ('chatbot_enabled', 'true')
on conflict (key) do nothing;

drop policy if exists "public read chatbot setting" on public.site_settings;
create policy "public read chatbot setting" on public.site_settings
  for select to anon, authenticated using (key = 'chatbot_enabled');
