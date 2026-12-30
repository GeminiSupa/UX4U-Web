import Link from "next/link";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { bulkInquiries } from "@/lib/bulk-actions";
import { deleteInquiry, deleteSpam } from "@/lib/actions";
import type { Inquiry } from "@/lib/data";
import { emailStatus, isEmailAddress } from "@/lib/email";
import { inboxReady, listInquiries, sentEmails } from "@/lib/inbox";
import { setInquiryFlag, setInquirySpam } from "@/lib/mail-actions";
import { COMPANY_NAME } from "@/lib/site";
import { deskTime, shortTime } from "@/lib/time";
import { control } from "@/lib/ui";
import { mailboxState } from "@/lib/mailbox";
import { getAllJobs } from "@/lib/careers";
import { inquiryToApplicant, inquiryToLead } from "@/lib/crm-actions";
import { COMPANY_EMAIL } from "@/lib/site";
import { AddTask } from "@/components/crm/AddTask";
import { Related } from "@/components/crm/Related";
import { BulkBar, Pick, SelectAll } from "@/components/BulkBar";
import { CheckMail } from "@/components/CheckMail";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { EmailStatus } from "@/components/EmailStatus";
import { MarkRead } from "@/components/MarkRead";
import { ReplyBox, type ReplyTemplate } from "@/components/ReplyBox";
import { SentEmails } from "@/components/SentEmails";
import { SendMessageButton } from "@/components/relay/SendMessageButton";
import { PillToggle } from "@/components/ToggleForm";
import { SubmitButton } from "@/components/SubmitButton";
import { ViewOnly } from "@/components/ViewOnly";

export const dynamic = "force-dynamic";
// Leaves room for a slow mail server.
export const maxDuration = 60;

const LIST = "bulk-inquiries";

const VIEWS = [
  ["open", "Open"],
  ["unread", "Unread"],
  ["starred", "Starred"],
  ["done", "Done"],
  ["automatic", "Automatic"],
  ["all", "All"],
  ["spam", "Spam"]
] as const;
type View = (typeof VIEWS)[number][0];

function inView(item: Inquiry, view: View) {
  if (view === "spam") return Boolean(item.spam);
  if (item.spam) return false;
  if (view === "all") return true;
  // Newsletters and receipts stay out of the way, but nothing is hidden: they are here and under All.
  if (view === "automatic") return Boolean(item.automatic);
  if (item.automatic) return false;
  if (view === "done") return Boolean(item.done);
  if (view === "starred") return Boolean(item.starred);
  if (view === "unread") return !item.done && !item.read_at;
  return !item.done;
}

/** Older rows carry the phone number at the end of the message. */
function withPhone(item: Inquiry): Inquiry {
  if (item.phone) return item;
  const match = item.message.match(/\n\nPhone \/ WhatsApp: ([^\n]+)$/);
  return match ? { ...item, phone: match[1].trim(), message: item.message.slice(0, match.index).trimEnd() } : { ...item, phone: "" };
}

