import { Hono } from 'hono';
import type { Context, Next } from 'hono';

import { verifyAccessJwt } from './access';
import {
  countPosts,
  decodeCursor,
  deletePost,
  encodeCursor,
  getPost,
  insertPost,
  listPosts,
  rankOf,
  updatePost,
} from './db';
import { todayUtc } from './format';
import { Footer, Layout } from './views/layout';
import { Feed } from './views/feed';
import { NotFound, PostPage } from './views/post';
import { Admin } from './views/admin';

interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  /** e.g. "jakewalker.cloudflareaccess.com". Unset locally. */
  ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's Audience (AUD) tag. Unset locally. */
  ACCESS_AUD?: string;
  /**
   * Opens /admin without Access. Set only in .dev.vars, which wrangler uses
   * for `dev` and never uploads on `deploy` — so a real deployment cannot
   * pick this up even by accident.
   */
  DEV_OPEN_ADMIN?: string;
}

type AppEnv = { Bindings: Env; Variables: { email: string } };

const app = new Hono<AppEnv>();

const PAGE_SIZE = 20;
const ADMIN_PAGE_SIZE = 24;
const MAX_CAPTION = 280;
const MAX_PLACE = 120;
/** Generous ceilings — the browser already downscales before uploading. */
const MAX_FULL_BYTES = 12 * 1024 * 1024;
const MAX_FEED_BYTES = 4 * 1024 * 1024;

const originOf = (c: Context) => new URL(c.req.url).origin;
const feedHref = (base: string, cursor: string) =>
  `${base}?before=${encodeURIComponent(cursor)}`;

/* ------------------------------------------------------------------ *
 * Public
 * ------------------------------------------------------------------ */

app.get('/', async (c) => {
  const cursor = decodeCursor(c.req.query('before'));
  const [{ posts, hasMore }, total] = await Promise.all([
    listPosts(c.env.DB, PAGE_SIZE, cursor),
    countPosts(c.env.DB),
  ]);

  // Entries are numbered oldest-first, so the newest post on this page is
  // (total - how many are newer than it). Page one needs no extra query.
  const newer = cursor && posts.length ? await rankOf(c.env.DB, posts[0]) : 0;

  return c.html(
    <Layout
      title="TEDDYSPOTS"
      description="Cars spotted by Teddy."
      canonical={`${originOf(c)}/`}
      ogImage={posts.length ? `${originOf(c)}/img/${posts[0].thumb_key}` : undefined}
      headerNote="Car spotting"
    >
      <Feed
        posts={posts}
        topNum={total - newer}
        olderHref={
          hasMore ? feedHref('/', encodeCursor(posts[posts.length - 1])) : null
        }
      />
      <Footer count={total} />
    </Layout>,
  );
});

app.get('/p/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const post = Number.isSafeInteger(id) ? await getPost(c.env.DB, id) : null;
  if (!post) return notFound(c);

  const [total, newer] = await Promise.all([
    countPosts(c.env.DB),
    rankOf(c.env.DB, post),
  ]);

  return c.html(
    <Layout
      title={post.caption ? `${post.caption} — TEDDYSPOTS` : 'TEDDYSPOTS'}
      description={post.caption || 'Spotted by Teddy.'}
      canonical={`${originOf(c)}/p/${post.id}`}
      ogImage={`${originOf(c)}/img/${post.thumb_key}`}
      headerNote="Car spotting"
    >
      <PostPage post={post} num={total - newer} />
      <Footer />
    </Layout>,
  );
});

/**
 * R2 image passthrough. Keys embed a random uuid and objects are never
 * rewritten, so responses are safely immutable for a year.
 */
