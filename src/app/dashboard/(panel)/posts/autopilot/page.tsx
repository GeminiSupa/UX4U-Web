import Link from "next/link";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { getAutomationDashboard } from "@/lib/autopilot";
import { markLeadConsent, runAutomationNow, saveAutomationSettings, sendDraft } from "@/lib/autopilot-actions";
import { aiConfigured } from "@/lib/ai";
import { emailConfigured } from "@/lib/email";
import { mapCategories } from "@/lib/maps";
import { deskTime } from "@/lib/time";
import { SubmitButton } from "@/components/SubmitButton";
import { control } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function when(value: string | null | undefined) {
  return deskTime(value, "Never");
}

export default async function AutopilotPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireArea("autopilot", "view");
  const canEdit = can(user, "autopilot", "edit");
  const canSend = can(user, "leads", "edit");
  const query = await searchParams;
  const dashboard = await getAutomationDashboard();
  const settings = dashboard.settings;

  if (!dashboard.ready || !settings) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-serif text-2xl">Growth Autopilot</h1>
        <div className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          <h2 className="font-medium">One database step is required</h2>
          <p className="mt-2">Run <code>supabase/autopilot.sql</code> in the Supabase SQL editor, then reload this page. It creates the settings, run history, outreach drafts, consent and suppression tables.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard/posts" className="inline-block py-1 text-sm text-ink/60 hover:text-ink">← Posts</Link>
          <h1 className="mt-2 font-serif text-2xl">Growth Autopilot</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink/65">Researches and drafts useful articles, creates cover art, applies SEO, finds public business listings, and prepares personalised outreach drafts.</p>
        </div>
        {canEdit ? (
          <form action={runAutomationNow}>
            <SubmitButton label="Run now" pendingLabel="Researching and building…" dark />
          </form>
        ) : null}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-ink/10 bg-white p-4"><p className="text-xs text-ink/50">Schedule</p><p className="mt-1 font-medium">{settings.enabled ? `Every ${settings.frequency_days} day${settings.frequency_days === 1 ? "" : "s"}` : "Paused"}</p></div>
        <div className="rounded-xl border border-ink/10 bg-white p-4"><p className="text-xs text-ink/50">AI</p><p className="mt-1 font-medium">{aiConfigured() ? "Connected" : "KIE_API_KEY missing"}</p></div>
        <div className="rounded-xl border border-ink/10 bg-white p-4"><p className="text-xs text-ink/50">Email</p><p className="mt-1 font-medium">{emailConfigured() ? "Connected; consent gate active" : "Not connected"}</p></div>
      </div>

      {query.saved ? <p className="mt-4 text-sm text-moss">Automation settings saved.</p> : null}
      {query.run === "ok" ? <p className="mt-4 text-sm text-moss">Automation run completed.</p> : null}
      {query.run === "error" ? <p className="mt-4 text-sm text-red-800">The run finished with an error. See run history below.</p> : null}
      {query.email === "sent" ? <p className="mt-4 text-sm text-moss">Approved email sent.</p> : null}
      {query.email === "blocked" ? <p className="mt-4 text-sm text-red-800">The email was not sent. If it was tried, the reason is on the draft below. Otherwise confirm explicit consent and the email settings.</p> : null}

      <form action={saveAutomationSettings} className="mt-6 space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6">
          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div><h2 className="font-serif text-lg">Master schedule</h2><p className="mt-1 text-sm text-ink/60">The existing daily cron checks this schedule and skips runs that are not due.</p></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={settings.enabled} /> Enable scheduled runs</label>
            </div>
            <label className="mt-4 block max-w-xs text-sm">Run every
              <select name="frequency_days" className={control} defaultValue={settings.frequency_days}>
                {[1, 2, 3, 7, 14, 30].map((days) => <option key={days} value={days}>{days} day{days === 1 ? "" : "s"}</option>)}
              </select>
            </label>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-serif text-lg">AI publishing</h2><p className="mt-1 text-sm text-ink/60">Web research, cited article, metadata, FAQs, internal links and optional generated art.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="blog_enabled" defaultChecked={settings.blog_enabled} /> Create an article each run</label></div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm">Editorial topics<textarea name="topics" rows={4} className={control} defaultValue={settings.topics} /></label>
              <label className="text-sm">Audience<textarea name="audience" rows={4} className={control} defaultValue={settings.audience} /></label>
              <label className="text-sm">Author<input name="author_name" className={control} defaultValue={settings.author_name} /></label>
              <label className="text-sm">Brand facts and offers<textarea name="brand_context" rows={4} className={control} defaultValue={settings.brand_context} placeholder="Facts the writer may safely use; never add private data." /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" name="image_enabled" defaultChecked={settings.image_enabled} /> Generate and store a 16:9 cover image</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="auto_publish" defaultChecked={settings.auto_publish} /> Publish immediately</label>
            </div>
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">Recommended: leave immediate publishing off until you have reviewed several runs. The system avoids duplicate topics and cites sources, but factual and brand review still protects quality.</p>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-serif text-lg">Prospect discovery</h2><p className="mt-1 text-sm text-ink/60">Finds public OpenStreetMap listings, reads their public websites, deduplicates them and adds new rows to Leads.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="prospecting_enabled" defaultChecked={settings.prospecting_enabled} /> Find prospects each run</label></div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <label className="text-sm">Category<select name="lead_category" className={control} defaultValue={settings.lead_category}>{mapCategories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
              <label className="text-sm">City<input name="lead_city" className={control} defaultValue={settings.lead_city} /></label>
              <label className="text-sm">Maximum per run<select name="lead_limit" className={control} defaultValue={settings.lead_limit}>{[25, 50, 80].map((n) => <option key={n}>{n}</option>)}</select></label>
            </div>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-serif text-lg">Outreach drafts</h2><p className="mt-1 text-sm text-ink/60">Writes factual, personalised drafts when a discovered website publishes an email address.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="outreach_enabled" defaultChecked={settings.outreach_enabled} /> Prepare email drafts</label></div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm">Subject guidance<input name="outreach_subject" className={control} defaultValue={settings.outreach_subject} /></label>
              <label className="text-sm">Valid business postal address<input name="physical_address" className={control} defaultValue={settings.physical_address} placeholder="Required before marketing sends" /></label>
              <label className="text-sm md:col-span-2">Offer and message guidance<textarea name="outreach_body" rows={4} className={control} defaultValue={settings.outreach_body} placeholder="What useful, relevant offer should the AI introduce?" /></label>
            </div>
            <p className="mt-3 rounded-lg bg-ink/[0.04] px-3 py-2 text-xs text-ink/70">Public contact information is not consent. Sending stays locked until a lead is explicitly marked opted in. “Do not contact” adds the address to the permanent suppression list.</p>
          </section>
          {canEdit ? <SubmitButton label="Save automation" pendingLabel="Saving" dark /> : null}
        </fieldset>
      </form>

      <section className="mt-8">
        <h2 className="font-serif text-lg">Email draft queue</h2>
        <div className="mt-3 space-y-3">
          {dashboard.drafts.map((draft) => {
            const lead = Array.isArray(draft.leads) ? draft.leads[0] : draft.leads;
            return (
              <details key={draft.id} className="rounded-xl border border-ink/10 bg-white p-4">
                <summary className="cursor-pointer text-sm"><span className="font-medium">{lead?.business_name || draft.recipient}</span> · {draft.subject} <span className="float-right text-xs text-ink/50">{draft.status}</span></summary>
                <pre className="mt-4 whitespace-pre-wrap font-sans text-sm text-ink/75">{draft.body}</pre>
                {draft.status === "sending" ? <p className="mt-3 text-sm text-amber-900">Being sent. If this does not change within a few minutes, check the mailbox's Sent folder before writing again.</p> : null}
                {draft.error ? <p className="mt-3 text-sm text-red-800">{draft.status === "unknown" ? "This may have arrived. Check the mailbox's Sent folder before writing again. " : ""}{draft.error}</p> : null}
                {draft.status === "draft" && canSend ? (
                  <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-ink/10 pt-3">
                    <form action={markLeadConsent} className="flex items-end gap-2">
                      <input type="hidden" name="lead_id" value={draft.lead_id} />
                      <label className="text-xs">Consent status<select name="status" className={control} defaultValue={lead?.consent_status || "unknown"}><option value="unknown">Unknown — do not send</option><option value="opted_in">Explicitly opted in</option><option value="do_not_contact">Do not contact</option></select></label>
                      <button className="rounded-full border border-ink/15 px-3 py-2 text-xs">Save</button>
                    </form>
                    <form action={sendDraft}><input type="hidden" name="id" value={draft.id} /><button className="rounded-full bg-ink px-4 py-2 text-xs text-paper" disabled={lead?.consent_status !== "opted_in"}>Send approved email</button></form>
                  </div>
                ) : null}
              </details>
            );
          })}
          {!dashboard.drafts.length ? <p className="rounded-xl border border-dashed border-ink/15 p-6 text-sm text-ink/55">No outreach drafts yet.</p> : null}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-serif text-lg">Run history</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-ink/10 bg-white">
          <table className="stack w-full min-w-[640px] text-left text-sm"><thead className="border-b border-ink/10 text-xs uppercase tracking-wide text-ink/45"><tr><th className="p-3">Started</th><th className="p-3">Trigger</th><th className="p-3">Status</th><th className="p-3">Result</th></tr></thead><tbody>{dashboard.runs.map((run) => <tr key={run.id} className="border-b border-ink/5 align-top"><td data-label="Started" className="p-3">{when(run.started_at)}</td><td data-label="Trigger" className="p-3">{run.trigger}</td><td data-label="Status" className="p-3">{run.status}</td><td className="p-3 text-xs text-ink/60">{run.error || JSON.stringify(run.summary)}</td></tr>)}</tbody></table>
        </div>
      </section>
    </div>
  );
}
