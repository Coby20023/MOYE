# Deployment instructions (GitHub Pages / any static host)

Nothing has been deployed. Do these steps in this order. **Run the SQL first**: the new pages read the new columns.

## 1. Database (Supabase dashboard -> SQL Editor)
Your project already ran `schema.sql` and migrations 002-007. Run these two, one after the other:
1. `supabase/migrations/008_completion.sql` (adds image/URL columns, review moderation + spam limit, public guides view, extra settings keys, storage folder rule). Safe to re-run.
2. `supabase/migrations/009_seed_existing_destinations.sql` (copies the 6 destinations that were typed into `destinations.html` into the database so they can be edited in the admin; it never overwrites existing rows).

`supabase/setup.sql` already contains 008 at the end, so a brand-new project needs only `schema.sql`, 002-007 and `setup.sql` (+ 009).
If any statement errors, stop and send me the exact message. Do not skip it.

## 2. Check Storage (Supabase -> Storage)
Bucket `moyenda-gallery` must exist and be **Public** (created by setup.sql; 5 MB limit; JPG/PNG/WebP/AVIF).

## 3. Admin account
Authentication -> Users -> the admin's user id must have a row in `public.admin_users` with role `owner` (or `editor`):
`insert into public.admin_users (user_id, role) values ('<USER-UUID>', 'owner');`

## 4. Upload the website files
Copy every file in this ZIP (keeping folders) into your GitHub repository, replacing the old ones, delete `assets/js/Admin v2.js` and `assets/js/analytics.sql` from the repo (removed duplicates), commit, push. New files: `assets/js/uploader.js`, `site.js`, `ai-local.js`, `supabase/migrations/008*.sql`, `009*.sql`, `docs/`.

## 5. Check the live site (about 10 minutes)
- Admin -> Destinations -> edit one, drop an image on "Card background image", Save, open the public Destinations page.
- Admin -> Reviews: submit a review from the home page, approve it in the admin.
- Admin -> Tour guides: add a guide, tick "Show on the public website".

## Settings in the repo
- `assets/js/app.js` holds the Supabase URL and the **publishable** key only (public by design). Never paste a `service_role` key anywhere.
- `assets/js/api-config.js`: `MOYENDA_API_ENABLED = false` keeps the chatbot in browser mode. Only set it to true if you host the `/api/ai-guide` function elsewhere.
- Add the real domain as canonical URL / sitemap entries once the final domain is chosen.
