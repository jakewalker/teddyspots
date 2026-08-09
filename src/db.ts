/**
 * Every SQL statement in the app lives here, as portable SQLite.
 * Routes never build SQL inline.
 */

export interface Post {
  id: number;
  caption: string;
  image_key: string;
  thumb_key: string;
  width: number;
  height: number;
  /** Calendar date, 'YYYY-MM-DD'. Displayed verbatim — see migrations. */
  spot_date: string;
  /** Coarse capture location, e.g. 'Boston, Massachusetts'. '' when unknown. */
  place: string;
  created_at: string;
}

/** Opaque feed cursor. Encodes the (spot_date, id) tuple of the last row seen. */
export interface Cursor {
  date: string;
  id: number;
}

export function encodeCursor(p: Post): string {
  return `${p.spot_date}_${p.id}`;
}

export function decodeCursor(raw: string | undefined): Cursor | null {
  if (!raw) return null;
  const at = raw.lastIndexOf('_');
  if (at < 1) return null;
  const date = raw.slice(0, at);
  const id = Number(raw.slice(at + 1));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return { date, id };
}

/**
 * One page of the feed, newest first. Sorts on spot_date (not id) so a
 * backdated post lands in the right place in the journal, with id breaking
 * ties between spots from the same day.
 *
 * Fetches `limit + 1` rows so the caller can tell whether an older page
 * exists without a second COUNT query.
 */
export async function listPosts(
  db: D1Database,
  limit: number,
  cursor: Cursor | null,
): Promise<{ posts: Post[]; hasMore: boolean }> {
  const stmt = cursor
    ? db
        .prepare(
          `SELECT * FROM posts
            WHERE spot_date < ?1 OR (spot_date = ?1 AND id < ?2)
            ORDER BY spot_date DESC, id DESC
            LIMIT ?3`,
        )
        .bind(cursor.date, cursor.id, limit + 1)
    : db
        .prepare(
          `SELECT * FROM posts
            ORDER BY spot_date DESC, id DESC
            LIMIT ?1`,
        )
        .bind(limit + 1);

  const { results } = await stmt.all<Post>();
  return { posts: results.slice(0, limit), hasMore: results.length > limit };
}

export async function getPost(db: D1Database, id: number): Promise<Post | null> {
  return db.prepare(`SELECT * FROM posts WHERE id = ?1`).bind(id).first<Post>();
}

export async function countPosts(db: D1Database): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM posts`).first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * How many posts are newer than this one. Used to give each entry its
 * lookbook number, counting down from the newest.
 */
export async function rankOf(db: D1Database, p: Post): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM posts
        WHERE spot_date > ?1 OR (spot_date = ?1 AND id > ?2)`,
    )
    .bind(p.spot_date, p.id)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function insertPost(db: D1Database, p: Omit<Post, 'id'>): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO posts
         (caption, image_key, thumb_key, width, height, spot_date, place, created_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
        RETURNING id`,
    )
    .bind(
      p.caption,
      p.image_key,
      p.thumb_key,
      p.width,
      p.height,
      p.spot_date,
      p.place,
      p.created_at,
    )
    .first<{ id: number }>();
  return row!.id;
}

export async function updatePost(
  db: D1Database,
  id: number,
  caption: string,
  place: string,
): Promise<void> {
  await db
    .prepare(`UPDATE posts SET caption = ?2, place = ?3 WHERE id = ?1`)
    .bind(id, caption, place)
    .run();
}

export async function deletePost(db: D1Database, id: number): Promise<void> {
  await db.prepare(`DELETE FROM posts WHERE id = ?1`).bind(id).run();
}
