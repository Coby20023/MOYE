# Remaining issues and what is needed

1. **SQL not executed against your Supabase.** 008/009 were written carefully but only reviewed, not run. Run them (DEPLOYMENT.md) and send any error text. Real RLS behaviour (anon cannot read bookings, cannot self-approve reviews, review throttle) must be confirmed live.
2. **Chatbot is rule-based, not a language model.** A real AI model needs a private API key on a server; GitHub Pages has none. Options: keep this mode, or host the existing `netlify/functions` AI route elsewhere and set `MOYENDA_API_BASE` and `MOYENDA_API_ENABLED = true`. Its answers are only as good as the packages, activities and FAQ you publish.
3. **Real prices/availability:** none are invented. Packages without published price text show "on request". Add packages, prices and FAQ answers in the admin.
4. **Orphaned images:** replacing an image keeps the old file in Storage (so nothing is lost by accident). Deleting a record removes its files; replaced files can be cleaned manually in Supabase Storage.
5. **Spam protection** is a honeypot, time trap, one-per-minute browser limit and a server-side 3-per-hour per-IP limit. It is not a CAPTCHA; add Cloudflare Turnstile if abuse appears.
6. **Visitor counts** (existing feature) need `track.js` to be included on pages; it was not touched or verified here.
7. **Canonical URLs / sitemap** need your final domain.
8. **Website colours:** only the accent colour setting is supported; the rest of the palette is CSS.
9. **Tablet layouts and other browsers** not tested.
10. Old hard-coded destination cards remain in `destinations.html` as an offline fallback only.
