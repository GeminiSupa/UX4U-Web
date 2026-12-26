import Link from "next/link";
import { can } from "@/lib/access";
import { deletePost } from "@/lib/actions";
import { requireArea } from "@/lib/auth";
import { blocksFromBody, cleanBlocks } from "@/lib/blocks";
import { CONTENT_SITES, contentSite } from "@/lib/content-sites";
import { getPosts, isLive } from "@/lib/data";
import { deleteSitePost, setSitePostPublished } from "@/lib/site-post-actions";
import { connectionProblem, listSitePosts, SITES_SETUP, type SitePost } from "@/lib/site-posts";
import { scorePost } from "@/lib/seo-score";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { SwitchForm } from "@/components/ToggleForm";
import { setPublished } from "@/lib/toggle-actions";
import { deskTime as when } from "@/lib/time";
import { ViewOnly } from "@/components/ViewOnly";

export const dynamic = "force-dynamic";

function Pill({ value }: { value: number }) {
  const tone = value >= 80 ? "bg-moss/10 text-moss" : value >= 50 ? "bg-amber-50 text-amber-900" : "bg-red-50 text-red-800";
  return <span className={`rounded-full px-2 py-0.5 text-xs ${tone}`}>{value}</span>;
}

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ error?: string; show?: string; site?: string }> }) {
  const user = await requireArea("posts", "view");
  const canEdit = can(user, "posts", "edit");
  const query = await searchParams;
  const site = contentSite(query.site);
  const [stored, problem] = site ? await Promise.all([listSitePosts(site.id), connectionProblem(site)]) : [null, ""];
  const all: (Awaited<ReturnType<typeof getPosts>>[number] & Partial<Pick<SitePost, "sync_error">>)[] = stored ? stored.rows : await getPosts(false);
  const listHref = (siteId: string, show = "") => {
    const search = new URLSearchParams({ ...(siteId ? { site: siteId } : {}), ...(show ? { show } : {}) }).toString();
    return search ? `/dashboard/posts?${search}` : "/dashboard/posts";
  };
  const siteQuery = site ? `?site=${site.id}` : "";
  const rows = all
    .map((post) => {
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
      const status = !post.published ? "draft" : isLive(post) ? "live" : "scheduled";
      return { post, score, status };
    })
    .filter((row) => !query.show || row.status === query.show)
    .sort((a, b) => Date.parse(b.post.updated_at || b.post.created_at) - Date.parse(a.post.updated_at || a.post.created_at));
  const counts = { live: 0, scheduled: 0, draft: 0 } as Record<string, number>;
  all.forEach((post) => (counts[!post.published ? "draft" : isLive(post) ? "live" : "scheduled"] += 1));

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl">Journal</h1>
          <p className="mt-2 text-sm text-ink/65">Write, schedule and score posts for search and AI answers.</p>
        </div>
        {canEdit ? (
          <div className="flex gap-2">
            {site ? null : <Link href="/dashboard/posts/autopilot" className="rounded-full border border-ink/15 px-3 py-1.5 text-sm">✦ Growth Autopilot</Link>}
            <Link href={`/dashboard/posts/new${siteQuery}`} className="rounded-full bg-ink px-3 py-1.5 text-sm text-paper">+ New post</Link>
          </div>
        ) : null}
      </div>
      <ViewOnly show={!canEdit} />
      {query.error ? <p className="mt-4 text-sm text-red-800">Could not complete that change.{site ? " The reason is shown under the post." : ""}</p> : null}

      <nav aria-label="Website" className="mt-4 flex flex-wrap gap-5 border-b border-ink/10 text-sm">
        {[{ id: "", name: "UX4U" }, ...CONTENT_SITES].map((item) => (
          <Link
            key={item.id || "ux4u"}
            href={listHref(item.id)}
            aria-current={(site?.id || "") === item.id ? "page" : undefined}
            className={`-mb-px border-b-2 pb-2 ${(site?.id || "") === item.id ? "border-ink font-medium" : "border-transparent text-ink/60 hover:text-ink"}`}
          >
            {item.name}
          </Link>
        ))}
      </nav>
      {stored && !stored.ready ? <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">{SITES_SETUP}</p> : null}
      {site && problem ? <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">{site.name} is not connected, so nothing can be published there yet. {problem}</p> : null}

      <nav className="mt-3 flex flex-wrap gap-2 text-sm">
        {[["", `All ${all.length}`], ["live", `Live ${counts.live}`], ["scheduled", `Scheduled ${counts.scheduled}`], ["draft", `Drafts ${counts.draft}`]].map(([value, label]) => (
          <Link
            key={value || "all"}
            href={listHref(site?.id || "", value)}
            className={`rounded-full px-3 py-1 ${(query.show || "") === value ? "bg-ink text-paper" : "border border-ink/15"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-4 overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.12em] text-ink/45">
            <tr>
              <th className="px-4 py-3 font-medium">Post</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Search</th>
              <th className="px-4 py-3 font-medium">AI answers</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ post, score, status }) => (
              <tr key={post.id} className="border-b border-ink/5 align-top">
                <td className="px-4 py-3">
                  {canEdit ? (
                    <Link href={`/dashboard/posts/${post.id}${siteQuery}`} className="font-medium hover:underline">{post.title || "Untitled"}</Link>
                  ) : (
                    <span className="font-medium">{post.title}</span>
                  )}
                  <span className="block text-xs text-ink/50">/blog/{post.slug} · {score.words} words{post.author_name ? ` · ${post.author_name}` : ""}</span>
                  {post.sync_error ? <span className="mt-1 block text-xs text-red-800">Latest change is not on {site?.name}. {post.sync_error}</span> : null}
                </td>
                <td className="px-4 py-3">
                  {status === "scheduled" ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900">Scheduled {when(post.publish_at)}</span>
                  ) : (
                    <SwitchForm
                      action={site ? setSitePostPublished : setPublished}
                      fields={{ kind: "posts", id: post.id }}
                      on={status === "live"}
                      disabled={!canEdit || post.id.startsWith("seed-")}
                      label={`${post.title}: show on the site`}
                      text={status === "live" ? "Live" : "Draft"}
                    />
                  )}
                </td>
                <td className="px-4 py-3"><Pill value={score.seo} /></td>
                <td className="px-4 py-3"><Pill value={score.ai} /></td>
                <td className="px-4 py-3 text-xs text-ink/55">{when(post.updated_at || post.created_at)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                  {status === "live" ? <a href={`${site ? site.url : ""}/blog/${post.slug}`} target="_blank" rel="noreferrer" className="mr-3 text-moss">View</a> : null}
                  {canEdit ? (
                    <form action={site ? deleteSitePost : deletePost} className="inline">
                      <input type="hidden" name="id" value={post.id} />
                      <ConfirmSubmit label="Delete" question={`Delete "${post.title}"? This cannot be undone. To take it off the site, switch it to Draft.`} className="text-red-800 hover:underline" />
                    </form>
                  ) : null}
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-ink/50">No posts here yet.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
