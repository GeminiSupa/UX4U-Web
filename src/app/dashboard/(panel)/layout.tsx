import { MailPulse } from "@/components/CheckMail";
import { Desk, type DeskGroup } from "@/components/Desk";
import { can, type Area } from "@/lib/access";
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
    !user.bootstrap && can(user, "tasks", "view") ? runningEntry(user.id) : null,
    can(user, "inquiries", "view") ? unreadInquiries() : 0,
    can(user, "leads", "view") ? newOpportunities() : 0,
    can(user, "leads", "view") ? waitingAnswers() : 0,
    can(user, "content", "edit") ? reviewCount() : 0
  ]);

  // Grouped by what someone comes to do. Links a person may not open are left out.
  const menu: { label: string; links: { area?: Area; href: string; label: string; site?: string; badge?: number }[] }[] = [
    { label: "", links: [{ href: "/dashboard", label: "Home" }] },
    {
      label: "Posts by website",
      links: [
        { area: "posts", href: "/dashboard/posts", label: "All posts" },
        ...POST_SITES.map((site) => ({ area: "posts" as const, href: `/dashboard/posts?site=${site.id}`, label: site.name, site: site.id })),
        { area: "posts", href: "/dashboard/posts/autopilot", label: "Growth Autopilot" }
      ]
    },
    {
      label: "Customers",
      links: [
        { area: "inquiries", href: "/dashboard/inquiries", label: "Inbox", badge: inquiries },
        { area: "leads", href: "/dashboard/sales", label: "Sales rep", badge: answers },
        { area: "leads", href: "/dashboard/opportunities", label: "Opportunities", badge: opportunities },
        { area: "leads", href: "/dashboard/leads", label: "Leads" },
        { area: "directory", href: "/dashboard/directory", label: "Find businesses" },
        ...(can(user, "leads", "edit") || can(user, "inquiries", "edit")
          ? [{ href: "/dashboard/phone", label: "Phone link" }]
          : [])
      ]
    },
    {
      label: "Team work",
      links: [
        { area: "tasks", href: "/dashboard/tasks", label: "Tasks" },
        { area: "tasks", href: "/dashboard/tasks/projects", label: "Work projects" },
        { area: "content", href: "/dashboard/studio", label: "Content studio", badge: reviews },
        { area: "tasks", href: "/dashboard/feed", label: "Team feed" },
        { area: "chat", href: "/dashboard/chat", label: "Team chat" },
        { area: "tasks", href: "/dashboard/updates", label: "Weekly updates" },
        { area: "tasks", href: "/dashboard/work", label: "Timesheets" }
      ]
    },
    {
      label: "UX4U website",
      links: [
        { area: "projects", href: "/dashboard/projects", label: "Case studies" },
        { area: "offers", href: "/dashboard/offers", label: "Offers" },
        { area: "team", href: "/dashboard/team", label: "Team page" },
        { area: "careers", href: "/dashboard/careers", label: "Careers" },
        { area: "careers", href: "/dashboard/careers/applicants", label: "Applicants" }
      ]
    },
    {
      label: "Reports",
      links: [
        { area: "analytics", href: "/dashboard/analytics", label: "Analytics" },
        { area: "trends", href: "/dashboard/trends", label: "Trend watch" }
      ]
    },
    { label: "Settings", links: user.role === "owner" ? [{ href: "/dashboard/users", label: "People & access" }] : [] }
  ];
  const groups: DeskGroup[] = menu
    .map(({ label, links }) => ({ label, links: links.filter((link) => !link.area || can(user, link.area, "view")).map(({ area: _area, ...link }) => link) }))
    .filter((group) => group.links.length);

  return (
    <Desk
      groups={groups}
      who={{ name: user.name || user.email || "Owner", role: user.role, setup: Boolean(user.bootstrap) }}
      canWrite={can(user, "posts", "edit")}
      unread={unread}
      timer={running ? { startedAt: running.started_at, title: running.task_title || "General work" } : null}
    >
      {mailboxConfigured() && (can(user, "inquiries", "view") || can(user, "careers", "view")) ? <MailPulse /> : null}
      {children}
    </Desk>
  );
}
