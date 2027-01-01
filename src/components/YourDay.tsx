import Link from "next/link";
import { can, type StaffUser } from "@/lib/access";
import { dayWork } from "@/lib/crm";
import { deskTime } from "@/lib/time";
import { dueWords, kindOf, nameOf, studioDay } from "@/lib/studio/shared";
import { piecesOf, reviewCount, STUDIO } from "@/lib/studio/store";
import { listTasks } from "@/lib/team";
import { weeklyUpdates } from "@/lib/workspace";
import { weekStart } from "@/lib/workspace-shared";

type Row = { key: string; href: string; title: string; what: string; when: string; urgent: boolean; order: string };

/** What one person has to do now, from tasks and content together. */
export async function YourDay({ user }: { user: StaffUser }) {
  const [seesTasks, seesContent] = [can(user, "tasks", "view"), can(user, "content", "view")];
  const today = studioDay();
  const [{ tasks }, pieces, contentReviews, weekly, work] = await Promise.all([
    seesTasks ? listTasks(user) : { tasks: [] },
    seesContent ? piecesOf(user.id) : [],
    can(user, "content", "edit") ? reviewCount() : 0,
    can(user, "updates", "view") ? weeklyUpdates(weekStart()) : null,
    dayWork(user, today)
  ]);
  const taskReviews = can(user, "tasks", "edit") ? tasks.filter((task) => task.status === "review").length : 0;
  const rows: Row[] = [
    ...tasks
      .filter((task) => task.assignee_id === user.id && (task.status === "todo" || task.status === "doing"))
      .map((task) => {
        const day = task.due_at ? studioDay(task.due_at) : null;
        const due = dueWords(day, "writing", today);
        // Tasks have a time as well as a day.
        const passed = Boolean(task.due_at && new Date(task.due_at).getTime() < Date.now());
        return { key: task.id, href: `/dashboard/tasks/${task.id}`, title: task.title, what: "Task", when: passed && due.tone !== "late" ? "Overdue" : due.text, urgent: passed, order: day || "9999" };
      }),
    ...pieces.map((piece) => {
      const due = dueWords(piece.due_on, piece.stage, today);
      return { key: piece.id, href: `${STUDIO}/${piece.id}`, title: nameOf(piece), what: kindOf(piece.kind).label, when: piece.returned ? "Sent back" : due.text, urgent: piece.returned || due.tone === "late", order: piece.returned ? "0" : piece.due_on || "9999" };
    }),
    ...work.interviews.map((item) => ({ key: `interview-${item.id}`, href: can(user, "applicants", "view") ? `/dashboard/careers/applicants/${item.id}` : /^https:\/\//i.test(item.where) ? item.where : "/dashboard", title: `${item.name}, ${item.job}`, what: "Interview", when: deskTime(item.at), urgent: studioDay(item.at) === today, order: studioDay(item.at) })),
    ...work.leads.map((item) => ({ key: `lead-${item.id}`, href: `/dashboard/leads/${item.id}`, title: item.name, what: "Lead", when: item.on < today ? "Follow-up late" : "Follow up today", urgent: item.on < today, order: item.on }))
  ].sort((a, b) => a.order.localeCompare(b.order));
  // The weekly update is asked for from Friday on.
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const owesUpdate = Boolean(weekly?.ready) && (weekday === 5 || weekday === 6 || weekday === 0) && !weekly!.updates.some((update) => update.user_id === user.id);
  const nudges = [
    ...(work.newApplicants ? [{ href: "/dashboard/careers/applicants?status=new", text: `${work.newApplicants} new applicant${work.newApplicants === 1 ? "" : "s"}` }] : []),
    ...(work.notTold ? [{ href: "/dashboard/careers/applicants?told=no", text: `${work.notTold} applicant${work.notTold === 1 ? " has" : "s have"} not heard from you` }] : []),
    ...(taskReviews ? [{ href: "/dashboard/tasks", text: `${taskReviews} task${taskReviews === 1 ? "" : "s"} to review` }] : []),
    ...(contentReviews ? [{ href: STUDIO, text: `${contentReviews} content piece${contentReviews === 1 ? "" : "s"} to review` }] : []),
    ...(owesUpdate ? [{ href: "/dashboard/updates", text: "Post your weekly update" }] : [])
  ];

  // Someone who only writes posts has no list here.
  if (!rows.length && !nudges.length && !seesTasks && !seesContent) return null;

  return (
    <section className="mt-5 max-w-5xl" aria-labelledby="your-day">
      <h2 id="your-day" className="mb-2 text-sm font-medium">Your day</h2>
      {nudges.length ? (
        <ul className="mb-2 flex flex-wrap gap-2 text-sm">
          {nudges.map((nudge) => <li key={nudge.href}><Link href={nudge.href} className="inline-flex items-center rounded-full bg-[#efe7fb] px-4 py-1.5 hover:brightness-95">{nudge.text} →</Link></li>)}
        </ul>
      ) : null}
      <ul className="divide-y divide-ink/5 rounded-xl border border-ink/10 bg-white">
        {rows.slice(0, 8).map((row) => (
          <li key={row.key}>
            <Link href={row.href} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm hover:bg-ink/[0.02]">
              <span className="w-16 shrink-0 text-xs text-ink/60">{row.what}</span>
              <span dir="auto" className="min-w-0 flex-1 truncate text-left font-medium">{row.title}</span>
              <span className={`shrink-0 text-xs ${row.urgent ? "font-medium text-red-800" : "text-ink/65"}`}>{row.when || "No date"}</span>
            </Link>
          </li>
        ))}
        {!rows.length ? <li className="px-3 py-5 text-center text-sm text-ink/65">Nothing is waiting for you.</li> : null}
      </ul>
      {rows.length > 8 ? <p className="mt-1.5 text-xs text-ink/65">and {rows.length - 8} more in {seesTasks ? <Link href="/dashboard/tasks?who=me" className="underline">Tasks</Link> : null}{seesTasks && seesContent ? " and " : null}{seesContent ? <Link href={`${STUDIO}?who=me`} className="underline">Content studio</Link> : null}</p> : null}
    </section>
  );
}
