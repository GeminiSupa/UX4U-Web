import "server-only";
import { admin } from "./supabase";
import type { PostKind } from "./feed-shared";

export type FeedComment = { id: string; post_id: string; user_id: string | null; user_name: string; body: string; created_at: string };

export type FeedPost = {
  id: string;
  user_id: string | null;
  user_name: string;
  kind: PostKind;
  body: string;
  image_url: string;
  link_url: string;
  task_id: string | null;
  tags: string[];
  reblog_of: string | null;
  pinned: boolean;
  created_at: string;
  /** The post this one reblogs, when it still exists. */
  source: FeedPost | null;
  likes: number;
  liked: boolean;
  likers: string[];
  reblogs: number;
  comments: FeedComment[];
};

type Row = Omit<FeedPost, "source" | "likes" | "liked" | "likers" | "reblogs" | "comments">;

const PAGE = 30;

function toRow(row: Record<string, unknown>): Row {
  return {
    id: String(row.id),
    user_id: row.user_id ? String(row.user_id) : null,
    user_name: String(row.user_name || ""),
    kind: (row.kind as PostKind) || "text",
    body: String(row.body || ""),
    image_url: String(row.image_url || ""),
    link_url: String(row.link_url || ""),
    task_id: row.task_id ? String(row.task_id) : null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    reblog_of: row.reblog_of ? String(row.reblog_of) : null,
    pinned: Boolean(row.pinned),
    created_at: String(row.created_at)
  };
}

export type FeedFilter = { tag?: string; author?: string; liked?: boolean; before?: string };

/** `ready` is false until supabase/feed.sql has run. */
export async function loadFeed(viewerId: string, filter: FeedFilter = {}): Promise<{ ready: boolean; posts: FeedPost[]; more: boolean }> {
  try {
    const supabase = admin();
    let query = supabase.from("feed_posts").select("*");
    if (filter.tag) query = query.contains("tags", [filter.tag]);
    if (filter.author) query = query.eq("user_id", filter.author);
    if (filter.liked) {
      const { data: mine } = await supabase.from("feed_likes").select("post_id").eq("user_id", viewerId).limit(500);
      const ids = (mine || []).map((row) => String(row.post_id));
      if (!ids.length) return { ready: true, posts: [], more: false };
      query = query.in("id", ids);
    }
    if (filter.before && Number.isFinite(Date.parse(filter.before))) query = query.lt("created_at", filter.before);
    const first = !filter.before && !filter.tag && !filter.author && !filter.liked;
    query = first ? query.order("pinned", { ascending: false }) : query;
    const { data, error } = await query.order("created_at", { ascending: false }).limit(PAGE + 1);
    if (error) return { ready: false, posts: [], more: false };
    const rows = (data || []).map(toRow);
    const more = rows.length > PAGE;
    return { ready: true, posts: await hydrate(rows.slice(0, PAGE), viewerId), more };
  } catch {
    return { ready: false, posts: [], more: false };
  }
}

export async function getPost(id: string, viewerId: string): Promise<FeedPost | null> {
  const { data } = await admin().from("feed_posts").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const [post] = await hydrate([toRow(data)], viewerId);
  return post || null;
}

export async function getPostRow(id: string): Promise<Row | null> {
  const { data } = await admin().from("feed_posts").select("*").eq("id", id).maybeSingle();
  return data ? toRow(data) : null;
}

