import Link from "next/link";
import { SiteBadge } from "@/components/SiteBadge";
import { AlertsPrompt } from "@/components/AlertsPrompt";
import { SitePicker } from "@/components/SitePicker";
import { AREAS, can, visibleAreas } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { contentSite, HOME_SITE, siteFace } from "@/lib/content-sites";
import { countRows, databaseReady, ensureSeed, getPosts, getProjects, getTeam } from "@/lib/data";
import { listInquiries } from "@/lib/inbox";
import { YourDay } from "@/components/YourDay";
import { pushConfigured } from "@/lib/push";
import { listSitePosts } from "@/lib/site-posts";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const query = await searchParams;
  const ready = await databaseReady();
  if (ready && user.role === "owner") await ensureSeed().catch(() => false);
  const sees = (area: Parameters<typeof can>[1]) => can(user, area, "view");
  const canWrite = can(user, "posts", "edit");
  const none = Promise.resolve([] as unknown[]);
  const [team, projects, own, elsewhere, leads, inbox] = await Promise.all([
    sees("team") ? getTeam(false) : none,
    sees("projects") ? getProjects(false) : none,
    sees("posts") ? getPosts(false) : [],
    sees("posts") ? listSitePosts() : { rows: [] },
    ready && sees("leads") ? countRows("leads") : 0,
    ready && sees("inquiries") ? listInquiries() : null
  ]);
  const waiting = (inbox?.rows || []).filter((item) => !item.done && !item.replied_at && !item.spam && !item.automatic).slice(0, 6);

  const posts = [...own.map((post) => ({ ...post, site: HOME_SITE.id })), ...elsewhere.rows.filter((post) => contentSite(post.site))];
  const drafts = posts
    .filter((post) => !post.published && !post.id.startsWith("seed-"))
    .sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at))
    .slice(0, 4);

  const stats = (
    [
      ["inquiries", "Inbox", (inbox?.rows || []).filter((item) => !item.spam && !item.automatic).length, "/dashboard/inquiries"],
      ["leads", "Leads", leads, "/dashboard/leads"],
      ["posts", "Posts", posts.length, "/dashboard/posts"],
      ["projects", "Case studies", projects.length, "/dashboard/projects"],
      ["team", "Team", team.length, "/dashboard/team"]
    ] as const
  ).filter(([area]) => sees(area));
  const deniedLabel =
    query.denied === "users" ? "People & access" : AREAS.find((area) => area.id === query.denied)?.label || "";

  return (
    <div>
      <h1 className="font-serif text-2xl">Hello{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
      {deniedLabel ? (
        <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-sm">
          You do not have access to {deniedLabel}, or can only view it. Ask an owner if you need it.
        </p>
      ) : null}
      {!ready && user.role === "owner" ? (
        <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-sm">
          The database did not answer. If this is a new project, run supabase/schema.sql in the Supabase SQL editor.
          The public site is using the built-in studio copy until then.
        </p>
      ) : null}
      {pushConfigured() && !user.bootstrap ? <AlertsPrompt /> : null}
      {!user.bootstrap ? <YourDay user={user} /> : null}
      {canWrite ? (
        <section className="mt-5 max-w-5xl">
          <h2 className="mb-2 text-sm font-medium">Write a post for</h2>
          <SitePicker />
          {drafts.length ? (
            <>
              <h2 className="mb-2 mt-5 text-sm font-medium">Finish a draft</h2>
              <ul className="divide-y divide-ink/5 rounded-xl border border-ink/10 bg-white">
                {drafts.map((post) => (
                  <li key={post.id}>
                    <Link href={`/dashboard/posts/${post.id}${contentSite(post.site) ? `?site=${post.site}` : ""}`} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm hover:bg-ink/[0.02]">
                      <SiteBadge site={post.site} size="sm" />
                      <span className="sr-only">{siteFace(post.site).name}: </span>
                      <span dir="auto" className="min-w-0 flex-1 truncate text-left font-medium">{post.title || "Untitled"}</span>
                      <span className="shrink-0 text-xs text-ink/60">{shortTime(post.updated_at || post.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      {stats.length ? (
        <div className="mt-6 grid max-w-5xl grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {stats.map(([area, label, count, href]) => (
            <Link key={area} href={href} className="flex min-h-11 items-baseline justify-between rounded-xl border border-ink/10 bg-white px-3 py-2 hover:border-ink/25">
              <span className="text-sm text-ink/60">{label}</span>
              <span className="font-serif text-xl">{count}</span>
            </Link>
          ))}
        </div>
      ) : visibleAreas(user).length ? (
        <ul className="mt-6 grid max-w-5xl grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {visibleAreas(user).map((area) => (
            <li key={area.id}><Link href={area.href} className="flex min-h-11 items-center rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm hover:border-ink/25">{area.label}</Link></li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-ink/60">No pages are shared with you yet. An owner can give you access on the People page.</p>
      )}
      {inbox ? (
        <section className="mt-6 max-w-5xl">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-medium">Waiting for a reply</h2>
            <Link href="/dashboard/inquiries" className="py-1 text-sm text-moss">Open inbox</Link>
          </div>
          <ul className="mt-2 divide-y divide-ink/5 rounded-xl border border-ink/10 bg-white">
            {waiting.map((item) => (
              <li key={item.id}>
                <Link href={`/dashboard/inquiries?id=${item.id}`} className="flex min-h-12 flex-wrap items-center gap-x-3 px-3 py-2 text-sm hover:bg-ink/[0.02] sm:flex-nowrap">
                  <span className="min-w-0 flex-1 truncate font-medium sm:w-40 sm:flex-none">{item.name}</span>
                  <span className="order-last w-full truncate text-xs text-ink/60 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">{item.source === "email" ? item.service || item.message : item.message}</span>
                  <span className="shrink-0 text-xs text-ink/45">{shortTime(item.last_at || item.created_at)}</span>
                </Link>
              </li>
            ))}
            {!waiting.length ? (
              <li className="px-3 py-5 text-center text-sm text-ink/50">{inbox.failed ? "Could not load the inbox." : "Everyone has been answered."}</li>
            ) : null}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
