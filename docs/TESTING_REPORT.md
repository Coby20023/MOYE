# Testing report

## What was actually run
Automated end-to-end tests in a real headless Chromium (Playwright) against the real site files served over HTTP, desktop 1280x900 and mobile 375x740.
**Important limitation:** this sandbox has no internet, so the Supabase service could not be reached. The tests ran against a **test-only stand-in for supabase-js** (`docs/test-harness/shim.js`) that emulates the table/auth/storage calls the site makes and a few row-level-security rules. Image uploads travelled as real authenticated XHR requests to a local interceptor that stored and served the bytes.

So these results prove the website code (admin UI, uploader, public rendering, chatbot, validation) works end to end. They do **not** prove your live Supabase project accepts the SQL or enforces the real policies. That needs the live check in docs/DEPLOYMENT.md step 5.

Result: **86/86 checks passed** (last full run; one earlier run found and led to fixing the single-image replace bug, the stale post-save navigation bug and the mobile sidebar bug, and the chatbot follow-up/availability bugs).

| Result | Check |
|---|---|
| PASS | T1 no broken internal href/src in any page |
| PASS | T1 404.html loads 200 w/o JS errors |
| PASS | T1 about.html loads 200 w/o JS errors |
| PASS | T1 accommodation.html loads 200 w/o JS errors |
| PASS | T1 activities.html loads 200 w/o JS errors |
| PASS | T1 admin.html loads 200 w/o JS errors |
| PASS | T1 article.html loads 200 w/o JS errors |
| PASS | T1 blog.html loads 200 w/o JS errors |
| PASS | T1 contact.html loads 200 w/o JS errors |
| PASS | T1 destinations.html loads 200 w/o JS errors |
| PASS | T1 gallery.html loads 200 w/o JS errors |
| PASS | T1 game-drive.html loads 200 w/o JS errors |
| PASS | T1 hiking.html loads 200 w/o JS errors |
| PASS | T1 index.html loads 200 w/o JS errors |
| PASS | T1 instagram.html loads 200 w/o JS errors |
| PASS | T1 lake-malawi.html loads 200 w/o JS errors |
| PASS | T1 package-detail.html loads 200 w/o JS errors |
| PASS | T1 packages.html loads 200 w/o JS errors |
| PASS | T1 privacy.html loads 200 w/o JS errors |
| PASS | T1 terms.html loads 200 w/o JS errors |
| PASS | T1 custom 404 page served for unknown URL |
| PASS | T4a public destinations load from database (published only) |
| PASS | T10a anonymous visitor sees login, not the dashboard |
| PASS | T10b wrong password rejected |
| PASS | T10c admin signs in and sees dashboard |
| PASS | T10d (emulated RLS) anonymous cannot read bookings or modify records |
| PASS | T4b admin list shows destinations with thumbnails |
| PASS | T2a destination editor has 3 separate upload areas (card, featured, more images) |
| PASS | T3a existing legacy card image previewed as 'Saved' |
| PASS | T2b dropped image shows preview badge 'New' before saving |
| PASS | T2c non-image rejected with message |
| PASS | T2d >5MB rejected with message |
| PASS | T2e upload stored in Storage via authenticated request |
| PASS | T3b card_image_url saved as https Storage URL in database |
| PASS | T3c legacy image_path untouched (no lost data) |
| PASS | T3d public card now shows the newly uploaded image (loads, non-broken) |
| PASS | T3e edited summary visible publicly |
| PASS | T2f multiple images accepted in multi-upload area |
| PASS | T4c new destination appears publicly without code changes |
| PASS | T4d destination detail dialog shows description + extra images |
| PASS | T4e dialog closes with Escape |
| PASS | T5 edited name/location persist after refresh |
| PASS | T4f unpublish hides destination publicly |
| PASS | T4g reorder moves destination up |
| PASS | T4h delete removes destination |
| PASS | T6a package appears publicly with price, activities and destination |
| PASS | T6b package image is the uploaded one |
| PASS | T6c edit saved; hidden price is not shown publicly |
| PASS | T7a public guide shows bio, photo, specialisations |
| PASS | T7b guide's private phone is NOT exposed publicly |
| PASS | T7c guide edit appears publicly |
| PASS | T2g gallery bulk upload creates one record per image |
| PASS | T2h gallery shows uploaded images |
| PASS | T4i booking destination list built from database |
| PASS | T8a booking submitted by visitor stored |
| PASS | T8b admin sees booking with customer + destination |
| PASS | T8c admin confirms booking |
| PASS | T8d booking search filters rows |
| PASS | T9a empty review blocked with validation messages |
| PASS | T9b review submit shows confirmation |
| PASS | T9c pending review NOT public |
| PASS | T9d admin sees pending review with stats |
| PASS | T9e approved review public with name, stars, date, featured |
| PASS | T9f (emulated RLS) visitor cannot self-approve a review |
| PASS | S1 settings applied publicly (footer text, instagram link, logo) |
| PASS | S2 non-https social link rejected |
| PASS | B1 background image uploaded and saved as https URL in site_settings |
| PASS | B2 public page applies uploaded background |
| PASS | D1 overview shows destinations, packages, guides, reviews, average rating |
| PASS | T12a destination question answered from data |
| PASS | T12b follow-up resolves topic; no invented price |
| PASS | T12c prices only from published price text |
| PASS | T12d booking guidance + contact |
| PASS | T12e activity answer |
| PASS | T12f FAQ answer |
| PASS | T12g unknown question handled honestly (no fabrication) |
| PASS | T12h availability never invented |
| PASS | T11 index.html no horizontal scroll at 375px |
| PASS | T11 destinations.html no horizontal scroll at 375px |
| PASS | T11 packages.html no horizontal scroll at 375px |
| PASS | T11 about.html no horizontal scroll at 375px |
| PASS | T11 contact.html no horizontal scroll at 375px |
| PASS | T11 gallery.html no horizontal scroll at 375px |
| PASS | T11 activities.html no horizontal scroll at 375px |
| PASS | T11 blog.html no horizontal scroll at 375px |
| PASS | T11 admin destination editor + uploader usable at 375px (fits, tappable) |

## Not tested (cannot be done here)
- Real Supabase: running the SQL migrations, real RLS/storage policy enforcement, real Auth, real review spam throttle (IP header), real public view permissions.
- Real phones/tablets and Safari/Firefox (only Chromium at two viewport sizes).
- Tablet-size layout was not separately tested.
- Lighthouse/performance scores were not measured.
- The server-side AI route (`/api/ai-guide`) was not tested; it is disabled on static hosting.
- Every admin module outside this brief (payments, vehicles, calendar, staff, analytics, blog, FAQ) was only checked for loading without JavaScript errors where covered above, not functionally.
