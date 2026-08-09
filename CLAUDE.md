# Teddyspots

A car-spotting photo journal for Teddy. Cloudflare Workers + D1 + R2 + Hono,
server-rendered with `hono/jsx`. See README.md for setup and deploy.

## Commands

- `npm run dev` — worker + local D1 + local R2 on :8788
- `npm run check` — tsc
- `npm run db:migrate:local` / `db:migrate:remote`

## Structure & rules

- No client framework and no build step beyond wrangler's esbuild. Pages are
  server-rendered; the only browser JS is `src/admin-client.ts`, inlined into
  `/admin`. Keep it that way unless there's a real reason — the whole point is
  that a photo feed doesn't need a bundle.
- `src/styles.ts` is the entire stylesheet, inlined into every page.
- All SQL lives in `src/db.ts` as portable SQLite. Routes never build SQL inline.
- `src/format.ts` is PURE (no I/O, no bindings).

## Dates: the one real trap

`posts.spot_date` is a **calendar date** (`YYYY-MM-DD`), not an instant. It is
stored and displayed verbatim, with no timezone conversion anywhere — that is
deliberate, and reverting it will reintroduce a real bug.

The original version stored the picked date combined with the current UTC
time-of-day and rendered it in a configured timezone. Every date displayed a day
early whenever the two straddled midnight UTC. Formatting goes through
`fmtDate()`, which parses the string with a regex rather than `new Date()`,
because parsing to an instant and formatting back is exactly the round-trip that
shifts the day.

`created_at` is the upload instant and is only a tiebreaker for same-day posts.
The feed sorts on `(spot_date DESC, id DESC)`; the paging cursor encodes that
same tuple.

## Auth

`/admin` sits behind Cloudflare Access, and `src/access.ts` independently
verifies the `Cf-Access-Jwt-Assertion` JWT on every admin request. If
`ACCESS_TEAM_DOMAIN`/`ACCESS_AUD` are unset the admin routes return 503 — they
fail closed, so a misconfigured or deleted Access app can't silently expose the
upload endpoint. Local dev opts out via `DEV_OPEN_ADMIN=1` in `.dev.vars`, which
wrangler never uploads.

Admin POSTs also require a same-origin `Origin` header, because Access session
cookies would otherwise ride along on a cross-site form post.

## Images

The browser resizes photos before upload (`src/admin-client.ts`): a 2000px
original and a 1000px feed image, both JPEG, with EXIF orientation applied via
`createImageBitmap(..., {imageOrientation:'from-image'})`. Drop that option and
phone photos upload sideways.

R2 keys embed a random uuid and objects are never rewritten, so `/img/*` serves
them `immutable` for a year. Post dimensions in D1 are the *feed* image's, used
for `aspect-ratio` boxes so the feed doesn't reflow as photos load.

`addFiles()` snapshots the FileList into an array before its first `await`.
`input.files` is live and the change handler clears `input.value` immediately,
so iterating the original silently drops every file after the first.

## EXIF date and location

Canvas re-encoding strips metadata, so `readExif()` reads the original file's
head before resizing. It's a small hand-rolled TIFF/IFD walker (four tags:
DateTimeOriginal, and the GPS lat/lon pairs) — deliberately not a dependency.
It handles both byte orders; iPhones write big-endian, so don't assume little.

A photo's own capture date beats the upload date and prefills the date field.

**Location is deliberately coarse, and this is a privacy decision, not an
oversight.** The browser rounds coordinates to 2dp (~1km) before they leave the
device; the Worker uses them for exactly one reverse-geocode lookup and then
discards them. Only the resulting `'Boston, Massachusetts'` string is stored or
served. Never persist raw coordinates — this is a child's photo feed, and the
precise coordinates of where they take pictures should not be public data.

Geocoding failures are non-fatal by design: `placeFor()` returns `''` on any
error so a third-party outage can never block publishing. The country is
omitted for US photos because the API returns the unusable
`'United States of America (the)'`.

## Design

Teddy's brief was "extremely luxury, like Kith or Supreme". That means severe
minimalism: monochrome, no border radius, no shadows, no gradients, hairline
rules, Helvetica-family type. Small uppercase wide-tracked meta (`.eyebrow`) is
the recurring device, and entries are numbered like a lookbook (oldest is 001,
so a post's number never changes). The photos are the only colour on the page —
keep it that way.
