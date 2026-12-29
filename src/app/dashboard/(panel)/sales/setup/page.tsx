import { box, NeedsSetup, Note, SalesNav } from "@/components/sales/SalesNav";
import { StateForm } from "@/components/StateForm";
import { ViewOnly } from "@/components/ViewOnly";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { learnFromWebsite, saveLimits, saveOffer, testMailbox } from "@/lib/sales/actions";
import { allowedToday } from "@/lib/sales/shared";
import { getSalesSettings, mailboxStates, outreachMailboxes, waitingAnswers } from "@/lib/sales/store";
import { COMPANY_ADDRESS, SITE_URL } from "@/lib/site";
import { deskTime } from "@/lib/time";
import { control } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function SalesSetupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireArea("leads", "view");
  const canEdit = can(user, "leads", "edit");
  const owner = user.role === "owner";
  const settings = await getSalesSettings();
  if (!settings) return <NeedsSetup />;
  const read = Boolean((await searchParams).read);
  const boxes = outreachMailboxes();
  const [states, waiting] = await Promise.all([mailboxStates(boxes), waitingAnswers()]);

  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-2xl">Sales rep setup</h1>
      <SalesNav on="setup" waiting={waiting} />
      <ViewOnly show={!canEdit} />

      <section className={`mt-5 ${box}`}>
        <h2 className="font-medium">1. Your website</h2>
        <p className="mt-1 text-sm text-ink/65">The rep reads it and fills in the next part. Reading again replaces what is written there.</p>
        {canEdit ? (
          <StateForm action={learnFromWebsite} label="Read my website" pendingLabel="Reading… (about a minute)" dark={!settings.offer} className="mt-3">
            <label className="mb-3 block text-sm">Address<input className={control} name="website" required maxLength={300} defaultValue={settings.website || SITE_URL} /></label>
          </StateForm>
        ) : null}
      </section>

      <section id="offer" className={`mt-4 scroll-mt-4 ${box}`}>
        <h2 className="font-medium">2. What you sell</h2>
        {read ? <p className="mt-1 text-sm text-moss">Filled in from your website. Correct what is not right, then save.</p> : null}
        <StateForm key={String(read) + settings.offer} action={saveOffer} label="Save" pendingLabel="Saving…" dark className="mt-3">
          <fieldset disabled={!canEdit} className="grid gap-4 text-sm">
            <label>Company<input className={control} name="company" required maxLength={120} defaultValue={settings.company} /></label>
            <label>What it sells, and to whom<textarea className={control} name="offer" rows={4} required maxLength={1500} defaultValue={settings.offer} /></label>
            <label>Problems it solves, one per line<textarea className={control} name="problems" rows={5} maxLength={1500} defaultValue={settings.problems} /></label>
            <label>
              Proof, one fact per line
              <textarea className={control} name="proof" rows={5} maxLength={2000} defaultValue={settings.proof} />
              <span className="text-xs text-ink/55">Emails may only claim what is written here. Name a client only if they agreed.</span>
            </label>
            <label>
              Facts for answering questions, one per line
              <textarea className={control} name="answers" rows={5} maxLength={2000} defaultValue={settings.answers} placeholder={"A website usually takes 3 to 5 weeks\nWe work in English and Urdu"} />
            </label>
            <label>Never write to<input className={control} name="avoid" maxLength={500} defaultValue={settings.avoid} placeholder="Web agencies, chains with more than 20 branches" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>Emails are signed by<input className={control} name="signer_name" maxLength={80} defaultValue={settings.signer_name} placeholder="A real person on your team" /></label>
              <label>Their role<input className={control} name="signer_title" maxLength={80} defaultValue={settings.signer_title} /></label>
            </div>
            <label>
              Postal address, shown under each email
              <input className={control} name="postal_address" maxLength={250} defaultValue={settings.postal_address} placeholder={COMPANY_ADDRESS} />
              <span className="text-xs text-ink/55">Required by law in the USA and other countries. It must be able to receive mail.</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>Booking link<input className={control} name="booking_url" type="url" maxLength={300} defaultValue={settings.booking_url} placeholder="Optional" /></label>
              <label>Tone<input className={control} name="tone" maxLength={120} defaultValue={settings.tone} /></label>
            </div>
            <span />
          </fieldset>
        </StateForm>
      </section>

      <section className={`mt-4 ${box}`}>
        <h2 className="font-medium">3. Outreach mailbox</h2>
        {boxes.length ? (
          <ul className="mt-2 grid gap-3">
            {boxes.map((item) => {
              const state = states.get(item.address);
              return (
                <li key={item.address} className="border-t border-ink/10 pt-3 text-sm first:border-0 first:pt-0">
                  <p className="break-words font-medium">{item.address}</p>
                  <p className="text-ink/65">Up to {allowedToday(settings.daily_cap, state?.first_sent_at || null)} emails a day now. {state?.checked_at ? `Read ${deskTime(state.checked_at)}.` : "Not read yet."}</p>
                  {state?.error ? <Note>{state.error} It does not send until this works.</Note> : null}
                  {owner ? <StateForm action={testMailbox} label="Send me a test" pendingLabel="Sending…" small className="mt-2"><input type="hidden" name="address" value={item.address} /></StateForm> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-2 text-sm text-ink/75">
            <p>Use a mailbox on a second domain, not your main one. If some people mark first emails as spam, your normal email keeps arriving.</p>
            <p className="mt-2">Then add <code>OUTREACH_SMTP_USER</code> and <code>OUTREACH_SMTP_PASS</code> in the hosting settings and deploy again. SALES_REP.md in the project explains each step.</p>
          </div>
        )}
      </section>

      <section className={`mt-4 ${box}`}>
        <h2 className="font-medium">4. Limits</h2>
        <StateForm action={saveLimits} label="Save limits" pendingLabel="Saving…" dark className="mt-3">
          <fieldset disabled={!owner} className="grid gap-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Emails a day from each mailbox
                <input className={control} name="daily_cap" type="number" min={1} max={50} defaultValue={settings.daily_cap} />
                <span className="text-xs text-ink/55">A new mailbox starts at 5 and grows by 2 a day.</span>
              </label>
              <label>
                Companies a day to read with AI
                <input className={control} name="research_cap" type="number" min={0} max={200} defaultValue={settings.research_cap} />
                <span className="text-xs text-ink/55">This is what uses kie.ai credits.</span>
              </label>
            </div>
            <label>
              Answers to companies
              <select className={control} name="answer_mode" defaultValue={settings.answer_mode}>
                <option value="draft">Write a suggestion, a person sends it</option>
                <option value="auto">Send simple answers by itself, at most 2 for each company</option>
              </select>
              <span className="text-xs text-ink/55">Prices, contracts and complaints always wait for a person. An answer nobody read says that an AI assistant wrote it.</span>
            </label>
            <span />
          </fieldset>
        </StateForm>
        {!owner ? <p className="mt-2 text-xs text-ink/55">Only an owner can change these.</p> : null}
      </section>
    </div>
  );
}
