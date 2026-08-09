import type { Post } from '../db';
import { fmtDate, fmtNum } from '../format';

interface EntryProps {
  post: Post;
  /** Lookbook number for this post. Oldest spot is 1. */
  num: number;
  /** A single-post page is already the permalink, so it doesn't link out. */
  linked?: boolean;
}

export const Entry = ({ post, num, linked = true }: EntryProps) => {
  const ratio = `${post.width}/${post.height}`;
  const img = (
    <img
      src={`/img/${post.thumb_key}`}
      width={post.width}
      height={post.height}
      alt={post.caption || 'Car spotted by Teddy'}
      loading="lazy"
      decoding="async"
    />
  );

  return (
    <article class="entry">
      <a
        class="frame"
        style={`aspect-ratio:${ratio}`}
        href={linked ? `/p/${post.id}` : `/img/${post.image_key}`}
      >
        {img}
      </a>
      {post.caption ? <p class="cap">{post.caption}</p> : null}
      <div class="sub">
        <span class="eyebrow">{fmtNum(num)}</span>
        <span class="eyebrow">{fmtDate(post.spot_date)}</span>
        {post.place ? <span class="eyebrow">{post.place}</span> : null}
      </div>
    </article>
  );
};

interface FeedProps {
  posts: Post[];
  /** Lookbook number of the first (newest) post on this page. */
  topNum: number;
  olderHref: string | null;
}

export const Feed = ({ posts, topNum, olderHref }: FeedProps) => {
  if (posts.length === 0) {
    return (
      <main>
        <div class="empty">
          <p class="eyebrow">No spots yet</p>
        </div>
      </main>
    );
  }

  return (
    <main>
      {posts.map((p, i) => (
        <Entry key={p.id} post={p} num={topNum - i} />
      ))}
      {olderHref ? (
        <div class="pager">
          <span class="eyebrow">Archive</span>
          <a class="btn" href={olderHref}>
            Older
          </a>
        </div>
      ) : null}
    </main>
  );
};
