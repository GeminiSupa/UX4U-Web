import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignFields } from "@/components/sales/CampaignFields";
import { box, NeedsSetup, Note, pill, SalesNav, small } from "@/components/sales/SalesNav";
import { StateForm } from "@/components/StateForm";
import { ViewOnly } from "@/components/ViewOnly";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { addWebsites, approve, approveClean, findNow, saveCampaign, setCampaignStatus, skipProspect, writeAgain } from "@/lib/sales/actions";
import { ANGLES, countryName, FOLLOWUP_DAYS, INTENTS, PROSPECT_STATUSES, type Prospect, type ProspectStatus, type SalesEmail } from "@/lib/sales/shared";
import { emailsFor, getCampaign, getSalesSettings, listProspects, SALES, salesCounts } from "@/lib/sales/store";
import { deskTime, shortTime } from "@/lib/time";
import { control } from "@/lib/ui";

export const dynamic = "force-dynamic";
// Searching, reading and writing can take a few minutes.
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABS: { id: string; label: string; statuses: ProspectStatus[] }[] = [
  { id: "review", label: "Needs approval", statuses: ["review"] },
  { id: "ready", label: "Approved", statuses: ["ready"] },
  { id: "contacted", label: "Written to", statuses: ["contacted", "finished"] },
  { id: "answered", label: "Answered", statuses: ["interested", "replied", "won", "later", "declined"] },
  { id: "found", label: "Not read yet", statuses: ["found", "working", "failed"] },
  { id: "skipped", label: "Left out", statuses: ["skipped", "bounced"] }
];

