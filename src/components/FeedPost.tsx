import Link from "next/link";
import type { FeedPost } from "@/lib/feed";
import { addFeedComment, deleteFeedComment, deletePost, reblogPost, togglePin } from "@/lib/feed-actions";
import { piecesOf, timeAgo } from "@/lib/feed-shared";
import { FeedLike } from "@/components/FeedLike";
import { SubmitButton } from "@/components/SubmitButton";
import { Avatar } from "@/components/FeedAvatar";

const FEED = "/dashboard/feed";

function Body({ text, large = false }: { text: string; large?: boolean }) {
  if (!text) return null;
  return (
    <p className={`whitespace-pre-line break-words ${large ? "text-[15px] leading-relaxed" : "text-sm leading-relaxed"}`}>
      {piecesOf(text).map((piece, index) =>
        piece.type === "tag" ? (
          <Link key={index} href={`${FEED}?tag=${encodeURIComponent(piece.value.slice(1).toLowerCase())}`} className="text-moss hover:underline">{piece.value}</Link>
        ) : piece.type === "mention" ? (
          <span key={index} className="font-medium text-ink">{piece.value}</span>
        ) : piece.type === "url" ? (
          <a key={index} href={piece.value} target="_blank" rel="noopener noreferrer nofollow" className="text-moss underline decoration-moss/30 underline-offset-2 hover:decoration-moss">{piece.value.replace(/^https?:\/\//, "").slice(0, 60)}</a>
        ) : (
          <span key={index}>{piece.value}</span>
        )
      )}
    </p>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The content of one post (also used for the original inside a reblog). */
function Content({ post, large }: { post: FeedPost; large?: boolean }) {
  return (
    <div className="space-y-3">
      {post.kind === "shipped" ? (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-lime/50 px-2.5 py-1 text-xs font-medium text-ink">
          <span aria-hidden>🚀</span> Shipped
        </p>
      ) : null}
      {post.image_url ? (
        <a href={post.image_url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl bg-ink/5">
          <img src={post.image_url} alt={post.body ? post.body.slice(0, 120) : `Photo from ${post.user_name}`} loading="lazy" className="max-h-[520px] w-full object-cover" />
        </a>
      ) : null}
      <Body text={post.body} large={large} />
      {post.link_url ? (
        <a href={post.link_url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-3 rounded-xl border border-ink/10 bg-paper/60 px-3 py-2.5 text-sm hover:border-ink/25">
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-ink/60">↗</span>
          <span className="min-w-0">
            <span className="block truncate font-medium">{hostOf(post.link_url)}</span>
            <span className="block truncate text-xs text-ink/50">{post.link_url}</span>
          </span>
        </a>
      ) : null}
      {post.task_id ? (
        <Link href={`/dashboard/tasks/${post.task_id}`} className="inline-flex items-center gap-1.5 text-xs text-ink/60 hover:text-ink">
          <span aria-hidden>☑</span> View the task
        </Link>
      ) : null}
    </div>
  );
}

export function FeedPostCard({
  post,
  me,
  moderate,
  full = false,
  next = FEED
}: {
  post: FeedPost;
  me: string;
  moderate: boolean;
  full?: boolean;
  next?: string;
}) {
  // Likes, reblogs and replies belong to the original when this is a reblog.
  const target = post.source || post;
  const comments = full ? target.comments : target.comments.slice(-2);
  const hidden = target.comments.length - comments.length;
  const mine = post.user_id === me;
  const tags = [...new Set([...post.tags, ...(post.source?.tags || [])])];
  const here = full ? `${FEED}/${post.id}` : next;

  return (
    <article id={`post-${post.id}`} className={`rounded-2xl border bg-white ${post.pinned ? "border-lime ring-1 ring-lime" : "border-ink/10"}`}>
      <header className="flex items-center gap-3 px-4 pt-4">
        <Avatar name={post.user_name} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm">
            <Link href={`${FEED}?author=${post.user_id || ""}`} className="font-medium hover:underline">{post.user_name || "Former teammate"}</Link>
            {post.reblog_of ? (
              <span className="text-ink/50">
                {" "}<span aria-hidden>⟲</span> reblogged{post.source ? <> <Link href={`${FEED}?author=${post.source.user_id || ""}`} className="text-ink/70 hover:underline">{post.source.user_name}</Link></> : " a deleted post"}
              </span>
            ) : null}
          </p>
          <p className="text-xs text-ink/45">
            <Link href={`${FEED}/${post.id}`} className="hover:underline"><time dateTime={post.created_at} title={new Date(post.created_at).toLocaleString()}>{timeAgo(post.created_at)}</time></Link>
            {post.pinned ? <span className="ml-1.5 rounded-full bg-lime/60 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-ink">Pinned</span> : null}
          </p>
        </div>
        {mine || moderate ? (
          <details className="relative">
            <summary className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full text-ink/50 hover:bg-ink/5 [&::-webkit-details-marker]:hidden" aria-label="Post options">⋯</summary>
            <div className="absolute right-0 z-10 mt-1 w-40 rounded-xl border border-ink/10 bg-white p-1 text-sm shadow-lift">
              {moderate ? (
                <form action={togglePin}>
                  <input type="hidden" name="id" value={post.id} />
                  <input type="hidden" name="next" value={here} />
                  <button className="w-full rounded-lg px-3 py-2 text-left hover:bg-ink/5">{post.pinned ? "Unpin" : "Pin to top"}</button>
                </form>
              ) : null}
              <form action={deletePost}>
                <input type="hidden" name="id" value={post.id} />
                <button className="w-full rounded-lg px-3 py-2 text-left text-red-800 hover:bg-red-50">Delete post</button>
              </form>
            </div>
          </details>
        ) : null}
      </header>

      <div className="space-y-3 px-4 pt-3">
        {post.reblog_of ? (
          <>
            <Body text={post.body} large={full} />
            {post.source ? (
              <div className="rounded-xl border-l-4 border-ink/15 bg-paper/50 py-3 pl-3 pr-3">
                <p className="mb-2 flex items-center gap-2 text-xs text-ink/55">
                  <Avatar name={post.source.user_name} size="h-5 w-5 text-[9px]" />
                  <span className="font-medium text-ink/75">{post.source.user_name}</span>
                  <Link href={`${FEED}/${post.source.id}`} className="hover:underline">{timeAgo(post.source.created_at)}</Link>
                </p>
                <Content post={post.source} large={full} />
              </div>
            ) : (
              <p className="rounded-xl bg-paper/60 px-3 py-2 text-xs text-ink/50">The original post was deleted.</p>
            )}
          </>
        ) : (
          <Content post={post} large={full} />
        )}
        {tags.length ? (
          <ul className="flex flex-wrap gap-x-2 gap-y-1 text-xs">
            {tags.map((tag) => (
              <li key={tag}><Link href={`${FEED}?tag=${tag}`} className="text-ink/45 hover:text-moss">#{tag}</Link></li>
            ))}
          </ul>
        ) : null}
      </div>

      <footer className="relative mt-2 flex items-center gap-1 border-t border-ink/5 px-2 py-1">
        <FeedLike postId={target.id} liked={target.liked} count={target.likes} likers={target.likers} />
        <a href={`${FEED}/${target.id}#reply`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm text-ink/60 hover:bg-ink/5 hover:text-ink">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
          <span className="tabular-nums">{target.comments.length || ""}</span>
          <span className="sr-only">Replies</span>
        </a>
        <details className="group">
          <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-full px-3 text-sm text-ink/60 hover:bg-ink/5 hover:text-ink group-open:text-moss [&::-webkit-details-marker]:hidden">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m17 2 4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="m7 22-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></svg>
            <span className="tabular-nums">{target.reblogs || ""}</span>
            <span className="sr-only">Reblog</span>
          </summary>
          <form action={reblogPost} className="absolute left-2 right-2 z-10 mt-1 grid gap-2 rounded-xl border border-ink/10 bg-white p-3 shadow-lift sm:left-auto sm:right-auto sm:w-96">
            <input type="hidden" name="post_id" value={target.id} />
            <input type="hidden" name="next" value={here} />
            <p className="text-sm font-medium">Reblog to the team feed</p>
            <textarea name="body" rows={2} maxLength={2000} placeholder="Add a note (optional)" className="w-full rounded-lg border border-ink/15 px-3 py-2 text-sm" />
            <input name="tags" placeholder="Tags, e.g. inspiration" className="w-full rounded-lg border border-ink/15 px-3 py-2 text-sm" />
            <div><SubmitButton label="Reblog" pendingLabel="Sharing" dark /></div>
          </form>
        </details>
        <span className="ml-auto pr-2 text-xs text-ink/40">{target.likes + target.reblogs ? `${target.likes + target.reblogs} notes` : ""}</span>
      </footer>

      {comments.length || full ? (
        <section className="rounded-b-2xl border-t border-ink/5 bg-paper/30 px-4 py-3" aria-label="Replies">
          {hidden > 0 ? (
            <Link href={`${FEED}/${target.id}`} className="mb-2 block text-xs text-ink/55 hover:text-ink">View all {target.comments.length} replies</Link>
          ) : null}
          <ul className="space-y-2.5">
            {comments.map((comment) => (
              <li key={comment.id} className="flex gap-2.5 text-sm">
                <Avatar name={comment.user_name} size="h-7 w-7 text-[10px]" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs">
                    <span className="font-medium">{comment.user_name}</span>
                    <span className="text-ink/45"> · {timeAgo(comment.created_at)}</span>
                  </p>
                  <Body text={comment.body} />
                </div>
                {comment.user_id === me || moderate ? (
                  <form action={deleteFeedComment}>
                    <input type="hidden" name="id" value={comment.id} />
                    <input type="hidden" name="next" value={here} />
                    <button className="rounded-full px-2 py-1 text-xs text-ink/35 hover:bg-red-50 hover:text-red-800" aria-label="Delete reply">✕</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          <form action={addFeedComment} id={full ? "reply" : undefined} className="mt-3 flex items-end gap-2">
            <input type="hidden" name="post_id" value={target.id} />
            <input type="hidden" name="next" value={full ? `${FEED}/${post.id}` : `${next}#post-${post.id}`} />
            <label className="sr-only" htmlFor={`reply-${post.id}`}>Reply</label>
            <textarea id={`reply-${post.id}`} name="body" rows={1} maxLength={2000} required placeholder="Write a reply… use @name to mention" className="min-h-10 flex-1 resize-y rounded-2xl border border-ink/15 bg-white px-3 py-2 text-sm" />
            <button className="min-h-10 rounded-full bg-ink px-4 text-sm text-paper">Reply</button>
          </form>
        </section>
      ) : null}
    </article>
  );
}
