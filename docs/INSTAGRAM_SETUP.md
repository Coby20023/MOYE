# Instagram connection and sync

The Instagram connection is managed from **Admin → Instagram**. No App Secret,
access token, service-role key, or other private key is committed to this
repository or configured as a function secret. The admin encrypts the App Secret
and short-lived token in the browser to a one-time public key; the corresponding
private key and the long-lived credentials are held only in service-role-only
database tables. The encrypted request body does not contain either credential
in plaintext.

## Deploy once

From the repository root, authenticate the Supabase CLI and link this project:

```sh
supabase login
supabase link --project-ref yuiigxjblkzbvdyiuzbr
supabase db push
supabase functions deploy instagram-connect --project-ref yuiigxjblkzbvdyiuzbr
supabase functions deploy instagram-sync --project-ref yuiigxjblkzbvdyiuzbr
```

`supabase db push` applies migration `010_admin_content_instagram.sql`. It
enables `pg_cron` and `pg_net` and installs/replaces the named 30-minute
schedule. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY` to Edge Functions automatically; do not copy any of
these keys into the repository or the admin page.

If applying the migration through the Supabase SQL Editor instead, the schedule
is installed by the migration. To inspect it:

```sql
select jobname, schedule, command
from cron.job
where jobname = 'moyenda-instagram-sync';
```

The migration's idempotent schedule setup, if you need to re-create the job, is:

```sql
do $$
declare existing_job record;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'moyenda-instagram-sync'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;
  perform cron.schedule(
    'moyenda-instagram-sync',
    '*/30 * * * *',
    'select public.invoke_instagram_sync();'
  );
end;
$$;
```

## One-time Meta setup

1. Open [Meta for Developers](https://developers.facebook.com/apps/) and create
   or select a Meta app. Add the Instagram product/API use case and note its App
   ID and App Secret.
2. Convert the Instagram account to a **Business** or **Creator** account.
   Link that professional account to a Facebook Page that you administer.
3. Open [Graph API Explorer](https://developers.facebook.com/tools/explorer/),
   select your app, and generate a short-lived **User Access Token** with
   `instagram_basic`, `pages_show_list`, and `pages_read_engagement`. Add
   `instagram_manage_insights` only if you later enable insights features.
4. Sign in to the Moyenda admin page as an owner or editor. Choose **Instagram**,
   enter the App ID, App Secret, and short-lived token, then select **Connect
   Instagram**. The server exchanges the token, finds the linked account,
   securely stores the credentials, and immediately imports the latest posts.
5. Check the account, sync time, post count, and token expiry in the status
   panel. Use **Sync now** for a manual refresh and **Refresh token** before
   expiry. **Disconnect** deletes stored credentials and cached Instagram posts.

The App Secret and short-lived token are present only transiently in the form
and browser memory while being encrypted; they are not saved to browser storage
or sent in plaintext in the browser network request. Meta receives the
credentials only from the server-side Edge Function over HTTPS.

## Verification checklist

- Create a Story titled `A Walk Through Mulanje`, publish it, and confirm the
  generated slug saves and the story/cover appear on `blog.html`; open it from
  `article.html?slug=a-walk-through-mulanje`.
- Create a package with only a title, save it as a draft, then publish it.
  Confirm it appears on `packages.html` and its detail link opens. A blank price
  is displayed as **Price on request**.
- Connect using valid Meta test credentials and confirm the admin reports saved
  posts and `instagram.html` (and the homepage strip) shows images, captions, and
  Instagram links.
- Inspect the browser Network panel: the connect request must contain encrypted
  credential bytes, not the App Secret or short-lived token. Search the
  repository to confirm neither credential was added to a file.

Live Meta credentials and a deployed Supabase project are required to verify
token exchange, account discovery, cron execution, and real feed media. Those
live-provider steps cannot be tested with repository-only validation.
