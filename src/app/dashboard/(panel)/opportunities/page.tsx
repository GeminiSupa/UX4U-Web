import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { StateForm } from "@/components/StateForm";
import { ViewOnly } from "@/components/ViewOnly";
import { can, levelOf, type Level } from "@/lib/access";
import { aiConfigured } from "@/lib/ai";
import { requireArea } from "@/lib/auth";
import { getOpportunitySettings, listOpportunities, opportunityTotals, type Opportunity } from "@/lib/opportunities";
import { addPost, checkNow, opportunityToLead, saveOpportunitySettings, setOpportunityStatus, writeReply } from "@/lib/opportunity-actions";
import { DEFAULT_AVOID, DEFAULT_PHRASES, DEFAULT_SERVICES, isOpportunityStatus, OPPORTUNITY_STATUSES, SEARCHED, sourceLabel, SOURCES, splitShared, type OpportunityStatus } from "@/lib/opportunities-shared";
import { deskTime, shortTime } from "@/lib/time";
import { control } from "@/lib/ui";

export const dynamic = "force-dynamic";
// Searching and sorting can take a few minutes.
export const maxDuration = 300;

const MOVES: Record<OpportunityStatus, { to: OpportunityStatus; label: string }[]> = {
  new: [{ to: "contacted", label: "I replied" }, { to: "dismissed", label: "Dismiss" }],
  contacted: [{ to: "won", label: "Won" }, { to: "dismissed", label: "Dismiss" }, { to: "new", label: "Back to new" }],
  won: [{ to: "contacted", label: "Back to contacted" }],
  dismissed: [{ to: "new", label: "Back to new" }]
};
/** Only the day is known, never the hour. */
const postedOn = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const small = "min-h-8 rounded-full border border-ink/15 bg-white px-3 text-sm hover:bg-ink/5";