app.get('/img/*', async (c) => {
  let key: string;
  try {
    key = decodeURIComponent(new URL(c.req.url).pathname.slice('/img/'.length));
  } catch {
    return c.notFound();
  }
  if (!key || key.startsWith('/') || key.includes('..')) return c.notFound();

  const obj = await c.env.PHOTOS.get(key, { onlyIf: c.req.raw.headers });
  if (!obj) return c.notFound();

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000, immutable');

  // A conditional hit comes back without a body.
  const body = (obj as R2ObjectBody).body;
  return body ? new Response(body, { headers }) : new Response(null, { status: 304, headers });
});

app.get('/robots.txt', (c) =>
  c.text(`User-agent: *\nDisallow: /admin\nAllow: /\nSitemap: ${originOf(c)}/\n`),
);

/* ------------------------------------------------------------------ *
 * Admin — Cloudflare Access in front, JWT re-checked here
 * ------------------------------------------------------------------ */

async function requireAccess(c: Context<AppEnv>, next: Next) {
  const { ACCESS_TEAM_DOMAIN, ACCESS_AUD } = c.env;

  if (!ACCESS_TEAM_DOMAIN || !ACCESS_AUD) {
    // Unconfigured. `wrangler dev` opts in via .dev.vars; anywhere else this
    // means the Access app is missing, and failing closed beats publishing an
    // open upload endpoint.
    if (c.env.DEV_OPEN_ADMIN === '1') return next();
    return c.text('Admin is not configured.', 503);
  }

  const email = await verifyAccessJwt(
    c.req.header('Cf-Access-Jwt-Assertion'),
    ACCESS_TEAM_DOMAIN,
    ACCESS_AUD,
  );
  if (!email) return c.text('Forbidden.', 403);

  c.set('email', email);
  return next();
}

/**
 * Access session cookies ride along on cross-site form posts, so state-changing
 * requests also have to prove they came from this origin.
 */
function requireSameOrigin(c: Context, next: Next) {
  const origin = c.req.header('Origin');
  if (!origin) return c.text('Missing Origin.', 403);
  try {
    if (new URL(origin).host !== new URL(c.req.url).host) {
      return c.text('Bad Origin.', 403);
    }
  } catch {
    return c.text('Bad Origin.', 403);
  }
  return next();
}

app.use('/admin', requireAccess);
app.use('/admin/*', requireAccess);
app.post('/admin/*', requireSameOrigin);

app.get('/admin', async (c) => {
  const cursor = decodeCursor(c.req.query('before'));
  const [{ posts, hasMore }, total] = await Promise.all([
    listPosts(c.env.DB, ADMIN_PAGE_SIZE, cursor),
    countPosts(c.env.DB),
  ]);
  const newer = cursor && posts.length ? await rankOf(c.env.DB, posts[0]) : 0;

  return c.html(
    <Layout title="Admin — TEDDYSPOTS" headerNote={c.get('email') ?? 'Local'}>
      <Admin
        posts={posts}
        topNum={total - newer}
        olderHref={
          hasMore ? feedHref('/admin', encodeCursor(posts[posts.length - 1])) : null
        }
      />
      <Footer count={total} />
    </Layout>,
  );
});

