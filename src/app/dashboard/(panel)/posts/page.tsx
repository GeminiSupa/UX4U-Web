import Link from "next/link";
import { Suspense } from "react";
import { can } from "@/lib/access";
import { deletePost } from "@/lib/actions";
import { requireArea } from "@/lib/auth";
import { bulkPosts } from "@/lib/bulk-actions";
import { blocksFromBody, cleanBlocks } from "@/lib/blocks";
import { contentSite, HOME_SITE, POST_SITES, siteFace } from "@/lib/content-sites";
import { getPosts, isLive } from "@/lib/data";
import { facebookConfigured, facebookShares } from "@/lib/facebook";
import { deleteSitePost, setSitePostPublished } from "@/lib/site-post-actions";
import { listSitePosts, SITES_SETUP, type SitePost } from "@/lib/site-posts";
import { scorePost } from "@/lib/seo-score";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { BulkBar, Pick, RowAction, SelectAll } from "@/components/BulkBar";
import { ConnectionNote, ConnectionTag, FacebookNote } from "@/components/ConnectionStatus";
import { MoreMenu } from "@/components/MoreMenu";
import { SiteBadge } from "@/components/SiteBadge";
import { setPublished } from "@/lib/toggle-actions";
import { deskTime, shortTime } from "@/lib/time";
import { ViewOnly } from "@/components/ViewOnly";

export const dynamic = "force-dynamic";
// Leaves room for changing many posts on other websites.
export const maxDuration = 60;

const LIST = "bulk-posts";

type Row = Awaited<ReturnType<typeof getPosts>>[number] & Partial<Pick<SitePost, "sync_error" | "lang">> & { site: string };
type Status = "live" | "scheduled" | "draft";

const statusOf = (post: Row): Status => (!post.published ? "draft" : isLive(post) ? "live" : "scheduled");
const STATUS: Record<Status, { label: string; tone: string }> = {
  live: { label: "Live", tone: "bg-moss/10 text-moss" },
  scheduled: { label: "Scheduled", tone: "bg-amber-100 text-amber-900" },
  draft: { label: "Draft", tone: "bg-ink/[0.07] text-ink/75" }
};

function Score({ label, value }: { label: string; value: number }) {
  const tone = value >= 80 ? "text-moss" : value >= 50 ? "text-amber-800" : "text-red-800";
  return <span title={`${label} score out of 100`}>{label} <span className={`font-medium ${tone}`}>{value}</span></span>;
}