/** Adds the reblogged source, like counts, reblog counts and comments to a page of posts. */
async function hydrate(rows: Row[], viewerId: string): Promise<FeedPost[]> {
  if (!rows.length) return [];
  const supabase = admin();
  const sourceIds = [...new Set(rows.map((row) => row.reblog_of).filter(Boolean) as string[])];
  const sources = sourceIds.length ? await supabase.from("feed_posts").select("*").in("id", sourceIds) : { data: [] };
  const sourceRows = new Map((sources.data || []).map((row) => [String(row.id), toRow(row)]));
  // Likes, comments and reblogs count on the original post, so a reblog shows the same numbers.
  const targets = [...new Set(rows.map((row) => (row.reblog_of && sourceRows.has(row.reblog_of) ? row.reblog_of : row.id)))];
  const [likes, comments, reblogs] = await Promise.all([
    supabase.from("feed_likes").select("post_id, user_id").in("post_id", targets),
    supabase.from("feed_comments").select("*").in("post_id", targets).order("created_at", { ascending: true }).limit(1000),
    supabase.from("feed_posts").select("reblog_of").in("reblog_of", targets)
  ]);
  const people = await supabase.from("admins").select("id, name, email");
  const nameOf = new Map((people.data || []).map((row) => [String(row.id), String(row.name || row.email)]));

  const likeMap = new Map<string, string[]>();
  for (const like of likes.data || []) {
    const list = likeMap.get(String(like.post_id)) || [];
    list.push(String(like.user_id));
    likeMap.set(String(like.post_id), list);
  }
  const commentMap = new Map<string, FeedComment[]>();
  for (const comment of (comments.data || []) as FeedComment[]) {
    const list = commentMap.get(comment.post_id) || [];
    list.push(comment);
    commentMap.set(comment.post_id, list);
  }
  const reblogCount = new Map<string, number>();
  for (const row of reblogs.data || []) reblogCount.set(String(row.reblog_of), (reblogCount.get(String(row.reblog_of)) || 0) + 1);

  const decorate = (row: Row, source: FeedPost | null): FeedPost => {
    const target = source ? source.id : row.id;
    const likers = likeMap.get(target) || [];
    return {
      ...row,
      source,
      likes: likers.length,
      liked: likers.includes(viewerId),
      likers: likers.map((id) => nameOf.get(id) || "Someone"),
      reblogs: reblogCount.get(target) || 0,
      comments: commentMap.get(target) || []
    };
  };

  return rows.map((row) => {
    const sourceRow = row.reblog_of ? sourceRows.get(row.reblog_of) : undefined;
    const source = sourceRow ? decorate(sourceRow, null) : null;
    return decorate(row, source);
  });
}

/** When a manager approves a task, the feed celebrates it for the person who did the work. Best effort. */
export async function announceShipped(task: { id: string; title: string; assignee_id: string | null; assignee_name: string; points: number }, approver: string) {
  if (!task.assignee_id) return;
  try {
    await admin()
      .from("feed_posts")
      .insert({
        user_id: task.assignee_id,
        user_name: task.assignee_name,
        kind: "shipped",
        body: `Shipped “${task.title}”${task.points ? ` · +${task.points} pts` : ""}. Approved by ${approver}.`,
        task_id: task.id,
        tags: ["shipped"]
      });
  } catch {
    // The feed is optional until supabase/feed.sql has run.
  }
}

/** Most used tags in the last 90 days, for the sidebar. */
export async function popularTags(limit = 12) {
  try {
    const since = new Date(Date.now() - 90 * 86400000).toISOString();
    const { data } = await admin().from("feed_posts").select("tags").gte("created_at", since).limit(1000);
    const counts = new Map<string, number>();
    for (const row of data || []) for (const tag of (row.tags as string[]) || []) counts.set(tag, (counts.get(tag) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([tag, count]) => ({ tag, count }));
  } catch {
    return [];
  }
}

/** Posts per person in the last 30 days. */
export async function topPosters(limit = 6) {
  try {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data } = await admin().from("feed_posts").select("user_id, user_name").gte("created_at", since).limit(2000);
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const row of data || []) {
      if (!row.user_id) continue;
      const entry = counts.get(String(row.user_id)) || { id: String(row.user_id), name: String(row.user_name), count: 0 };
      entry.count += 1;
      counts.set(entry.id, entry);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
  } catch {
    return [];
  }
}
