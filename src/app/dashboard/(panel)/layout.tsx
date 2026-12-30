import { MailPulse } from "@/components/CheckMail";
import { Desk, type DeskGroup, type DeskLink } from "@/components/Desk";
import { accessKey, AREA_GROUPS, can, visibleAreas, type Area, type AREAS } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { POST_SITES } from "@/lib/content-sites";
import { unreadInquiries } from "@/lib/inbox";
import { mailboxConfigured } from "@/lib/mailbox";
import { newOpportunities } from "@/lib/opportunities";
import { waitingAnswers } from "@/lib/sales/store";
import { reviewCount } from "@/lib/studio/store";
import { runningEntry, unreadCount } from "@/lib/team";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [unread, running, inquiries, opportunities, answers, reviews] = await Promise.all([
    user.bootstrap ? 0 : unreadCount(user.id),
    !user.bootstrap && (can(user, "tasks", "view") || can(user, "timesheets", "view")) ? runningEntry(user.id) : null,
    can(user, "inquiries", "view") ? unreadInquiries() : 0,
    can(user, "opportunities", "view") ? newOpportunities() : 0,
    can(user, "sales", "view") ? waitingAnswers() : 0,
    can(user, "content", "edit") ? reviewCount() : 0
  ]);

  // Made from the same list as the access choices, so every page in the menu can be given or withheld.
  const badges: Partial<Record<Area, number>> = { inquiries, sales: answers, opportunities, content: reviews };
  const links = (area: (typeof AREAS)[number]): DeskLink[] =>
    area.id === "posts"
      ? [{ href: area.href, label: "All posts" }, ...POST_SITES.map((site) => ({ href: `${area.href}?site=${site.id}`, label: site.name, site: site.id }))]
      : [{ href: area.href, label: area.label, badge: badges[area.id] }];
  const open = visibleAreas(user);
  const groups: DeskGroup[] = [
    { label: "", links: [{ href: "/dashboard", label: "Home" }] },
    ...AREA_GROUPS.map((label) => ({ label, links: open.filter((area) => area.group === label).flatMap(links) })),
    { label: "Settings", links: user.role === "owner" ? [{ href: "/dashboard/users", label: "People & access" }] : [] }
  ].filter((group) => group.links.length);

  return (
    <Desk
      groups={groups}
      who={{ name: user.name || user.email || "Owner", role: user.role, setup: Boolean(user.bootstrap) }}
      canWrite={can(user, "posts", "edit")}
      unread={unread}
      access={accessKey(user)}
      timer={running ? { startedAt: running.started_at, title: running.task_title || "General work" } : null}
    >
      {mailboxConfigured() && (can(user, "inquiries", "view") || can(user, "applicants", "view")) ? <MailPulse /> : null}
      {children}
    </Desk>
  );
}
