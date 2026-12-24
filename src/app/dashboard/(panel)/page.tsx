import Link from "next/link";
import { AREAS, can } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { countRows, databaseReady, ensureSeed, getPosts, getProjects, getTeam } from "@/lib/data";
import { listInquiries } from "@/lib/inbox";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const query = await searchParams;
  const ready = await databaseReady();
  if (ready && user.role === "owner") await ensureSeed().catch(() => false);
  const sees = (area: Parameters<typeof can>[1]) => can(user, area, "view");
  const none = Promise.resolve([] as unknown[]);
  const [team, projects, posts, leads, inquiries, inbox] = await Promise.all([
    sees("team") ? getTeam(false) : none,
    sees("projects") ? getProjects(false) : none,
    sees("posts") ? getPosts(false) : none,
    ready && sees("leads") ? countRows("leads") : 0,
    ready && sees("inquiries") ? countRows("inquiries") : 0,
    ready && sees("inquiries") ? listInquiries() : null
  ]);
  const waiting = (inbox?.rows || []).filter((item) => !item.done && !item.replied_at).slice(0, 6);

  const stats = (
    [
      ["inquiries", "Inquiries", inquiries, "/dashboard/inquiries"],
      ["leads", "Leads", leads, "/dashboard/leads"],
      ["posts", "Journal", posts.length, "/dashboard/posts"],
      ["projects", "Projects", projects.length, "/dashboard/projects"],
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
          You do not have access to {deniedLabel}, or only have view access. Ask an owner if you need it.
        </p>
      ) : null}
      {!ready && user.role === "owner" ? (
        <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-sm">
          The database did not answer. If this is a new project, run supabase/schema.sql in the Supabase SQL editor.
          The public site is using the built-in studio copy until then.
        </p>
      ) : null}
      {stats.length ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {stats.map(([area, label, count, href]) => (
            <Link key={area} href={href} className="flex items-baseline justify-between rounded-xl border border-ink/10 bg-white px-3 py-2 hover:border-ink/25">
              <span className="text-sm text-ink/60">{label}</span>
              <span className="font-serif text-xl">{count}</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm text-ink/60">No areas are shared with you yet. An owner can give you access on the People page.</p>
      )}
      {inbox ? (
        <section className="mt-5 max-w-3xl">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-medium">Waiting for a reply</h2>
            <Link href="/dashboard/inquiries" className="text-xs text-moss">All inquiries</Link>
          </div>
          <ul className="mt-2 divide-y divide-ink/5 rounded-xl border border-ink/10 bg-white">
            {waiting.map((item) => (
              <li key={item.id}>
                <Link href={`/dashboard/inquiries?id=${item.id}`} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-ink/[0.02]">
                  <span className="w-32 shrink-0 truncate font-medium">{item.name}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-ink/55">{item.message}</span>
                  <span className="shrink-0 text-xs text-ink/45">{shortTime(item.created_at)}</span>
                </Link>
              </li>
            ))}
            {!waiting.length ? (
              <li className="px-3 py-5 text-center text-sm text-ink/50">{inbox.failed ? "Could not load inquiries." : "Everyone has been answered."}</li>
            ) : null}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
