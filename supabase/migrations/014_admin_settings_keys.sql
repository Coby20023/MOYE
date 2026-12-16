-- Keep the settings allowlist in sync with keys written by the admin dashboard.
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
