import { Desk, type DeskLink } from "@/components/Desk";
import { can, visibleAreas } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { unreadInquiries } from "@/lib/inbox";
import { runningEntry, unreadCount } from "@/lib/team";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const links: DeskLink[] = [{ href: "/dashboard", label: "Overview" }];
  for (const area of visibleAreas(user)) {
    links.push({ href: area.href, label: area.label });
    if (area.id === "tasks") {
      links.push({ href: "/dashboard/feed", label: "Team feed", child: true });
      links.push({ href: "/dashboard/tasks/projects", label: "Projects", child: true });
      links.push({ href: "/dashboard/updates", label: "Weekly updates", child: true });
      links.push({ href: "/dashboard/work", label: "Timesheets", child: true });
    }
    if (area.id === "careers") {
      links.push({ href: "/dashboard/careers/applicants", label: "Applicants", child: true });
    }
    if (area.id === "posts") {
      links.push({ href: "/dashboard/posts/autopilot", label: "Growth Autopilot", child: true });
    }
  }
  if (user.role === "owner") links.push({ href: "/dashboard/users", label: "People & access" });
  const [unread, running, inquiries] = await Promise.all([
    user.bootstrap ? 0 : unreadCount(user.id),
    !user.bootstrap && can(user, "tasks", "view") ? runningEntry(user.id) : null,
    can(user, "inquiries", "view") ? unreadInquiries() : 0
  ]);
  const inbox = links.find((link) => link.href === "/dashboard/inquiries");
  if (inbox) inbox.badge = inquiries;
  return (
    <Desk
      links={links}
      who={{ name: user.name || user.email || "Owner", role: user.role, setup: Boolean(user.bootstrap) }}
      unread={unread}
      timer={running ? { startedAt: running.started_at, title: running.task_title || "General work" } : null}
    >
      {children}
    </Desk>
  );
}
