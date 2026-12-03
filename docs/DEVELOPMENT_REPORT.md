# Development report - Moyenda Tour Guide

Architecture kept: static HTML/CSS/JS + existing Supabase integration. No framework, no redesign, no deletions of working features.

## Findings in the uploaded project (before changes)
| Area | Finding |
|---|---|
| Destinations page | Six destinations were typed into `destinations.html`; admin edits could never reach it. DB column `image_path` only accepted `assets/images/...` so uploaded images could not be stored. No location/category/card-vs-featured images. |
| Image upload | Only Gallery had a plain file input. Every other image field was a text box for a file path. No drag-and-drop, preview, progress or validation. |
| Rate Us | Contact-page form had no name field; no star UI; no ratings summary; DB policy allowed unlimited/oversized/unthrottled pending inserts and let the visitor attach booking/customer ids. |
| Tour guides | Admin-only table, nothing public; no photo/bio fields. |
| Chatbot | `ai-guide.js` was not included on any page, and it needs a server function that GitHub Pages cannot run. |
| Admin | Mobile sidebar stayed open after choosing a tab (backdrop blocked taps). `admin-extra.js` was loaded twice. Booking status "rejected" did not exist. No search/filter for bookings and inquiries; no review stats. |
| Repo hygiene | Stale duplicate `assets/js/Admin v2.js` (unused, space in name) and `assets/js/analytics.sql` (duplicate of migration 005). |

## What was implemented
- **supabase/migrations/008_completion.sql** (+ appended to `setup.sql`): new image URL columns (https-only CHECKs), destination location/category/tags/featured/card/featured/gallery images, package destination/activities/price visibility, guide photo/bio/public flag and a safe `public_tour_guides` view (private phone/email never exposed), review name/featured/limits, tightened public insert policy, 3-per-hour per-IP spam throttle, `review_stats()`, column-level public grants on reviews, booking status `rejected`, extra editable `site_settings` keys, storage upload folder rule.
- **supabase/migrations/009_seed_existing_destinations.sql**: moves your existing six destinations into the database.
- **assets/js/uploader.js** (new): drag-and-drop + click + keyboard, previews, replace/remove/undo, multi-upload, JPG/PNG/WebP/AVIF and 5 MB validation, real byte progress, error messages, client-side downscale of >2200 px photos, existing images are never deleted by replacing (only unlinked on save).
- **admin.js**: uploader used for destinations (3 independent areas: card background, featured, extra images), packages, guides (profile picture), gallery (bulk drop creates one item per image), activities, accommodation, page backgrounds, logo and homepage hero. Publish/unpublish toggle and up/down reordering; bookings and inquiries: search, status filter, Confirm/Reject/Cancel and Mark resolved; Reviews moderation tab (approve/reject/feature/delete, counts, averages); overview shows destinations, packages, guides, reviews, average rating; Business settings now manage contact, WhatsApp, social links, footer text, accent colour, logo, hero image, price visibility.
- **Public site**: `destinations.html` loads from Supabase (static copy shown only if the database cannot be reached; empty database shows a message); details dialog per destination; packages show uploaded image/destination/activities and honour per-package price hiding; guides section on About; Rate Us section (home + contact) with star picker, name, validation, honeypot, time trap, one-per-minute limit, approved-only list with average and count; booking-form destinations come from the database; settings (logo, social links, footer, WhatsApp, email, phone, accent) apply site-wide.
- **Chatbot**: now loaded on every page. Runs in the browser from published Supabase data (destinations, packages, activities, guides, approved FAQ, contact settings); remembers the last topic for follow-ups; prices only from published text and withheld when prices are hidden; never states availability; honest "I don't have that" with contact details. No AI key exists in the frontend.
- **Bug fixes**: mobile sidebar capture-phase fix, duplicate script load removed, stale post-save navigation could overwrite another tab (fixed), single-image replace bug found by testing (old image was kept instead of replaced) fixed, `currentTab` helper missing found by review/test.
- SEO: og tags on 404/privacy/terms/package-detail; admin `noindex`.

## Not changed on purpose
Visual identity, layout, existing pages, other admin modules (payments, vehicles, analytics, FAQ, staff), Netlify function files (unused on GitHub Pages).