const plain = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function Mails({ mails }: { mails: SalesEmail[] }) {
  const shown = mails.filter((mail) => mail.status !== "canceled" && mail.kind !== "answer" || mail.status === "sent");
  if (!shown.length) return null;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-moss">Emails ({shown.length})</summary>
      <ol className="mt-2 grid gap-3">
        {shown.map((mail) => (
          <li key={mail.id} className={`rounded-lg px-3 py-2 ${mail.direction === "in" ? "bg-moss/5" : "bg-ink/[0.03]"}`}>
            <p className="break-words text-xs text-ink/55">
              {mail.direction === "in" ? `From ${mail.from_email}` : mail.kind === "answer" ? "Our answer" : mail.step ? `Follow-up ${mail.step}` : "First email"}
              {" · "}{mail.sent_at || mail.direction === "in" ? deskTime(mail.sent_at || mail.created_at) : mail.send_after ? `goes out after ${deskTime(mail.send_after)}` : "waits for the email before it"}
              {mail.intent ? ` · ${INTENTS[mail.intent as keyof typeof INTENTS] || ""}` : ""}
            </p>
            {mail.error ? <p className="text-xs text-red-800">{mail.error}</p> : null}
            <p className="mt-1 break-words font-medium">{mail.subject}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{mail.body}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Card({ prospect, mails, canEdit }: { prospect: Prospect; mails: SalesEmail[]; canEdit: boolean }) {
  const drafts = mails.filter((mail) => mail.kind === "step" && mail.status === "draft");
  const warnings = drafts.flatMap((mail) => mail.warnings.map((warning) => ({ step: mail.step, warning })));
  const person = [prospect.contact_name, prospect.contact_role].filter(Boolean).join(", ");
  const reviewing = prospect.status === "review";
  return (
    <li id={prospect.id} className={box}>
      <div className="flex items-start gap-3">
        {prospect.score ? (
          <span title={`Score ${prospect.score} of 100`} className={`shrink-0 rounded-lg px-2 py-1 text-sm font-medium tabular-nums ${prospect.score >= 80 ? "bg-lime text-ink" : "bg-ink/5 text-ink/70"}`}>
            <span className="sr-only">Score </span>{prospect.score}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-medium leading-snug">{prospect.company}</h2>
          <p className="mt-0.5 break-words text-xs text-ink/55">
            <a href={prospect.website} target="_blank" rel="noopener noreferrer nofollow" className="underline">{plain(prospect.website)}</a>
            {[prospect.city, countryName(prospect.country), PROSPECT_STATUSES[prospect.status], shortTime(prospect.updated_at)].filter(Boolean).map((part) => ` · ${part}`)}
          </p>
        </div>
      </div>
      {prospect.reason || prospect.why_found ? <p className="mt-2 break-words text-sm text-ink/75">{prospect.reason || prospect.why_found}</p> : null}
      {prospect.status_note ? <p className="mt-1 break-words text-sm text-ink/60">{prospect.status_note}</p> : null}
      {prospect.email ? (
        <p className="mt-1 break-words text-sm">
          To {prospect.email}{person ? ` (${person})` : ""}
          {prospect.email_source ? <a href={prospect.email_source} target="_blank" rel="noopener noreferrer nofollow" className="ml-1 text-xs text-ink/55 underline">where it is published</a> : null}
        </p>
      ) : null}
      {prospect.facts.length ? (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-moss">What the rep knows ({prospect.facts.length})</summary>
          <ul className="mt-2 grid list-disc gap-1 pl-5 text-ink/75">
            {prospect.facts.map((fact) => <li key={fact.id} className="break-words">{fact.text} <span className="text-xs text-ink/50">{fact.kind === "check" ? "measured" : plain(fact.source)}</span></li>)}
          </ul>
        </details>
      ) : null}

      {reviewing && drafts.length ? (
        <>
          {warnings.length ? (
            <ul className="mt-3 grid gap-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
              {warnings.map((item, index) => <li key={index} className="break-words">{item.step ? `Follow-up ${item.step}: ` : ""}{item.warning}</li>)}
            </ul>
          ) : null}
          <StateForm key={drafts[0].id} action={approve} label="Approve" pendingLabel="Approving…" dark className="mt-3">
            <input type="hidden" name="id" value={prospect.id} />
            <fieldset disabled={!canEdit} className="grid gap-3 pb-3 text-sm">
              <label>Subject<input className={control} name="subject" maxLength={150} defaultValue={drafts[0].subject} /></label>
              {drafts.map((mail) => (
                <label key={mail.id}>
                  {mail.step ? `Follow-up ${mail.step}, ${FOLLOWUP_DAYS[mail.step - 1]} days later if there is no answer` : "First email"}
                  <textarea className={control} name={`body_${mail.step}`} rows={mail.step ? 5 : 9} maxLength={4000} defaultValue={mail.body} />
                </label>
              ))}
              <p className="text-xs text-ink/55">Your signature, address and an unsubscribe link are added under each email. Empty a follow-up to drop it.</p>
            </fieldset>
          </StateForm>
          {canEdit ? (
            <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-ink/10 pt-3">
              <StateForm action={writeAgain} label="Write again" pendingLabel="Writing… (about a minute)" small className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={prospect.id} />
                <select name="angle" aria-label="Opening" className="min-h-8 rounded-full border border-ink/15 bg-white px-3 text-sm" defaultValue={prospect.angle}>
                  {Object.entries(ANGLES).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
                </select>
              </StateForm>
              <form action={skipProspect}><input type="hidden" name="id" value={prospect.id} /><button type="submit" className={small}>Leave out</button></form>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <Mails mails={mails} />
          {canEdit && ["found", "ready", "contacted", "failed"].includes(prospect.status) ? (
            <form action={skipProspect} className="mt-3"><input type="hidden" name="id" value={prospect.id} /><button type="submit" className={small}>{prospect.status === "contacted" ? "Stop follow-ups" : "Leave out"}</button></form>
          ) : null}
          {["replied", "interested", "won", "later"].includes(prospect.status) ? <Link href={`${SALES}/replies?id=${prospect.id}`} className="mt-3 inline-block text-sm text-moss underline">Open the conversation</Link> : null}
        </>
      )}
    </li>
  );
}

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireArea("leads", "view");
  const canEdit = can(user, "leads", "edit");
  const { id } = await params;
  const settings = await getSalesSettings();
  if (!settings) return <NeedsSetup />;
  const campaign = UUID.test(id) ? await getCampaign(id) : null;
  if (!campaign) notFound();
  const counts = await salesCounts();
  const count = (statuses: ProspectStatus[]) => counts.prospects.filter((row) => row.campaign_id === id && statuses.includes(row.status)).reduce((sum, row) => sum + row.n, 0);
  const asked = (await searchParams).show;
  const tab = TABS.find((item) => item.id === asked) || TABS.find((item) => count(item.statuses)) || TABS[0];
  const people = await listProspects(id, tab.statuses, tab.id === "review" ? 20 : 60);
  const mails = await emailsFor(people.map((person) => person.id));
  const clean = tab.id === "review" ? people.filter((person) => { const drafts = (mails.get(person.id) || []).filter((mail) => mail.kind === "step" && mail.status === "draft"); return drafts.length && !drafts.some((mail) => mail.warnings.length); }) : [];
  const move = campaign.status === "active" ? { to: "paused", label: "Pause" } : { to: "active", label: "Start" };

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-serif text-2xl">{campaign.name}</h1>
          <p className="mt-2 max-w-xl break-words text-sm text-ink/65">{campaign.audience}</p>
          <p className="mt-1 text-xs text-ink/50">
            {campaign.status === "active" ? "Running: it finds and writes by itself every hour." : campaign.status === "done" ? "Finished." : "Paused: nothing is found, written or sent by itself."}
            {campaign.mode === "auto" ? " Autopilot is on." : ""} {campaign.find_note}
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap items-start gap-2">
            <form action={setCampaignStatus}>
              <input type="hidden" name="campaign" value={campaign.id} /><input type="hidden" name="status" value={move.to} />
              <button type="submit" className={`min-h-10 rounded-full px-4 text-sm ${campaign.status === "active" ? "border border-ink/15 bg-white hover:bg-ink/5" : "bg-ink text-paper"}`}>{move.label}</button>
            </form>
            <StateForm action={findNow} label="Find and write now" pendingLabel="Working… (2–4 minutes)" className="max-w-xs"><input type="hidden" name="campaign" value={campaign.id} /></StateForm>
          </div>
        ) : null}
      </div>
      <SalesNav on="home" waiting={counts.waiting} />
      <ViewOnly show={!canEdit} />
      {!settings.sending_on && (count(["ready"]) || campaign.status === "active") ? <Note>Sending is off, so approved emails wait. <Link href={SALES} className="underline">Turn it on</Link></Note> : null}

      {canEdit ? (
        <>
          <details className="mt-4 rounded-xl border border-ink/10 bg-white px-3 py-2">
            <summary className="cursor-pointer text-sm">Campaign settings</summary>
            <StateForm action={saveCampaign} label="Save" pendingLabel="Saving…" dark className="mt-3">
              <CampaignFields campaign={campaign} owner={user.role === "owner"} />
              <div className="h-4" />
            </StateForm>
          </details>
          <details className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
            <summary className="cursor-pointer text-sm">Add companies yourself</summary>
            <StateForm action={addWebsites} label="Add" pendingLabel="Adding…" dark className="mt-3">
              <input type="hidden" name="campaign" value={campaign.id} />
              <label className="mb-3 block text-sm">Websites, one per line<textarea className={control} name="websites" rows={4} required maxLength={10000} /></label>
            </StateForm>
          </details>
        </>
      ) : null}

      <nav aria-label="Filter companies" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((item) => <Link key={item.id} href={`${SALES}/${id}?show=${item.id}`} aria-current={item === tab ? "page" : undefined} className={pill(item === tab)}>{item.label} {count(item.statuses)}</Link>)}
      </nav>

      {canEdit && clean.length > 1 ? (
        <StateForm action={approveClean} label={`Approve the ${clean.length} without warnings`} pendingLabel="Approving…" small className="mt-4">
          {clean.map((person) => <input key={person.id} type="hidden" name="ids" value={person.id} />)}
        </StateForm>
      ) : null}
      {people.length ? (
        <ul className="mt-4 grid gap-3">{people.map((person) => <Card key={person.id} prospect={person} mails={mails.get(person.id) || []} canEdit={canEdit} />)}</ul>
      ) : (
        <p className="mt-8 text-sm text-ink/55">{tab.id === "review" ? "Nothing to approve. Press Find and write now to begin." : "Nothing here yet."}</p>
      )}
    </div>
  );
}