function Card({ post, canEdit, leads, marked }: { post: Opportunity; canEdit: boolean; leads: Level; marked: boolean }) {
  const facts = [post.service, post.budget && `Budget: ${post.budget}`, post.location].filter(Boolean);
  return (
    <li id={post.id} className={`rounded-xl border bg-white p-4 ${marked ? "border-moss" : "border-ink/10"}`}>
      <div className="flex items-start gap-3">
        <span
          title={`Score ${post.score} of 100`}
          className={`shrink-0 rounded-lg px-2 py-1 text-sm font-medium tabular-nums ${post.score >= 70 ? "bg-lime text-ink" : "bg-ink/5 text-ink/70"}`}
        >
          <span className="sr-only">Score </span>{post.score}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-medium leading-snug">{post.title || "Untitled post"}</h2>
          <p className="mt-0.5 break-words text-xs text-ink/55">
            {[sourceLabel(post.source), post.author, post.posted_on ? `posted ${postedOn(post.posted_on)}` : `found ${shortTime(post.created_at)}`, post.added_by_name && `added by ${post.added_by_name}`].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <p className="mt-2 break-words text-sm text-ink/80">{post.need}</p>
      {facts.length ? <p className="mt-2 break-words text-sm text-ink/65">{facts.join(" · ")}</p> : null}
      {post.reason ? <p className="mt-1 break-words text-xs text-ink/50">Why this score: {post.reason}</p> : null}
      {post.reply ? (
        <details open={marked} className="mt-3 rounded-lg bg-moss/5 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-moss">Suggested reply</summary>
          <p className="mt-2 whitespace-pre-wrap break-words">{post.reply}</p>
          <p className="mb-2 mt-2 text-xs text-ink/55">Read it, change what is not true, then send it yourself.</p>
          <CopyButton value={post.reply} label="Copy reply" />
        </details>
      ) : null}
      <div className="mt-3 flex flex-wrap items-start gap-2">
        {post.url ? (
          <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-8 items-center rounded-full bg-ink px-3 text-sm text-paper">Open post ↗</a>
        ) : null}
        {canEdit ? (
          <>
            {post.status === "new" || post.status === "contacted" ? (
              <StateForm action={writeReply} label={post.reply ? "Write another reply" : "Write a reply"} pendingLabel="Writing…" small>
                <input type="hidden" name="id" value={post.id} />
              </StateForm>
            ) : null}
            {MOVES[post.status].map((move) => (
              <form key={move.to} action={setOpportunityStatus}>
                <input type="hidden" name="id" value={post.id} />
                <input type="hidden" name="status" value={move.to} />
                <button type="submit" className={small}>{move.label}</button>
              </form>
            ))}
            {post.lead_id ? leads === "none" ? null : (
              <Link href={`/dashboard/leads/${post.lead_id}`} className="inline-flex min-h-8 items-center px-2 text-sm text-moss">Open lead</Link>
            ) : leads === "edit" ? (
              <form action={opportunityToLead}>
                <input type="hidden" name="id" value={post.id} />
                <button type="submit" className={small}>Save to Leads</button>
              </form>
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  );
}

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireArea("opportunities", "view");
  const canEdit = can(user, "opportunities", "edit");
  const raw = await searchParams;
  const one = (name: string) => (typeof raw[name] === "string" ? (raw[name] as string) : "");
  const settings = await getOpportunitySettings();

  if (!settings) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-serif text-2xl">Opportunities</h1>
        <div className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          <h2 className="font-medium">One database step is required</h2>
          <p className="mt-2">Run <code>supabase/opportunities.sql</code> in the Supabase SQL editor, then reload this page.</p>
        </div>
      </div>
    );
  }

  const status = isOpportunityStatus(one("status")) ? (one("status") as OpportunityStatus) : "new";
  const source = SOURCES.some((item) => item.id === one("source")) ? one("source") : "";
  // Filled in when a post is shared to the installed desk app (see desk.webmanifest).
  const shared = splitShared([one("share_title"), one("share_text"), one("share_url")]);
  const sharing = Boolean(shared.url || shared.words);
  const [posts, totals] = await Promise.all([listOpportunities(status, source), opportunityTotals()]);
  const marked = one("id");
  const ordered = marked ? [...posts].sort((a, b) => Number(b.id === marked) - Number(a.id === marked)) : posts;
  const ran = Date.parse(settings.last_run_at) > 0;
  const href = (next: { status?: string; source?: string }) => {
    const query = new URLSearchParams({ status: next.status ?? status, ...((next.source ?? source) ? { source: next.source ?? source } : {}) });
    return `/dashboard/opportunities?${query}`;
  };
  const pill = (on: boolean) => `inline-flex min-h-8 items-center rounded-full border px-3 text-sm ${on ? "border-ink bg-ink text-paper" : "border-ink/15 bg-white hover:bg-ink/5"}`;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl">Opportunities</h1>
          <p className="mt-2 max-w-xl text-sm text-ink/65">Public posts by people looking for someone to hire, best chance first.</p>
          <p className="mt-1 text-xs text-ink/50">
            {ran ? `Last check ${deskTime(settings.last_run_at)}. ${settings.last_result}` : "No check has run yet."}{" "}
            {settings.checks_per_day ? `Checks itself ${settings.checks_per_day === 1 ? "once" : `${settings.checks_per_day} times`} a day.` : "Automatic checks are off."}
          </p>
        </div>
        {canEdit ? <StateForm action={checkNow} label="Check now" pendingLabel="Searching… (1–3 minutes)" dark /> : null}
      </div>

      {!aiConfigured() ? <p className="mt-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">Add KIE_API_KEY to the server environment to search.</p> : null}
      {settings.last_error ? <p className="mt-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">Problem in the last check: {settings.last_error}</p> : null}
      {one("error") ? <p className="mt-4 text-sm text-red-800">That could not be saved. Try again.</p> : null}
      {one("added") ? <p className="mt-4 text-sm text-moss">{one("added") === "before" ? "That post was already saved." : "Post added."}{marked && !posts.some((post) => post.id === marked) ? " It is under another tab." : ""}</p> : null}
      <ViewOnly show={!canEdit} />

      {canEdit ? (
        <>
          <details open={sharing} className="mt-4 rounded-xl border border-ink/10 bg-white px-3 py-2">
            <summary className="cursor-pointer text-sm">Add a post you saw (Facebook groups, X, WhatsApp)</summary>
            <StateForm key={`${shared.url} ${shared.words}`} action={addPost} label="Score and save" pendingLabel="Reading…" dark className="mt-3">
              <label className="block text-sm">
                The words of the post
                <textarea className={control} name="words" rows={5} maxLength={5000} required defaultValue={shared.words} placeholder="Copy the post and paste it here" />
              </label>
              <label className="mb-3 mt-3 block text-sm">
                Link to the post
                <input className={control} name="link" type="url" maxLength={2000} defaultValue={shared.url} placeholder="Optional" />
              </label>
            </StateForm>
          </details>

          <details className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
            <summary className="cursor-pointer text-sm">Search settings</summary>
            <StateForm action={saveOpportunitySettings} label="Save settings" pendingLabel="Saving…" dark className="mt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">
                  Check automatically
                  <select className={control} name="checks_per_day" defaultValue={settings.checks_per_day}>
                    <option value={0}>Off</option>
                    <option value={1}>Once a day</option>
                    <option value={2}>Twice a day</option>
                    <option value={4}>4 times a day</option>
                  </select>
                </label>
                <label className="text-sm">
                  Send an alert from this score
                  <input className={control} name="alert_score" type="number" min={40} max={100} defaultValue={settings.alert_score} />
                </label>
              </div>
              <p className="mt-1 text-xs text-ink/50">Every check uses kie.ai credits.</p>
              <fieldset className="mt-3 text-sm">
                <legend>Search these places</legend>
                <div className="mt-1 flex flex-wrap gap-4">
                  {SEARCHED.map((item) => (
                    <label key={item.id} className="flex min-h-8 items-center gap-2">
                      <input type="checkbox" name={`source_${item.id}`} defaultChecked={settings.sources.includes(item.id)} /> {item.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="mt-3 block text-sm">
                What we sell
                <textarea className={control} name="services" rows={2} maxLength={1000} defaultValue={settings.services || DEFAULT_SERVICES} />
              </label>
              <label className="mt-3 block text-sm">
                Words buyers use, one phrase per line
                <textarea className={control} name="phrases" rows={6} maxLength={1500} defaultValue={settings.phrases || DEFAULT_PHRASES} />
              </label>
              <label className="mb-3 mt-3 block text-sm">
                Leave out
                <textarea className={control} name="avoid" rows={2} maxLength={500} defaultValue={settings.avoid || DEFAULT_AVOID} />
              </label>
            </StateForm>
          </details>
        </>
      ) : null}

      <nav aria-label="Filter opportunities" className="mt-5 flex flex-wrap gap-2">
        {OPPORTUNITY_STATUSES.map((item) => (
          <Link key={item.id} href={href({ status: item.id })} aria-current={item.id === status ? "page" : undefined} className={pill(item.id === status)}>
            {item.label} {totals.byStatus[item.id]}
          </Link>
        ))}
        {totals.bySource.length > 1 || source ? (
          <>
            <span aria-hidden className="mx-1 self-center text-ink/25">|</span>
            <Link href={href({ source: "" })} aria-current={!source ? "true" : undefined} className={pill(!source)}>All places</Link>
            {totals.bySource.map((item) => (
              <Link key={item.source} href={href({ source: item.source })} aria-current={item.source === source ? "true" : undefined} className={pill(item.source === source)}>{sourceLabel(item.source)}</Link>
            ))}
          </>
        ) : null}
      </nav>

      {ordered.length ? (
        <ul className="mt-4 grid gap-3">{ordered.map((post) => <Card key={post.id} post={post} canEdit={canEdit} leads={levelOf(user, "leads")} marked={post.id === marked} />)}</ul>
      ) : (
        <p className="mt-8 text-sm text-ink/55">{status === "new" ? "Nothing waiting. Press Check now, or add a post you saw." : "Nothing here yet."}</p>
      )}

      {totals.bySource.length ? (
        <section className="mt-8">
          <h2 className="text-sm font-medium">Which places bring work</h2>
          <table className="mt-2 w-full max-w-md text-left text-sm">
            <thead className="text-xs text-ink/50"><tr><th className="py-1 font-normal">Place</th><th className="font-normal">Found</th><th className="font-normal">Contacted</th><th className="font-normal">Won</th></tr></thead>
            <tbody>
              {totals.bySource.map((item) => (
                <tr key={item.source} className="border-t border-ink/10"><td className="py-1.5">{sourceLabel(item.source)}</td><td>{item.found}</td><td>{item.contacted}</td><td>{item.won}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
