import type { Post } from '../db';
import { Entry } from './feed';

/**
 * Permalink page. Same entry treatment as the feed, with the photo linking
 * through to the full-resolution original instead of back to itself.
 */
export const PostPage = ({ post, num }: { post: Post; num: number }) => (
  <main class="solo">
    <Entry post={post} num={num} linked={false} />
    <div class="pager">
      <a class="btn" href="/">
        Index
      </a>
      <a class="eyebrow" href={`/img/${post.image_key}`}>
        Full resolution
      </a>
    </div>
  </main>
);

export const NotFound = () => (
  <main>
    <div class="empty">
      <p class="eyebrow" style="margin-bottom:28px">
        Not found
      </p>
      <a class="btn" href="/">
        Index
      </a>
    </div>
  </main>
);
