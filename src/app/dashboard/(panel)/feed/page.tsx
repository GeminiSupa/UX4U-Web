import Link from "next/link";
import { redirect } from "next/navigation";
import { can } from "@/lib/access";
import { requireArea, requireUser } from "@/lib/auth";
import { loadFeed, popularTags, topPosters } from "@/lib/feed";
import { cleanTag } from "@/lib/feed-shared";
import { pushConfigured, pushPublicKey } from "@/lib/push";
import { listTasks } from "@/lib/team";
import { Avatar } from "@/components/FeedAvatar";
import { FeedComposer } from "@/components/FeedComposer";
import { FeedPostCard } from "@/components/FeedPost";
import { PhoneApp } from "@/components/PhoneApp";

export const dynamic = "force-dynamic";

type Query = { source?: string; tag?: string; author?: string; view?: string; before?: string; posted?: string; reblogged?: string; error?: string };

const ERRORS: Record<string, string> = {
  empty: "Write something, or add a photo or link.",
  image: "That photo could not be uploaded. Use a JPEG, PNG, WebP or GIF under 5 MB.",
  save: "Could not save. Run supabase/feed.sql in Supabase if the feed is new.",
  gone: "That post was deleted.",
  denied: "Only managers can pin posts.",
  setup: "Sign in with your own account (not the setup password) to post."
};

function link(query: Query, change: Partial<Query>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ tag: query.tag, author: query.author, view: query.view, ...change })) {
    if (value) params.set(key, value);
  }
  const text = params.toString();
  return text ? `/dashboard/feed?${text}` : "/dashboard/feed";
}

