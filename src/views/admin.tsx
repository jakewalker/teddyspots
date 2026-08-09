import type { Post } from '../db';
import { fmtDate, fmtNum } from '../format';
import { ADMIN_JS } from '../admin-client';

interface AdminProps {
  posts: Post[];
  /** Lookbook number of the first (newest) post listed. */
  topNum: number;
  olderHref: string | null;
}

export const Admin = ({ posts, topNum, olderHref }: AdminProps) => (
  <main class="adm">
    <section class="adm-sec">
      <h2>New spots</h2>

      <div class="drop" id="drop">
        <span class="eyebrow">Drop photos here, or tap to choose</span>
        <input id="files" type="file" accept="image/*" multiple />
      </div>

      <div id="staged" />

      <div class="row-actions" style="margin-top:24px">
        <button type="button" class="btn" id="publish" disabled>
          Publish
        </button>
      </div>
      <p class="status eyebrow" id="status" />
    </section>

    <section class="adm-sec">
      <h2>Published</h2>

      {posts.length === 0 ? (
        <p class="eyebrow">Nothing published yet</p>
      ) : (
        posts.map((p, i) => (
          <div class="row" key={p.id}>
            <img class="row-thumb" src={`/img/${p.thumb_key}`} alt="" loading="lazy" />
            <div class="row-body">
              <div class="sub" style="margin:0 0 10px">
                <span class="eyebrow">{fmtNum(topNum - i)}</span>
                <span class="eyebrow">{fmtDate(p.spot_date)}</span>
              </div>

              <form method="post" action={`/admin/post/${p.id}`}>
                <textarea name="caption" rows={2} placeholder="No caption">
                  {p.caption}
                </textarea>
                <input
                  type="text"
                  name="place"
                  value={p.place}
                  placeholder="No location"
                  style="margin-top:8px"
                />
                <div class="row-actions">
                  <button type="submit" class="btn btn-sm">
                    Save
                  </button>
                  <a class="eyebrow" href={`/p/${p.id}`}>
                    View
                  </a>
                </div>
              </form>

              <form
                method="post"
                action={`/admin/post/${p.id}/delete`}
                data-confirm="Delete this spot for good? This cannot be undone."
                style="margin-top:8px"
              >
                <button type="submit" class="btn btn-sm">
                  Delete
                </button>
              </form>
            </div>
          </div>
        ))
      )}

      {olderHref ? (
        <div class="pager">
          <span class="eyebrow">Archive</span>
          <a class="btn" href={olderHref}>
            Older
          </a>
        </div>
      ) : null}
    </section>

    <script dangerouslySetInnerHTML={{ __html: ADMIN_JS }} />
  </main>
);
