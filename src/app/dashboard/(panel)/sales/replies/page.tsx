import Link from "next/link";
import { box, NeedsSetup, pill, SalesNav, small } from "@/components/sales/SalesNav";
import { StateForm } from "@/components/StateForm";
import { ViewOnly } from "@/components/ViewOnly";
import { can } from "@/lib/access";
import { aiConfigured } from "@/lib/ai";
import { requireArea } from "@/lib/auth";
import { splitQuoted } from "@/lib/mail-text";
import { sendAnswerNow, setOutcome, suggestAnswer } from "@/lib/sales/actions";
import { INTENTS, PROSPECT_STATUSES, type Intent, type Prospect, type SalesEmail } from "@/lib/sales/shared";
import { emailsFor, getSalesSettings, listAnswers, SALES, waitingAnswers } from "@/lib/sales/store";
import { deskTime } from "@/lib/time";
import { control } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function Outcome({ id, outcome, label }: { id: string; outcome: string; label: string }) {
  return (
    <form action={setOutcome}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="outcome" value={outcome} />
      <button type="submit" className={small}>{label}</button>
    </form>
  );
}

function Conversation({ reply, prospect, mails, canEdit, seesLeads, marked }: { reply: SalesEmail; prospect: Prospect; mails: SalesEmail[]; canEdit: boolean; seesLeads: boolean; marked: boolean }) {
  const thread = mails.filter((mail) => ["sent", "unknown", "received"].includes(mail.status) && mail.kind !== "bounce");
  const draft = mails.find((mail) => mail.kind === "answer" && mail.status === "draft");
  const over = prospect.status === "declined";
  const good = reply.intent === "interested" || reply.intent === "meeting";
  return (
    <li id={prospect.id} className={`rounded-xl border bg-white p-4 ${marked ? "border-moss" : "border-ink/10"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words font-medium">{prospect.company}</h2>
          <p className="break-words text-xs text-ink/55">{reply.from_email} · {deskTime(reply.created_at)} · {PROSPECT_STATUSES[prospect.status]}</p>
        </div>
        {reply.intent ? <span className={`rounded-lg px-2 py-1 text-sm ${good ? "bg-lime text-ink" : "bg-ink/5 text-ink/70"}`}>{INTENTS[reply.intent as Intent] || "Unclear"}</span> : null}
      </div>
      {reply.summary ? <p className="mt-2 break-words text-sm text-ink/75">{reply.summary}</p> : null}
      {prospect.later_on ? <p className="mt-1 text-sm text-ink/60">You will be reminded on {new Date(prospect.later_on).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.</p> : null}
      <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-moss/5 px-3 py-2 text-sm">{splitQuoted(reply.body).text}</p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-moss">Whole conversation ({thread.length})</summary>
        <ol className="mt-2 grid gap-3">
          {thread.map((mail) => (
            <li key={mail.id} className={`rounded-lg px-3 py-2 ${mail.direction === "in" ? "bg-moss/5" : "bg-ink/[0.03]"}`}>
              <p className="break-words text-xs text-ink/55">{mail.direction === "in" ? mail.from_email : "Us"} · {deskTime(mail.sent_at || mail.created_at)}</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{mail.direction === "in" ? splitQuoted(mail.body).text : mail.body}</p>
            </li>
          ))}
        </ol>
      </details>

      {canEdit && !over ? (
        <>
          <StateForm key={draft?.id || `new-${reply.id}-${reply.handled}`} action={sendAnswerNow} label="Send" pendingLabel="Sending…" dark className="mt-3">
            <input type="hidden" name="id" value={prospect.id} /><input type="hidden" name="answer" value={draft?.id || ""} />
            <label className="mb-3 block text-sm">
              {draft ? "Suggested answer" : "Your answer"}
              <textarea className={control} name="body" rows={draft ? 7 : 4} maxLength={8000} required defaultValue={draft?.body} />
              <span className="text-xs text-ink/55">Your signature is added.</span>
            </label>
            {draft?.warnings.length || draft?.error ? (
              <ul className="mb-3 grid gap-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">{[draft.error, ...draft.warnings].filter(Boolean).map((warning) => <li key={warning}>{warning}</li>)}</ul>
            ) : null}
          </StateForm>
          <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-ink/10 pt-3">
            {aiConfigured() ? <StateForm action={suggestAnswer} label={draft ? "Suggest another" : "Suggest an answer"} pendingLabel="Writing…" small><input type="hidden" name="reply" value={reply.id} /></StateForm> : null}
            {prospect.status !== "interested" && prospect.status !== "won" ? <Outcome id={prospect.id} outcome="interested" label="Interested" /> : null}
            {prospect.status !== "won" ? <Outcome id={prospect.id} outcome="won" label="Won" /> : null}
            {prospect.lead_id && seesLeads ? <Link href={`/dashboard/leads/${prospect.lead_id}`} className="inline-flex min-h-8 items-center px-2 text-sm text-moss">Open lead</Link> : null}
            <Outcome id={prospect.id} outcome="declined" label="Not interested" />
            {reply.handled ? <Outcome id={prospect.id} outcome="open" label="Put back" /> : <Outcome id={prospect.id} outcome="handled" label="Done" />}
          </div>
        </>
      ) : null}
    </li>
  );
}

export default async function RepliesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireArea("sales", "view");
  const canEdit = can(user, "sales", "edit");
  if (!(await getSalesSettings())) return <NeedsSetup />;
  const query = await searchParams;
  const marked = typeof query.id === "string" ? query.id : "";
  const [open, closed, waiting] = await Promise.all([listAnswers(false), listAnswers(true), waitingAnswers()]);
  // A link from an alert must find the conversation, also when a colleague already dealt with it.
  const done = query.show === "done" || (!query.show && Boolean(marked) && !open.some((item) => item.prospect.id === marked) && closed.some((item) => item.prospect.id === marked));
  const openIds = new Set(open.map((item) => item.prospect.id));
  const rows = (done ? closed.filter((item) => !openIds.has(item.prospect.id)) : open).sort((a, b) => Number(b.prospect.id === marked) - Number(a.prospect.id === marked));
  const mails = await emailsFor(rows.map((item) => item.prospect.id));
  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-2xl">Answers</h1>
      <SalesNav on="replies" waiting={waiting} />
      <ViewOnly show={!canEdit} />
      <nav aria-label="Filter answers" className="mt-5 flex flex-wrap gap-2">
        <Link href={`${SALES}/replies?show=open`} aria-current={!done ? "page" : undefined} className={pill(!done)}>To do {open.length}</Link>
        <Link href={`${SALES}/replies?show=done`} aria-current={done ? "page" : undefined} className={pill(done)}>Done</Link>
      </nav>
      {rows.length ? (
        <ul className="mt-4 grid gap-3">{rows.map((item) => <Conversation key={item.reply.id} {...item} mails={mails.get(item.prospect.id) || []} canEdit={canEdit} seesLeads={can(user, "leads", "view")} marked={item.prospect.id === marked} />)}</ul>
      ) : (
        <p className="mt-8 text-sm text-ink/55">{done ? "Nothing finished yet." : "No answers waiting."}</p>
      )}
    </div>
  );
}
