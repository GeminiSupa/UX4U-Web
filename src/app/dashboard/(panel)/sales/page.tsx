import Link from "next/link";
import { box, NeedsSetup, Note, SalesNav, small } from "@/components/sales/SalesNav";
import { StateForm } from "@/components/StateForm";
import { ViewOnly } from "@/components/ViewOnly";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { runTurnNow, turnSendingOff, turnSendingOn } from "@/lib/sales/actions";
import { missingForSending } from "@/lib/sales/engine";
import { ANGLES, type ProspectStatus } from "@/lib/sales/shared";
import { getSalesSettings, listCampaigns, SALES, salesCounts } from "@/lib/sales/store";
import { deskTime } from "@/lib/time";

export const dynamic = "force-dynamic";
// A whole turn reads mail, sends and writes.
export const maxDuration = 300;

const STATE = { active: "Running", paused: "Paused", done: "Finished" } as const;

export default async function SalesPage() {
  const user = await requireArea("sales", "view");
  const canEdit = can(user, "sales", "edit");
  const settings = await getSalesSettings();
  if (!settings) return <NeedsSetup />;
  const [campaigns, counts] = await Promise.all([listCampaigns(), salesCounts()]);
  const of = (campaign: string | null, ...statuses: ProspectStatus[]) =>
    counts.prospects.filter((row) => (!campaign || row.campaign_id === campaign) && (!statuses.length || statuses.includes(row.status))).reduce((sum, row) => sum + row.n, 0);
  const reached = (campaign: string) => counts.reached.find((row) => row.campaign_id === campaign)?.n || 0;
  const missing = missingForSending(settings);
  const approving = of(null, "review");
  const angles = [...counts.angles].sort((a, b) => b.good / b.sent - a.good / a.sent || b.replied / b.sent - a.replied / a.sent);
  const share = (part: number, total: number) => `${part} (${Math.round((part / Math.max(total, 1)) * 100)}%)`;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl">Sales rep</h1>
          <p className="mt-2 max-w-xl text-sm text-ink/65">Finds companies that may buy, writes to them, follows up and reads their answers.</p>
          <p className="mt-1 text-xs text-ink/50">{settings.last_run_at ? `Last run ${deskTime(settings.last_run_at)}. ${settings.last_result}` : "Not run yet."} It runs by itself every hour.</p>
        </div>
        {canEdit ? <StateForm action={runTurnNow} label="Run now" pendingLabel="Working… (up to 5 minutes)" /> : null}
      </div>
      <SalesNav on="home" waiting={counts.waiting} />
      <ViewOnly show={!canEdit} />
      {settings.last_error ? <Note>Problem in the last run: {settings.last_error}</Note> : null}

      <section className={`mt-5 ${box}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">{settings.sending_on ? "Sending is on" : "Sending is off"}</h2>
          {settings.sending_on && canEdit ? <form action={turnSendingOff}><button type="submit" className={small}>Stop all sending</button></form> : null}
        </div>
        {settings.sending_on ? (
          <p className="mt-1 text-sm text-ink/65">{counts.sent_today} sent in the last 24 hours. Emails leave in the office hours of each company.</p>
        ) : (
          <>
            {settings.stopped_reason ? <p className="mt-1 text-sm text-ink/80">{settings.stopped_reason}</p> : null}
            {missing.length ? (
              <p className="mt-1 text-sm text-ink/65">Companies can be found and emails written, but nothing leaves. Still missing: {missing.join(", ")}. <Link href={`${SALES}/setup`} className="text-moss underline">Open Setup</Link></p>
            ) : user.role === "owner" ? (
              <StateForm action={turnSendingOn} label="Turn sending on" pendingLabel="Turning on…" dark className="mt-2">
                <label className="mb-3 flex items-start gap-2 text-sm">
                  <input type="checkbox" name="sure" className="mt-1" />
                  <span>I have read some of the emails, and I am responsible for writing to these companies lawfully.</span>
                </label>
              </StateForm>
            ) : <p className="mt-1 text-sm text-ink/65">An owner can turn it on.</p>}
          </>
        )}
      </section>

      {approving || counts.waiting ? (
        <section className="mt-4 rounded-xl border border-moss/30 bg-moss/5 p-4 text-sm">
          <h2 className="font-medium">Waiting for you</h2>
          <ul className="mt-1 grid gap-1">
            {counts.waiting ? <li><Link href={`${SALES}/replies`} className="text-moss underline">{counts.waiting} answer{counts.waiting === 1 ? "" : "s"} to look at</Link></li> : null}
            {campaigns.filter((item) => of(item.id, "review")).map((item) => (
              <li key={item.id}><Link href={`${SALES}/${item.id}`} className="text-moss underline">{of(item.id, "review")} to approve in {item.name}</Link></li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-lg">Campaigns</h2>
        {canEdit && settings.offer ? <Link href={`${SALES}/new`} className="inline-flex min-h-8 items-center rounded-full bg-ink px-4 text-sm text-paper">New campaign</Link> : null}
      </div>
      {!settings.offer ? (
        <p className="mt-3 text-sm text-ink/65">First tell the sales rep what you sell. <Link href={`${SALES}/setup`} className="text-moss underline">Give it your website</Link></p>
      ) : !campaigns.length ? (
        <p className="mt-3 text-sm text-ink/55">No campaign yet. One campaign is one kind of company with one offer.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-ink/10 bg-white">
          <table className="stack w-full text-left text-sm">
            <thead className="border-b border-ink/10 text-xs text-ink/50">
              <tr><th className="p-3 font-normal">Campaign</th><th className="p-3 font-normal">Companies</th><th className="p-3 font-normal">Written to</th><th className="p-3 font-normal">Answered</th><th className="p-3 font-normal">Interested</th><th className="p-3 font-normal">Won</th></tr>
            </thead>
            <tbody>
              {campaigns.map((item) => (
                <tr key={item.id} className="border-b border-ink/5 last:border-0">
                  <td className="p-3"><Link href={`${SALES}/${item.id}`} className="font-medium underline decoration-ink/20 underline-offset-2">{item.name}</Link><span className="block text-xs text-ink/55">{STATE[item.status]}{item.mode === "auto" ? ", autopilot" : ""}</span></td>
                  <td data-label="Companies" className="p-3 tabular-nums">{of(item.id)}</td>
                  <td data-label="Written to" className="p-3 tabular-nums">{reached(item.id)}</td>
                  <td data-label="Answered" className="p-3 tabular-nums">{of(item.id, "replied", "interested", "won", "later", "declined")}</td>
                  <td data-label="Interested" className="p-3 tabular-nums">{of(item.id, "interested", "won")}</td>
                  <td data-label="Won" className="p-3 tabular-nums">{of(item.id, "won")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {angles.length ? (
        <section className="mt-8">
          <h2 className="font-serif text-lg">Which opening works</h2>
          <p className="mt-1 text-sm text-ink/60">The rep uses the best one more often, and keeps trying the others.</p>
          <table className="mt-2 w-full max-w-lg text-left text-sm">
            <thead className="text-xs text-ink/50"><tr><th className="py-1 font-normal">Opening</th><th className="font-normal">Sent</th><th className="font-normal">Answered</th><th className="font-normal">Interested</th></tr></thead>
            <tbody>
              {angles.map((row) => (
                <tr key={row.angle} className="border-t border-ink/10 tabular-nums"><td className="py-1.5">{ANGLES[row.angle as keyof typeof ANGLES]?.label || row.angle}</td><td>{row.sent}</td><td>{share(row.replied, row.sent)}</td><td>{share(row.good, row.sent)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