function phoneLinks(item: Inquiry) {
  const dial = item.phone.replace(/[^\d+]/g, "");
  // Local Pakistani numbers (0349...) need the country code for WhatsApp.
  const whatsapp = item.phone.replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "92");
  const message = `Hi ${item.name}, thanks for contacting ${COMPANY_NAME} about ${item.service || "your inquiry"}.`;
  return {
    call: dial ? `tel:${dial}` : "",
    whatsapp: whatsapp.length >= 10 ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}` : ""
  };
}

function templatesFor(item: Inquiry, sender: string): ReplyTemplate[] {
  const first = item.name.split(" ")[0];
  const subject = `Re: ${item.service || `your ${COMPANY_NAME} inquiry`}`;
  const thanks = item.source === "email" ? "Thank you for your email." : `Thanks for contacting ${COMPANY_NAME}.`;
  const sign = `Best,\n${sender}`;
  return [
    { label: "Blank", subject, body: `Hi ${first},\n\n${thanks}\n\n\n\n${sign}` },
    {
      label: "Book a call",
      subject,
      body: `Hi ${first},\n\n${thanks} The quickest way to see if we are a good fit is a 20-minute call.\n\nCould you send two or three times that suit you this week, with your time zone?\n\n${sign}`
    },
    {
      label: "Ask for details",
      subject,
      body: `Hi ${first},\n\n${thanks} To give you a useful answer, could you tell us:\n\n1. What you have today (a website, a design, an idea)\n2. What you want it to do for you\n3. When you need it, and a rough budget\n\n${sign}`
    }
  ];
}

export default async function InquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireArea("inquiries", "view");
  const canEdit = can(user, "inquiries", "edit");
  const query = await searchParams;
  const [{ rows, failed }, ready, mailbox] = await Promise.all([listInquiries(), inboxReady(), mailboxState()]);
  const all = rows.map(withPhone);
  const spamReady = rows.length > 0 && rows[0].spam !== undefined;
  const view = (ready && VIEWS.find(([id]) => id === query.view)?.[0]) || (ready ? "open" : "all");
  const find = (query.q || "").trim().toLowerCase();
  const shown = all.filter(
    (item) =>
      inView(item, view) &&
      (!find || [item.name, item.email, item.phone, item.company, item.service, item.message].join(" ").toLowerCase().includes(find))
  );
  // An open message stays open after it leaves the current view, for example when it is marked done.
  const selected = all.find((item) => item.id === query.id) || null;
  const current = selected || shown[0] || null;
  const emails = current && ready ? await sentEmails("inquiry", current.id) : [];
  const status = emailStatus();
  const seesLeads = can(user, "leads", "edit");
  const movesApplicants = canEdit && can(user, "applicants", "edit") && current?.source === "email" && !current.spam;
  const jobs = movesApplicants ? (await getAllJobs()).filter((job) => job.status !== "draft") : [];
  const links = current ? phoneLinks(current) : null;

  const href = (next: { view?: string; id?: string }) => {
    const params = new URLSearchParams();
    params.set("view", next.view || view);
    if (query.q) params.set("q", query.q);
    if (next.id) params.set("id", next.id);
    return `/dashboard/inquiries?${params}`;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl">Inbox</h1>
          <p className="mt-1 text-sm text-ink/65">{mailbox.everything ? `Contact form messages and every email to ${COMPANY_EMAIL}.` : "Contact form messages."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ready && mailbox.configured ? <CheckMail checked={mailbox.checkedAt ? shortTime(mailbox.checkedAt) : ""} /> : null}
          <EmailStatus connected={status.connected} from={status.from} missing={status.missing} owner={user.role === "owner"} />
        </div>
      </div>
      <ViewOnly show={!canEdit} />
      {ready && mailbox.error ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">New email is not coming in. {mailbox.error}</p> : null}
      {ready && !mailbox.configured ? (
        <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Emails to {COMPANY_EMAIL} cannot come in yet. {user.role === "owner" ? <>In Vercel, add <code>SMTP_USER</code> and <code>SMTP_PASS</code> (the address and password of that mailbox), then redeploy.</> : "Ask an owner to connect the mailbox."}
        </p>
      ) : null}
      {ready && !mailbox.everything && !failed ? (
        <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Emails from new people are not shown yet. {user.role === "owner" ? <>Run <code>supabase/crm.sql</code> in the Supabase SQL editor to turn this on.</> : "Ask an owner to turn it on."}
        </p>
      ) : null}
      {query.saved === "task" ? <p role="status" className="mt-3 text-sm text-moss">Task added.</p> : null}
      {query.deleted ? <p className="mt-3 rounded-lg bg-moss/10 px-3 py-1.5 text-sm text-moss">Deleted. Emails stay in the mailbox itself.</p> : null}
      {query.error ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-1.5 text-sm text-red-800">{query.error === "cv" ? "The CV could not be saved. Run supabase/careers.sql once, then try again." : "That change could not be saved. Try again."}</p> : null}
      {failed ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-1.5 text-sm text-red-800">Could not load inquiries from the database. This does not mean there are none.</p> : null}
      {!ready && !failed ? (
        <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          Run <code>supabase/inbox.sql</code> in the Supabase SQL editor to turn on read, star, done, saved replies and customers&rsquo; answers.
        </p>
      ) : null}

      {ready && rows.length && !spamReady ? (
        <details className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <summary className="cursor-pointer font-medium">The Spam tab is not set up</summary>
          <p className="mt-2">Run <code>supabase/inbox.sql</code> again in the Supabase SQL editor to turn it on.</p>
        </details>
      ) : null}
      {view === "spam" ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink/60">
          <p>Held without alerting anyone. If a real customer is here, open the message and click Not spam.</p>
          {canEdit && all.some((item) => item.spam) ? (
            <form action={deleteSpam}>
              <ConfirmSubmit label="Delete all spam" question={`Delete all ${all.filter((item) => item.spam).length} spam messages? This cannot be undone.`} className="text-red-800 hover:underline" />
            </form>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <nav className="flex flex-wrap gap-1.5 text-xs" aria-label="Filter messages">
          {(ready ? VIEWS.filter(([id]) => (id !== "spam" || spamReady) && (id !== "automatic" || mailbox.everything)) : VIEWS.filter(([id]) => id === "all")).map(([id, label]) => (
            <Link key={id} href={href({ view: id })} aria-current={view === id ? "page" : undefined} className={`rounded-full px-2.5 py-1 ${view === id ? "bg-ink text-paper" : "border border-ink/15 bg-white"}`}>
              {label} {all.filter((item) => inView(item, id)).length}
            </Link>
          ))}
        </nav>
        <form method="get" className="flex w-full gap-1.5 sm:w-auto">
          <input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={query.q || ""} aria-label="Search messages" placeholder="Search" className="min-w-0 flex-1 rounded-full sm:w-40 sm:flex-none border border-ink/15 bg-white px-3 py-1 text-xs" />
          <button type="submit" className="rounded-full border border-ink/15 bg-white px-3 py-1 text-xs">Search</button>
        </form>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[270px_minmax(0,1fr)]">
        <div className={`min-w-0 self-start lg:sticky lg:top-4 lg:block ${selected ? "hidden" : ""}`}>
        {canEdit && shown.length ? <div className="pl-3"><SelectAll list={LIST} /></div> : null}
        <ul className="divide-y divide-ink/5 overflow-y-auto rounded-xl border border-ink/10 bg-white lg:max-h-[calc(100vh-5rem)]">
          {shown.map((item) => {
            const unread = ready && !item.read_at && !item.done && !item.spam;
            return (
              <li key={item.id} className={`flex border-l-2 hover:bg-ink/[0.03] ${current?.id === item.id ? "border-moss bg-moss/[0.06]" : "border-transparent"}`}>
                {canEdit ? <span className="flex py-2.5 pl-3"><Pick list={LIST} value={item.id} label={`the message from ${item.name}`} /></span> : null}
                <Link
                  href={href({ id: item.id })}
                  aria-current={current?.id === item.id ? "true" : undefined}
                  className="block min-w-0 flex-1 px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2">
                    {unread ? <span className="relative h-2 w-2 shrink-0 rounded-full bg-moss"><span className="sr-only">Unread</span></span> : null}
                    <span className={`min-w-0 flex-1 truncate ${unread ? "font-semibold" : ""}`}>{item.name}</span>
                    {item.starred ? <span className="text-amber-500" aria-label="Starred">★</span> : null}
                    <span className="shrink-0 text-xs text-ink/45">{shortTime(item.last_at || item.created_at)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-xs text-ink/50">
                    {item.source === "email" ? <span className="shrink-0 rounded bg-ink/5 px-1 text-[11px]">Email</span> : null}
                    <span dir="auto" className="min-w-0 flex-1 truncate text-left">{item.service ? `${item.service}: ` : ""}{item.message}</span>
                    {item.done ? <span className="shrink-0">Done</span> : item.replied_at ? <span className="shrink-0 text-moss">Replied</span> : null}
                  </span>
                </Link>
              </li>
            );
          })}
          {!shown.length && !failed ? <li className="px-3 py-8 text-center text-sm text-ink/50">{all.length ? "Nothing here." : "No messages yet."}</li> : null}
        </ul>
        </div>

        {current && links ? (
          <section className={`min-w-0 flex-col gap-3 lg:flex ${selected ? "flex" : "hidden"}`} aria-label={`Conversation with ${current.name}`}>
            {selected ? <Link href={href({})} className="text-xs text-ink/60 lg:hidden">← Inbox</Link> : null}
            {ready && canEdit && selected ? <MarkRead key={`read-${selected.id}`} id={selected.id} needed={!selected.read_at} /> : null}
            <article className="rounded-xl border border-ink/10 bg-white p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="font-medium">{current.name}</h2>
                <p className="text-xs text-ink/45">{deskTime(current.created_at)}</p>
              </div>
              <p className="mt-0.5 break-words text-xs text-ink/60">
                {[current.email, current.phone, current.company, current.service].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                {canEdit && isEmailAddress(current.email) ? <a className="inline-flex h-8 items-center rounded-full bg-ink px-3 text-paper" href="#reply">Reply</a> : null}
                {links.whatsapp ? <a className="inline-flex h-8 items-center rounded-full bg-moss px-3 text-white" href={links.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a> : null}
                {links.call ? <a className="inline-flex h-8 items-center rounded-full border border-ink/15 px-3" href={links.call}>Call</a> : null}
                {canEdit && current.phone && can(user, "phone", "edit") ? (
                  <SendMessageButton
                    phone={current.phone}
                    whatsapp={current.phone.replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "92")}
                    name={current.name}
                    about={{ kind: "inquiry", id: current.id }}
                    className="inline-flex h-8 items-center rounded-full border border-ink/15 px-3"
                  />
                ) : null}
                {ready ? (
                  <>
                    <PillToggle action={setInquiryFlag} fields={{ id: current.id, flag: "done" }} on={Boolean(current.done)} disabled={!canEdit} label={current.done ? "Reopen" : "Mark done"}>
                      ✓ Done
                    </PillToggle>
                    <PillToggle action={setInquiryFlag} fields={{ id: current.id, flag: "starred" }} on={Boolean(current.starred)} disabled={!canEdit} label={current.starred ? "Remove star" : "Star"}>
                      ★ Star
                    </PillToggle>
                    <PillToggle action={setInquiryFlag} fields={{ id: current.id, flag: "read" }} on={Boolean(current.read_at)} disabled={!canEdit} label={current.read_at ? "Mark unread" : "Mark read"}>
                      Read
                    </PillToggle>
                  </>
                ) : null}
                {spamReady ? (
                  <PillToggle action={setInquirySpam} fields={{ id: current.id }} on={Boolean(current.spam)} disabled={!canEdit} label={current.spam ? "Not spam" : "Mark as spam"}>
                    {current.spam ? "Not spam" : "Spam"}
                  </PillToggle>
                ) : null}
                {seesLeads && !current.spam ? (
                  current.lead_id ? (
                    <Link href={`/dashboard/leads/${current.lead_id}`} className="inline-flex h-8 items-center rounded-full border border-ink/15 px-3">Open lead</Link>
                  ) : (
                    <form action={inquiryToLead}>
                      <input type="hidden" name="id" value={current.id} />
                      <button type="submit" className="inline-flex h-8 items-center rounded-full border border-ink/15 px-3 hover:bg-ink/5">Save as lead</button>
                    </form>
                  )
                ) : null}
                {canEdit ? (
                  <form action={deleteInquiry} className="ml-auto">
                    <input type="hidden" name="id" value={current.id} />
                    <ConfirmSubmit label="Delete" question={`Delete the conversation with ${current.name} from the dashboard? This cannot be undone. Emails stay in the mailbox.`} className="h-8 px-2 text-red-800 hover:underline" />
                  </form>
                ) : null}
              </div>
              {current.spam ? <p className="mt-2 text-xs text-amber-900">Spam: {current.spam_reason || "marked by the team"}</p> : null}
              {/* An email is shown in full, with its attachments, in the conversation below. */}
              {current.source !== "email" || !emails.length ? <p dir="auto" className="mt-3 whitespace-pre-wrap break-words border-t border-ink/5 pt-3 text-left text-sm leading-relaxed text-ink/85">{current.message}</p> : null}
              {movesApplicants ? (
                <details className="mt-3 border-t border-ink/5 pt-2 text-sm">
                  <summary className="cursor-pointer py-1 text-ink/70">Is this a job application?</summary>
                  <form action={inquiryToApplicant} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={current.id} />
                    <label className="min-w-0 flex-1 sm:max-w-xs">
                      For which job
                      <select name="job" className={control} defaultValue="">
                        <option value="">General application</option>
                        {jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
                      </select>
                    </label>
                    <SubmitButton label="Move to Applicants" pendingLabel="Moving" dark />
                  </form>
                  <p className="mt-1.5 text-xs text-ink/60">The whole conversation moves, with the CV if one is attached.</p>
                </details>
              ) : null}
            </article>
            <SentEmails emails={emails} />
            {canEdit && isEmailAddress(current.email) ? (
              <ReplyBox
                key={current.id}
                kind="inquiry"
                refId={current.id}
                to={current.email}
                from={status.from}
                connected={status.connected}
                templates={templatesFor(current, user.bootstrap ? COMPANY_NAME : user.name || COMPANY_NAME)}
              />
            ) : null}
            {!current.spam && !current.automatic ? (
              <>
                <AddTask user={user} kind="inquiry" id={current.id} title={`Follow up with ${current.name}`} client={current.company || current.name} />
                <Related key={`related-${current.id}`} user={user} kind="inquiry" id={current.id} emails={current.email} phones={current.phone} leadId={current.lead_id} />
              </>
            ) : null}
            {!isEmailAddress(current.email) ? <p className="text-xs text-ink/55">No email address was left. Reply by WhatsApp or phone.</p> : null}
          </section>
        ) : null}
      </div>
      {canEdit ? (
        <BulkBar
          list={LIST}
          one="conversation"
          many="conversations"
          action={bulkInquiries}
          buttons={[
            ...(ready && view !== "spam" ? [view === "done" ? { do: "reopen", label: "Reopen" } : { do: "done", label: "Mark done" }, { do: "read", label: "Mark read" }, { do: "unread", label: "Mark unread" }] : []),
            ...(spamReady ? [view === "spam" ? { do: "clean", label: "Not spam" } : { do: "spam", label: "Spam", ask: "Move {n} to spam? Other messages from the same senders move too." }] : []),
            { do: "delete", label: "Delete", danger: true, ask: "Delete {n} and the replies? This cannot be undone." }
          ]}
        />
      ) : null}
    </div>
  );
}
