# teddyspots.com

A photo journal of cars Teddy spots. One photo, one line of commentary, newest
first. No comments, no accounts, no feeds to manage.

Runs entirely on Cloudflare: a Worker renders the HTML, D1 stores the post
metadata, R2 stores the photos, and Cloudflare Access guards the admin page.

## Local development

```sh
npm install
npm run db:migrate:local     # create the local D1 schema
npm run dev                  # http://localhost:8788
```

`.dev.vars` sets `DEV_OPEN_ADMIN=1`, which opens `/admin` locally without
Cloudflare Access. Wrangler never uploads `.dev.vars`, so a real deployment
cannot inherit it.

- `npm run check` — typecheck
- `npm run deploy` — deploy to Cloudflare

## First-time Cloudflare setup

Run once, in order. Everything after step 1 needs `wrangler login` to have
succeeded.

**1. Authenticate.**

```sh
npx wrangler login
```

**2. Create the database and bucket.**

```sh
npx wrangler d1 create teddyspots
npx wrangler r2 bucket create teddyspots-photos
```

Copy the `database_id` that `d1 create` prints into `wrangler.jsonc`, replacing
`PLACEHOLDER_SET_BY_SETUP`.

**3. Create the remote schema.**

```sh
npm run db:migrate:remote
```

**4. Clear the old Instagram redirect.**

`teddyspots.com` currently redirects to Instagram. Until that rule is gone it
will keep firing *before* the Worker, so the site will look unchanged no matter
what is deployed. In the Cloudflare dashboard, under the `teddyspots.com` zone,
delete the redirect wherever it lives — **Rules → Redirect Rules**, **Bulk
Redirects**, or a legacy **Page Rule**. Also delete any existing `A`/`AAAA`/
`CNAME` record for `teddyspots.com` or `www`, which would otherwise collide with
the custom domain wrangler provisions.

**5. Deploy.**

```sh
npm run deploy
```

This provisions the DNS records and certificates for `teddyspots.com` and
`www.teddyspots.com`.

The apex can take several minutes longer than `www` to start resolving — long
enough to look broken. Check with `dig +short A teddyspots.com
@sage.ns.cloudflare.com` rather than `curl`: once a lookup has failed, the local
resolver negative-caches it for up to 30 minutes (the zone's SOA minimum), so
`curl` keeps failing instantly well after the record is live. Don't tear the
custom domain down and rebuild it — that just restarts the wait.

**6. Lock down the admin page.**

At this point `/admin` returns **503 Admin is not configured** — deliberately.
It fails closed until Access is wired up, so there is never a window where the
upload endpoint is publicly reachable.

In the Cloudflare dashboard → **Zero Trust → Access → Applications**:

- Add a **self-hosted** application.
- Application domain: `teddyspots.com`, path `admin`.
- Policy: **Allow**, with an **Emails** rule listing whoever should be able to
  post.
- After saving, open the application's **Overview** tab and copy the
  **Application Audience (AUD) Tag**.

Then set both values in `wrangler.jsonc` and redeploy:

```jsonc
"ACCESS_TEAM_DOMAIN": "<your-team>.cloudflareaccess.com",
"ACCESS_AUD": "<the AUD tag>"
```

```sh
npm run deploy
```

Visiting `/admin` now prompts for an email one-time code. The Worker
independently verifies the Access JWT on every admin request, so the routes stay
shut even if the Access application is later changed or removed.

## How posting works

`/admin` takes photos by drag-and-drop or the phone camera roll. The browser
decodes each one, corrects its EXIF orientation, and encodes two JPEGs — a
2000px original and a 1000px feed image — before uploading. A 4 MB phone photo
arrives as a couple hundred KB.

Doing this in the browser means the Worker never runs an image codec and the
site needs no Cloudflare Images subscription.

Each photo's own EXIF data is read in the browser before resizing:

- **Date** — the capture date prefills the date field, so a photo posted days
  later still lands on the day it was actually taken. Editable, and it falls
  back to today when the photo has no date.
- **Location** — coordinates are rounded to about a kilometre *on the device*,
  sent once so the Worker can look up a place name, and then thrown away. Only
  the coarse result (`Boston, Massachusetts`) is stored or shown. The precise
  coordinates of a child's photos are never written down anywhere.

The admin shows what it found for each photo, so nothing is a surprise. Photos
without EXIF simply get today's date and no location. Both the caption and the
location can be edited — or cleared — from `/admin` afterwards, and deleting a
post removes its R2 objects too.

## Costs

Comfortably inside Cloudflare's free tiers: Workers 100k requests/day, D1 5 GB,
R2 10 GB storage with no egress fees, Access free for up to 50 users. At roughly
400 KB per spot, 10 GB is about 25,000 photos.