app.post('/admin/upload', async (c) => {
  const form = await c.req.formData();

  const full = form.get('full');
  const feed = form.get('feed');
  if (!(full instanceof File) || !(feed instanceof File)) {
    return c.text('Both image sizes are required.', 400);
  }
  if (full.size === 0 || feed.size === 0) return c.text('Empty image.', 400);
  if (full.size > MAX_FULL_BYTES || feed.size > MAX_FEED_BYTES) {
    return c.text('Image too large.', 413);
  }

  const width = Number(form.get('width'));
  const height = Number(form.get('height'));
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 20000 ||
    height > 20000
  ) {
    return c.text('Bad image dimensions.', 400);
  }

  const caption = String(form.get('caption') ?? '')
    .trim()
    .slice(0, MAX_CAPTION);

  const spotDate = resolveSpotDate(String(form.get('date') ?? ''));
  if (!spotDate) return c.text('Bad date.', 400);

  const place = await placeFor(form.get('lat'), form.get('lon'));

  const id = crypto.randomUUID();
  const prefix = spotDate.slice(0, 7).replace('-', '/'); // 2026/08
  const imageKey = `${prefix}/${id}.jpg`;
  const thumbKey = `${prefix}/${id}_t.jpg`;
  const meta = { httpMetadata: { contentType: 'image/jpeg' } };

  await Promise.all([
    c.env.PHOTOS.put(imageKey, full.stream(), meta),
    c.env.PHOTOS.put(thumbKey, feed.stream(), meta),
  ]);

  try {
    await insertPost(c.env.DB, {
      caption,
      image_key: imageKey,
      thumb_key: thumbKey,
      width,
      height,
      spot_date: spotDate,
      place,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    // Don't leave orphaned objects in the bucket paying rent forever.
    await Promise.allSettled([
      c.env.PHOTOS.delete(imageKey),
      c.env.PHOTOS.delete(thumbKey),
    ]);
    throw err;
  }

  return c.text('ok');
});

app.post('/admin/post/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isSafeInteger(id)) return c.text('Bad id.', 400);

  const form = await c.req.formData();
  const caption = String(form.get('caption') ?? '')
    .trim()
    .slice(0, MAX_CAPTION);
  const place = String(form.get('place') ?? '')
    .trim()
    .slice(0, MAX_PLACE);

  await updatePost(c.env.DB, id, caption, place);
  return c.redirect('/admin', 303);
});

app.post('/admin/post/:id/delete', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isSafeInteger(id)) return c.text('Bad id.', 400);

  const post = await getPost(c.env.DB, id);
  if (post) {
    await deletePost(c.env.DB, id);
    await Promise.allSettled([
      c.env.PHOTOS.delete(post.image_key),
      c.env.PHOTOS.delete(post.thumb_key),
    ]);
  }
  return c.redirect('/admin', 303);
});

/* ------------------------------------------------------------------ */

function notFound(c: Context<AppEnv>) {
  return c.html(
    <Layout title="Not found — TEDDYSPOTS">
      <NotFound />
      <Footer />
    </Layout>,
    404,
  );
}

/**
 * Turns a photo's EXIF coordinates into a coarse place name, e.g.
 * 'Boston, Massachusetts'.
 *
 * The coordinates arrive already rounded to ~1km by the browser, are used only
 * for this lookup, and are never stored — only the returned string is. Any
 * failure (no coords, geocoder down, bad response) yields '', which simply
 * means the entry shows no location. A photo must never fail to publish
 * because a third-party API had a bad day.
 */
async function placeFor(latRaw: File | string | null, lonRaw: File | string | null) {
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (
    latRaw === null ||
    lonRaw === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    return '';
  }

  try {
    const url =
      `https://api-bdc.net/data/reverse-geocode-client` +
      `?latitude=${lat}&longitude=${lon}&localityLanguage=en`;
    // Coarse coords repeat often (same street, same town), so let the edge
    // cache absorb them for a day.
    const res = await fetch(url, { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (!res.ok) return '';

    const d = (await res.json()) as Record<string, string>;
    const parts = [d.city || d.locality, d.principalSubdivision];
    // Spelling out "United States of America" on every entry is noise at home;
    // abroad the country is the interesting part.
    if (d.countryCode && d.countryCode !== 'US') parts.push(d.countryName);

    return parts.filter(Boolean).join(', ').slice(0, MAX_PLACE);
  } catch {
    return '';
  }
}

/**
 * Validates the admin's chosen calendar date. Stored and displayed verbatim —
 * no timezone conversion, which is what keeps the shown date equal to the
 * picked date. Falls back to UTC today only if the field is missing.
 */
function resolveSpotDate(date: string): string | null {
  if (!date) return todayUtc();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  // Rejects things like 2026-02-31 that match the shape but aren't real days.
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date
    ? date
    : null;
}

app.notFound(notFound);

export default app;