export default async function FeedPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  // The installed app opens here. Someone without the feed starts on Home instead of on a refusal.
  if (query.source === "app" && !can(await requireUser(), "feed", "view")) redirect("/dashboard");
  const user = await requireArea("feed", "view");
  const tag = cleanTag(query.tag || "");
  const author = /^[0-9a-f-]{36}$/i.test(query.author || "") ? query.author : undefined;
  const liked = query.view === "liked";
  const mine = query.view === "mine";
  const clean: Query = { tag: tag || undefined, author: mine ? undefined : author, view: liked || mine ? query.view : undefined };

  const [{ ready, posts, more }, tags, posters, { tasks }] = await Promise.all([
    loadFeed(user.id, { tag: tag || undefined, author: mine ? user.id : author, liked, before: query.before }),
    popularTags(),
    topPosters(),
    can(user, "tasks", "view") ? listTasks(user) : { tasks: [] }
  ]);
  const myTasks = tasks
    .filter((task) => task.assignee_id === user.id)
    .sort((a, b) => Number(b.status === "done") - Number(a.status === "done") || Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .slice(0, 25)
    .map((task) => ({ id: task.id, title: task.title }));
  const authorName = author ? posts.find((post) => post.user_id === author)?.user_name || posters.find((p) => p.id === author)?.name : "";
  const here = link(clean, { before: query.before });
  const filtered = Boolean(tag || author || liked || mine);

  const tabs = [
    { label: "Everything", href: "/dashboard/feed", on: !filtered },
    { label: "Mine", href: link({}, { view: "mine" }), on: mine },
    { label: "Liked", href: link({}, { view: "liked" }), on: liked }
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl">Team feed</h1>
          <p className="mt-1 text-sm text-ink/60">Wins, work in progress, inspiration and shout-outs. Approved tasks post here automatically.</p>
        </div>
      </div>

      {!ready ? (
        <p className="mt-4 border border-amber-800/20 bg-amber-50 px-4 py-3 text-sm">Run <code>supabase/feed.sql</code> in Supabase to turn on the team feed and phone notifications.</p>
      ) : null}
      {query.posted ? <p className="mt-4 text-sm text-moss" role="status">Posted.</p> : null}
      {query.reblogged ? <p className="mt-4 text-sm text-moss" role="status">Reblogged to the feed.</p> : null}
      {query.error ? <p className="mt-4 text-sm text-red-800" role="alert">{ERRORS[query.error] || "Something went wrong."}</p> : null}

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-4">
          {!user.bootstrap && ready ? <FeedComposer name={user.name} tasks={myTasks} tag={tag} /> : null}

          <nav aria-label="Feed filters" className="flex flex-wrap items-center gap-2 text-sm">
            {tabs.map((tab) => (
              <Link key={tab.label} href={tab.href} aria-current={tab.on ? "page" : undefined} className={`rounded-full px-3.5 py-1.5 ${tab.on ? "bg-ink text-paper" : "border border-ink/15 text-ink/70 hover:border-ink/30"}`}>
                {tab.label}
              </Link>
            ))}
            {tag ? (
              <Link href={link({ ...clean, tag: undefined }, {})} className="inline-flex items-center gap-1.5 rounded-full bg-lime px-3.5 py-1.5 font-medium">
                #{tag} <span aria-hidden>✕</span><span className="sr-only">Clear tag</span>
              </Link>
            ) : null}
            {author && !mine ? (
              <Link href={link({ ...clean, author: undefined }, {})} className="inline-flex items-center gap-1.5 rounded-full bg-lime px-3.5 py-1.5 font-medium">
                {authorName || "One person"} <span aria-hidden>✕</span><span className="sr-only">Show everyone</span>
              </Link>
            ) : null}
          </nav>

          {posts.map((post) => (
            <FeedPostCard key={post.id} post={post} me={user.id} moderate={can(user, "feed", "edit")} next={here} />
          ))}

          {ready && !posts.length ? (
            <div className="rounded-2xl border border-dashed border-ink/20 bg-white/60 px-6 py-12 text-center">
              <p className="font-serif text-2xl">{filtered ? "Nothing here yet" : "Start the feed"}</p>
              <p className="mt-2 text-sm text-ink/60">
                {filtered ? "Try another tag or go back to everything." : "Post what you're working on, a screenshot of a design, or a link that inspired you."}
              </p>
            </div>
          ) : null}

          {more && posts.length ? (
            <div className="text-center">
              <Link href={link(clean, { before: posts[posts.length - 1].created_at })} className="inline-block rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm hover:border-ink/30">
                Older posts
              </Link>
            </div>
          ) : null}
          {query.before ? (
            <p className="text-center text-sm"><Link href={link(clean, {})} className="text-ink/60 hover:text-ink">← Back to newest</Link></p>
          ) : null}
        </div>

        <aside className="space-y-4">
          <PhoneApp publicKey={pushPublicKey()} configured={pushConfigured()} disabled={Boolean(user.bootstrap) || !ready} />

          {tags.length ? (
            <section className="rounded-2xl border border-ink/10 bg-white p-4">
              <h2 className="text-sm font-medium">Popular tags</h2>
              <ul className="mt-3 flex flex-wrap gap-1.5 text-sm">
                {tags.map((item) => (
                  <li key={item.tag}>
                    <Link href={link({}, { tag: item.tag })} className={`inline-block rounded-full px-2.5 py-1 ${item.tag === tag ? "bg-lime font-medium" : "bg-ink/[0.05] text-ink/75 hover:bg-ink/10"}`}>
                      #{item.tag} <span className="text-xs text-ink/40">{item.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {posters.length ? (
            <section className="rounded-2xl border border-ink/10 bg-white p-4">
              <h2 className="text-sm font-medium">Most active · 30 days</h2>
              <ul className="mt-3 space-y-2">
                {posters.map((person) => (
                  <li key={person.id}>
                    <Link href={link({}, { author: person.id })} className="flex items-center gap-2.5 rounded-lg text-sm hover:text-moss">
                      <Avatar name={person.name} size="h-7 w-7 text-[10px]" />
                      <span className="min-w-0 flex-1 truncate">{person.name}</span>
                      <span className="text-xs tabular-nums text-ink/45">{person.count} posts</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
