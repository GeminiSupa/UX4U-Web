"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/actions";
import { RunningTimer } from "@/components/RunningTimer";
import { DeskAppShell } from "@/components/DeskAppShell";

export type DeskLink = { href: string; label: string; child?: boolean; badge?: number };

export function Desk({
  children,
  links,
  who,
  unread = 0,
  timer = null
}: {
  children: React.ReactNode;
  links: DeskLink[];
  who: { name: string; role: string; setup: boolean };
  unread?: number;
  timer?: { startedAt: string; title: string } | null;
}) {
  const path = usePathname();
  const matches = (href: string) => (href === "/dashboard" ? path === href : path === href || path.startsWith(`${href}/`));
  // Only the most specific nav link lights up (e.g. Projects, not also Tasks).
  const best = links.map((link) => link.href).filter(matches).sort((a, b) => b.length - a.length)[0];
  const active = (href: string) => (links.some((link) => link.href === href) ? href === best : matches(href));
  // Phone tab bar: the screens people open most, limited to what this person can see.
  const has = (href: string) => links.some((link) => link.href === href);
  const tabs = [
    { href: "/dashboard", label: "Home", icon: "home", badge: 0, show: true },
    { href: "/dashboard/feed", label: "Feed", icon: "feed", badge: 0, show: has("/dashboard/feed") },
    { href: "/dashboard/tasks", label: "Tasks", icon: "tasks", badge: 0, show: has("/dashboard/tasks") },
    { href: "/dashboard/chat", label: "Chat", icon: "chat", badge: 0, show: has("/dashboard/chat") },
    { href: "/dashboard/notifications", label: "Alerts", icon: "bell", badge: unread, show: !who.setup }
  ].filter((tab) => tab.show);
  return (
    <div className="desk min-h-screen bg-[#f6f4ef] text-ink lg:grid lg:grid-cols-[196px_minmax(0,1fr)]">
      <aside className="flex flex-col bg-ink pt-[env(safe-area-inset-top)] text-paper lg:sticky lg:top-0 lg:h-screen lg:pt-0">
        <div className="flex items-center justify-between px-4 py-3">
          <div>
            <img src="/logo-on-dark.png" alt="UX4U" className="h-6 w-auto" />
            <p className="mt-0.5 text-xs text-paper/60">Studio desk</p>
          </div>
          {!who.setup ? (
            <Link
              href="/dashboard/notifications"
              className={`relative rounded-full p-2 hover:bg-white/10 ${active("/dashboard/notifications") ? "text-lime" : "text-paper/75"}`}
              aria-label={unread ? `${unread} unread notifications` : "Notifications"}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unread ? (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-semibold text-ink">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </Link>
          ) : null}
        </div>
        {timer ? (
          <div className="px-3 pb-3">
            <RunningTimer startedAt={timer.startedAt} title={timer.title} />
          </div>
        ) : null}
        <nav className="flex gap-1 overflow-x-auto px-2 pb-3 lg:block lg:min-h-0 lg:flex-1 lg:space-y-px lg:overflow-y-auto">
          {links.map(({ href, label, child, badge }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center justify-between gap-2 whitespace-nowrap rounded px-3 py-2 text-sm lg:py-1 ${child ? "lg:ml-3 lg:text-xs" : ""} ${
                active(href) ? "bg-white/10 text-lime" : "text-paper/75 hover:bg-white/5"
              }`}
            >
              {label}
              {badge ? (
                <span className="relative grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-semibold text-ink">
                  {badge > 99 ? "99+" : badge}
                  <span className="sr-only"> unread</span>
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap gap-4 px-4 pb-3 text-sm text-paper/70 lg:block lg:space-y-1.5 lg:border-t lg:border-white/10 lg:py-3">
          <Link href="/dashboard/account" className={`block ${active("/dashboard/account") ? "text-lime" : "hover:text-paper"}`}>
            <span className="block text-paper">{who.name}</span>
            <span className="block text-xs text-paper/50">{who.setup ? "Setup sign-in" : who.role === "owner" ? "Owner" : "Member"} · Account</span>
          </Link>
          <Link href="/" className="block text-xs text-paper/60 hover:text-paper">
            View the site
          </Link>
          <form action={logout}>
            <button className="text-xs text-paper/60 hover:text-paper" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 px-4 py-4 pb-28 sm:px-5 lg:px-6 lg:pb-6">{children}</div>
      <DeskAppShell />
      {tabs.length ? (
        <nav
          aria-label="Quick links"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink/95 pb-[env(safe-area-inset-bottom)] text-paper backdrop-blur lg:hidden"
        >
          <ul className="mx-auto flex max-w-lg">
            {tabs.map((tab) => {
              const on = matches(tab.href);
              return (
                <li key={tab.href} className="flex-1">
                  <Link
                    href={tab.href}
                    aria-current={on ? "page" : undefined}
                    className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? "text-lime" : "text-paper/65"}`}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      {ICONS[tab.icon]}
                    </svg>
                    {tab.label}
                    {tab.badge ? (
                      <span className="absolute left-1/2 top-1.5 ml-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-semibold text-ink">
                        {tab.badge > 99 ? "99+" : tab.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  home: <><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
  feed: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 8h10M7 12h10M7 16h6" /></>,
  tasks: <><path d="m9 11 3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>
};