const button = "flex min-h-10 items-center rounded-full border border-ink/15 px-3.5 text-sm hover:bg-ink/5";
const menuItem = "w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-ink/5 disabled:opacity-50";

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ error?: string; show?: string; site?: string; q?: string }> }) {
  const user = await requireArea("posts", "view");
  const canEdit = can(user, "posts", "edit");
  const query = await searchParams;
  const chosen = POST_SITES.find((site) => site.id === query.site);
  const show = query.show && Object.hasOwn(STATUS, query.show) ? (query.show as Status) : "";
  const q = (query.q || "").trim().slice(0, 100);
  const [own, others, shares] = await Promise.all([getPosts(false), listSitePosts(), facebookShares()]);
  const facebook = POST_SITES.some((site) => facebookConfigured(site.id));
  const everything: Row[] = [...own.map((post) => ({ ...post, site: HOME_SITE.id })), ...others.rows.filter((post) => contentSite(post.site))];

  const inSite = chosen ? everything.filter((post) => post.site === chosen.id) : everything;
  const count = (rows: Row[], status: Status) => rows.filter((post) => statusOf(post) === status).length;
  const changed = (post: Row) => Date.parse(post.updated_at || post.created_at) || 0;
  const rows = inSite
    .filter((post) => (!show || statusOf(post) === show) && (!q || `${post.title} ${post.slug}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => changed(b) - changed(a));
  const href = (next: { site?: string; show?: string }) => {
    const search = new URLSearchParams(Object.entries({ site: next.site ?? chosen?.id ?? "", show: next.show ?? show, q }).filter(([, value]) => value)).toString();
    return search ? `/dashboard/posts?${search}` : "/dashboard/posts";
  };

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl">{chosen ? `${chosen.name} posts` : "Posts"}</h1>
        {canEdit ? (
          <Link href={chosen ? `/dashboard/posts/new?site=${chosen.id}` : "/dashboard/posts/new"} className="flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-paper">
            {chosen ? `Write for ${chosen.name}` : "Write a post"}
          </Link>
        ) : null}
      </div>
      <ViewOnly show={!canEdit} />
      {query.error ? <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800">Could not complete that change. If a website refused it, the reason is shown under the post.</p> : null}

      <nav aria-label="Website" className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[{ id: "", name: "All websites" }, ...POST_SITES].map((site) => {
          const mine = site.id ? everything.filter((post) => post.site === site.id) : everything;
          const on = (chosen?.id || "") === site.id;
          return (
            <Link
              key={site.id || "all"}
              href={href({ site: site.id })}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-16 items-center gap-2.5 rounded-xl border bg-white px-3 py-2 ${on ? "border-ink ring-1 ring-ink" : "border-ink/10 hover:border-ink/30"}`}
            >
              {site.id ? <SiteBadge site={site.id} /> : null}
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-tight">{site.name}</span>
                <span className="block text-xs text-ink/60">{count(mine, "live")} live, {mine.length} in total</span>
                {site.id ? <Suspense fallback={null}><ConnectionTag site={site.id} /></Suspense> : null}
              </span>
            </Link>
          );
        })}
      </nav>
      {!others.ready ? <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">{SITES_SETUP}</p> : null}
      {chosen && others.ready ? <Suspense fallback={null}><ConnectionNote site={chosen.id} /></Suspense> : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <nav aria-label="Status" className="flex flex-wrap gap-1.5 text-sm">
          {([["", `All ${inSite.length}`], ["live", `Live ${count(inSite, "live")}`], ["scheduled", `Scheduled ${count(inSite, "scheduled")}`], ["draft", `Drafts ${count(inSite, "draft")}`]] as const).map(([value, label]) => (
            <Link
              key={value || "all"}
              href={href({ show: value })}
              aria-current={show === value ? "page" : undefined}
              className={`flex min-h-9 items-center rounded-full px-3 ${show === value ? "bg-ink text-paper" : "border border-ink/15 bg-white"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form method="get" action="/dashboard/posts" role="search" className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          {chosen ? <input type="hidden" name="site" value={chosen.id} /> : null}
          {show ? <input type="hidden" name="show" value={show} /> : null}
          <input type="search" name="q" defaultValue={q} placeholder="Find a post" aria-label="Find a post" className="min-h-10 min-w-0 flex-1 rounded-full border border-ink/15 bg-white px-4 text-sm outline-none focus:border-moss sm:w-52" />
          <button type="submit" className={`${button} bg-white`}>Search</button>
        </form>
      </div>

      {canEdit && rows.some((post) => !post.id.startsWith("seed-")) ? <div className="mt-3 pl-3.5 sm:pl-4"><SelectAll list={LIST} /></div> : null}
      <ul className="mt-1 divide-y divide-ink/[0.07] rounded-xl border border-ink/10 bg-white">
        {rows.map((post) => {
          const site = contentSite(post.site);
          const face = siteFace(post.site);
          const status = statusOf(post);
          // Posts shown before the database is set up cannot be opened or changed.
          const editable = canEdit && !post.id.startsWith("seed-");
          const address = `${face.url}/blog/${post.slug}`;
          const onFacebook = shares.get(post.id);
          const editHref = `/dashboard/posts/${post.id}${site ? `?site=${site.id}` : ""}`;
          const blocks = cleanBlocks(post.blocks);
          const score = scorePost({
            title: post.title,
            seoTitle: post.seo_title || "",
            seoDescription: post.seo_description || "",
            slug: post.slug,
            focusKeyword: post.focus_keyword || "",
            excerpt: post.excerpt,
            coverUrl: post.cover_url || "",
            authorName: site ? site.name : post.author_name || "",
            linkExample: site?.linkExample,
            blocks: blocks.length ? blocks : blocksFromBody(post.body)
          });
          const language = site && post.lang && post.lang !== "en" ? site.languages.find((item) => item.id === post.lang) : undefined;
          return (
            <li key={`${post.site}-${post.id}`} className="flex flex-col gap-3 p-3.5 first:rounded-t-xl last:rounded-b-xl sm:p-4 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 gap-3">
                {editable ? <Pick list={LIST} value={`${post.site}:${post.id}`} label={post.title || "Untitled"} /> : null}
                <SiteBadge site={post.site} />
                <div className="min-w-0 flex-1">
                  {editable ? (
                    <Link href={editHref} dir="auto" className="block text-left font-medium leading-snug hover:underline">{post.title || "Untitled"}</Link>
                  ) : (
                    <span dir="auto" className="block text-left font-medium leading-snug">{post.title || "Untitled"}</span>
                  )}
                  <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink/60">
                    <span className={`rounded-full px-2 py-0.5 ${STATUS[status].tone}`}>{status === "scheduled" ? `Goes live ${deskTime(post.publish_at)}` : STATUS[status].label}</span>
                    {chosen ? null : <span>{face.name}</span>}
                    {language ? <span>{language.label}</span> : null}
                    <span>Changed {shortTime(post.updated_at || post.created_at)}</span>
                    <Score label="Search" value={score.seo} />
                    <Score label="AI answers" value={score.ai} />
                  </p>
                  {post.sync_error ? <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">The latest change is not on {face.name}. {post.sync_error}</p> : null}
                </div>
              </div>
              <div className="flex items-center gap-2 pl-[4.5rem] lg:pl-0">
                {editable ? <Link href={editHref} className={button}>Edit</Link> : null}
                {status === "live" ? <a href={`${site ? site.url : ""}/blog/${post.slug}`} target="_blank" rel="noreferrer" className={button}>View</a> : null}
                {editable ? (
                  <MoreMenu label={`More for ${post.title}`}>
                    <form action={site ? setSitePostPublished : setPublished}>
                      <input type="hidden" name="kind" value="posts" />
                      <input type="hidden" name="id" value={post.id} />
                      <input type="hidden" name="value" value={status === "live" ? "0" : "1"} />
                      <ConfirmSubmit
                        label={status === "live" ? "Take off the website" : `Publish now on ${face.name}`}
                        question={status === "live" ? `Take "${post.title}" off ${face.host}? It becomes a draft you can publish again.` : `Publish "${post.title}" on ${face.host} now?`}
                        className={menuItem}
                      />
                    </form>
                    {status === "live" ? (
                      <>
                        {onFacebook ? (
                          <a href={`https://www.facebook.com/${onFacebook}`} target="_blank" rel="noreferrer" className={`block ${menuItem}`}>See it on Facebook</a>
                        ) : facebookConfigured(post.site) ? (
                          <RowAction action={bulkPosts} pick={`${post.site}:${post.id}`} what="facebook" label="Share on Facebook" ask={`Share "${post.title}" on the ${face.name} Facebook Page now?`} className={menuItem} />
                        ) : null}
                        <a href={`https://wa.me/?text=${encodeURIComponent(`${post.title}\n${address}`)}`} target="_blank" rel="noreferrer" className={`block ${menuItem}`}>Send on WhatsApp</a>
                      </>
                    ) : null}
                    {status === "scheduled" ? (
                      <form action={site ? setSitePostPublished : setPublished}>
                        <input type="hidden" name="kind" value="posts" />
                        <input type="hidden" name="id" value={post.id} />
                        <input type="hidden" name="value" value="0" />
                        <ConfirmSubmit label="Cancel the schedule" question={`Cancel the schedule of "${post.title}"? It becomes a draft.`} className={menuItem} />
                      </form>
                    ) : null}
                    <form action={site ? deleteSitePost : deletePost}>
                      <input type="hidden" name="id" value={post.id} />
                      <ConfirmSubmit label="Delete" question={`Delete "${post.title}"${status === "live" ? ` here and from ${face.host}` : ""}? This cannot be undone.`} className={`${menuItem} text-red-800`} />
                    </form>
                  </MoreMenu>
                ) : null}
              </div>
            </li>
          );
        })}
        {!rows.length ? (
          <li className="px-4 py-10 text-center text-sm text-ink/60">
            {q || show ? (
              <>Nothing matches. <Link href={chosen ? `/dashboard/posts?site=${chosen.id}` : "/dashboard/posts"} className="text-moss underline">Show all posts</Link></>
            ) : (
              <>No posts written here yet.{canEdit && chosen ? <> <Link href={`/dashboard/posts/new?site=${chosen.id}`} className="text-moss underline">Write the first one</Link></> : null}</>
            )}
          </li>
        ) : null}
      </ul>
      {canEdit ? (
        <BulkBar
          list={LIST}
          one="post"
          many="posts"
          action={bulkPosts}
          buttons={[
            { do: "publish", label: "Publish", ask: "Publish {n} now? Anything scheduled goes out right away." },
            { do: "draft", label: "Move to drafts", ask: "Move {n} to drafts? Live posts come off their websites and schedules are cancelled." },
            ...(facebook ? [{ do: "facebook", label: "Share on Facebook", ask: "Share {n} on Facebook now?" }] : []),
            { do: "delete", label: "Delete", danger: true, ask: "Delete {n}? Live posts also come off their websites. This cannot be undone." }
          ]}
        />
      ) : null}
      {chosen && user.role === "owner" ? <Suspense fallback={null}><FacebookNote site={chosen.id} /></Suspense> : null}
      {chosen && contentSite(chosen.id) ? <p className="mt-3 text-xs text-ink/60">Articles that are built into the {chosen.name} website are not listed here.</p> : null}
    </div>
  );
}
