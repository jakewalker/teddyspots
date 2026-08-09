-- Posts are the whole data model: one photo, one optional line of commentary.
CREATE TABLE posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  caption    TEXT    NOT NULL DEFAULT '',
  -- R2 object keys. Content-addressed (random uuid), so both are immutable
  -- and can be served with a one-year cache header.
  image_key  TEXT    NOT NULL,
  thumb_key  TEXT    NOT NULL,
  -- Dimensions of the feed-sized image, used for aspect-ratio boxes so the
  -- page doesn't reflow as photos load.
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  -- The day the car was spotted, 'YYYY-MM-DD', as chosen in the admin. This
  -- is a calendar date, NOT an instant: it is stored and displayed verbatim,
  -- with no timezone conversion, so the date shown is always the date picked.
  -- The feed sorts on it, which is what makes backdating work.
  spot_date  TEXT    NOT NULL,
  -- Upload instant, ISO8601 UTC. Only breaks ties between same-day posts.
  created_at TEXT    NOT NULL
);

CREATE INDEX posts_feed ON posts (spot_date DESC, id DESC);
