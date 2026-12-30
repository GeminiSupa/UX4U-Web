"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLiveAlerts } from "@/components/LiveAlerts";
import { logout } from "@/lib/actions";
import { DeskAppShell } from "@/components/DeskAppShell";
import { RunningTimer } from "@/components/RunningTimer";
import { SiteBadge } from "@/components/SiteBadge";

export type DeskLink = {
  href: string;
  label: string;
  badge?: number;
  /** Set on links that open the posts of one website. */
  site?: string;
};
export type DeskGroup = { label: string; links: DeskLink[] };

const Count = ({ value, className = "" }: { value: number; className?: string }) => (
  <span className={`grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-semibold text-ink ${className}`}>
    {value > 99 ? "99+" : value}
    <span className="sr-only"> unread</span>
  </span>
);

export function Desk({
  children,
  groups,
  who,
  canWrite,
  unread: unreadAtLoad = 0,
  access,
  timer = null
}: {
  children: React.ReactNode;
  groups: DeskGroup[];
  who: { name: string; role: string; setup: boolean };
  /** May write posts, so the write buttons are shown. */
  canWrite: boolean;
  unread?: number;
  /** What this person could open when the menu was drawn. */
  access: string;
  timer?: { startedAt: string; title: string } | null;
}) {
  const path = usePathname();
  const site = useSearchParams().get("site") || "";
  const menu = useRef<HTMLDialogElement>(null);
  const { unread, toast } = useLiveAlerts(unreadAtLoad, access, !who.setup);
  const links = groups.flatMap((group) => group.links);
  const matches = (href: string) => (href === "/dashboard" ? path === href : path === href || path.startsWith(`${href}/`));
  const inPosts = path.startsWith("/dashboard/posts") && !path.startsWith("/dashboard/posts/autopilot");
  // Only the most specific link lights up: one website before "All posts", projects before tasks.
  const best =
    (inPosts && links.find((link) => link.site && link.site === site)?.href) ||
    links.filter((link) => !link.site && matches(link.href)).map((link) => link.href).sort((a, b) => b.length - a.length)[0];
  const has = (href: string) => links.some((link) => link.href === href);
  const waiting = links.reduce((sum, link) => sum + (link.badge || 0), 0);

  // The menu closes itself once a page has been chosen.
  useEffect(() => menu.current?.close(), [path, site]);

  // Phone tab bar: the screens people open most, limited to what this person can see. The rest is under Menu.
  const tabs = [
    { href: "/dashboard", label: "Home", icon: "home", show: true },
    { href: "/dashboard/posts", label: "Posts", icon: "posts", show: has("/dashboard/posts") },
    { href: "/dashboard/posts/new", label: "Write", icon: "write", show: canWrite },
    { href: "/dashboard/studio", label: "Content", icon: "studio", show: !canWrite && has("/dashboard/studio") },
    { href: "/dashboard/tasks", label: "Tasks", icon: "tasks", show: has("/dashboard/tasks") },
    { href: "/dashboard/feed", label: "Feed", icon: "feed", show: !canWrite && has("/dashboard/feed") }
  ].filter((tab) => tab.show);
  // Someone without those screens gets the ones they do have, in menu order.
  for (const link of links) {
    if (tabs.length >= 4) break;
    if (TAB_ICONS[link.href] && !tabs.some((tab) => tab.href === link.href)) tabs.push({ href: link.href, label: link.label, icon: TAB_ICONS[link.href], show: true });
  }
  const tabOn = tabs.map((tab) => tab.href).filter(matches).sort((a, b) => b.length - a.length)[0];

  const bell = !who.setup ? (
    <Link
      href="/dashboard/notifications"
      className={`relative grid h-11 w-11 place-items-center rounded-full hover:bg-white/10 ${matches("/dashboard/notifications") ? "text-lime" : "text-paper/75"}`}
      aria-label={unread ? `${unread} unread notifications` : "Notifications"}
    >
      <Icon name="bell" size={20} />
      {unread ? <Count value={unread} className="absolute right-0.5 top-0.5" /> : null}
    </Link>
  ) : null;

  const account = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm lg:block lg:space-y-1.5">
      <Link href="/dashboard/account" className={`block py-1 lg:py-0 ${matches("/dashboard/account") ? "text-lime" : "text-paper hover:text-lime"}`}>
        <span className="block">{who.name}</span>
        <span className="block text-xs text-paper/60">{who.setup ? "Setup sign-in" : who.role === "owner" ? "Owner" : "Member"} · Account</span>
      </Link>
      <div className="flex gap-2 lg:gap-4">
        <Link href="/" className="rounded-full border border-white/15 px-3 py-2 text-xs text-paper/75 hover:text-paper lg:border-0 lg:p-0">View the site</Link>
        <form action={logout}>
          <button className="rounded-full border border-white/15 px-3 py-2 text-xs text-paper/75 hover:text-paper lg:border-0 lg:p-0" type="submit">Sign out</button>
        </form>
      </div>
    </div>
  );

  const sections = (phone: boolean) =>
    groups.map((group) => (
      <div key={group.label || "top"} className={phone ? "mt-5 first:mt-0" : "mt-3 first:mt-0"}>
        {group.label ? <p className="px-3 pb-1 text-xs text-paper/50">{group.label}</p> : null}
        <ul className={phone ? "grid grid-cols-2 gap-1.5" : ""}>
          {group.links.map(({ href, label, badge, site: linkSite }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={href === best ? "page" : undefined}
                onClick={() => menu.current?.close()}
                className={`flex items-center gap-2 rounded-lg px-3 text-sm ${phone ? "min-h-12 bg-white/[0.06] leading-tight" : "py-1"} ${
                  href === best ? "bg-white/10 text-lime" : "text-paper/80 hover:bg-white/5"
                }`}
              >
                {linkSite ? <SiteBadge site={linkSite} size="sm" /> : null}
                <span className="min-w-0 flex-1">{label}</span>
                {badge ? <Count value={badge} /> : null}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    ));

  return (
    <div className="desk min-h-screen bg-[#f6f4ef] text-ink lg:grid lg:grid-cols-[208px_minmax(0,1fr)]">
      {/* Phone: one slim bar that stays in place. */}
      <header className="sticky top-0 z-30 bg-ink pt-[env(safe-area-inset-top)] text-paper lg:hidden">
        <div className="flex h-[3.25rem] items-center gap-1 pl-4 pr-1">
          <Link href="/dashboard" className="mr-auto py-2"><img src="/logo-on-dark.png" alt="UX4U dashboard home" className="h-6 w-auto" /></Link>
          {has("/dashboard/chat") ? (
            <Link href="/dashboard/chat" aria-label="Team chat" className={`grid h-11 w-11 place-items-center rounded-full ${matches("/dashboard/chat") ? "text-lime" : "text-paper/75"}`}>
              <Icon name="chat" size={20} />
            </Link>
          ) : null}
          {bell}
        </div>
      </header>

      {/* Computer: the whole menu down the side. */}
      <aside className="hidden bg-ink text-paper lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="flex items-center justify-between py-2 pl-4 pr-2">
          <Link href="/dashboard"><img src="/logo-on-dark.png" alt="UX4U dashboard home" className="h-6 w-auto" /></Link>
          {bell}
        </div>
        {canWrite ? (
          <div className="px-3 pb-3">
            <Link href="/dashboard/posts/new" className="flex items-center justify-center gap-2 rounded-lg bg-lime px-3 py-2 text-sm font-medium text-ink hover:brightness-95">
              <Icon name="write" size={16} /> Write a post
            </Link>
          </div>
        ) : null}
        {timer ? <div className="px-3 pb-3"><RunningTimer startedAt={timer.startedAt} title={timer.title} /></div> : null}
        <nav aria-label="Dashboard" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 [color-scheme:dark] [scrollbar-width:thin]">{sections(false)}</nav>
        <div className="border-t border-white/10 px-4 py-3">{account}</div>
      </aside>

      <div className="min-w-0 px-4 py-4 pb-28 sm:px-5 lg:px-6 lg:pb-6">
        {timer ? <div className="mb-4 rounded-lg bg-ink text-paper lg:hidden"><RunningTimer startedAt={timer.startedAt} title={timer.title} /></div> : null}
        {children}
      </div>
      {toast}
      <DeskAppShell />

      <nav
        aria-label="Quick links"
        className="desk-tabs fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink pb-[env(safe-area-inset-bottom)] text-paper lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg">
          {tabs.map((tab) => (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={tab.href === tabOn ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${tab.href === tabOn ? "text-lime" : "text-paper/70"}`}
              >
                {tab.icon === "write" ? (
                  <span className="grid h-7 w-11 place-items-center rounded-full bg-lime text-ink"><Icon name="write" size={18} /></span>
                ) : (
                  <Icon name={tab.icon} size={22} />
                )}
                {tab.label}
              </Link>
            </li>
          ))}
          <li className="flex-1">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => menu.current?.showModal()}
              className="relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] text-paper/70"
            >
              <Icon name="menu" size={22} />
              Menu
              {waiting ? <Count value={waiting} className="absolute left-1/2 top-1.5 ml-1.5" /> : null}
            </button>
          </li>
        </ul>
      </nav>

      <dialog ref={menu} aria-label="Menu" className="m-0 h-dvh max-h-none w-full max-w-none bg-ink [color-scheme:dark] p-0 text-paper lg:hidden">
        <div className="sticky top-0 z-10 bg-ink pt-[env(safe-area-inset-top)]">
          <div className="flex h-[3.25rem] items-center justify-between pl-4 pr-2">
            <p className="text-base font-medium">Menu</p>
            <button type="button" onClick={() => menu.current?.close()} className="min-h-11 rounded-full px-4 text-sm text-paper/80">Close</button>
          </div>
        </div>
        <nav aria-label="All pages" className="px-3 pb-5">{sections(true)}</nav>
        <div className="border-t border-white/10 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">{account}</div>
      </dialog>
    </div>
  );
}

function Icon({ name, size }: { name: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** Pages that may fill an empty place in the phone tab bar. Their names fit under an icon. */
const TAB_ICONS: Record<string, string> = {
  "/dashboard/inquiries": "inbox",
  "/dashboard/sales": "people",
  "/dashboard/opportunities": "search",
  "/dashboard/leads": "people",
  "/dashboard/phone": "phone",
  "/dashboard/feed": "feed",
  "/dashboard/work": "clock",
  "/dashboard/careers": "people",
  "/dashboard/careers/applicants": "people",
  "/dashboard/analytics": "chart"
};

const ICONS: Record<string, React.ReactNode> = {
  home: <><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
  posts: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
  write: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  feed: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 8h10M7 12h10M7 16h6" /></>,
  tasks: <><path d="m9 11 3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  studio: <><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="10" rx="1.5" /><rect x="17" y="4" width="4" height="13" rx="1.5" /></>,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  inbox: <><path d="M3 13h5l2 3h4l2-3h5" /><path d="M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z" /></>,
  people: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M16 4.5a4 4 0 0 1 0 7M18.5 15a7 7 0 0 1 3.5 6" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>
};
