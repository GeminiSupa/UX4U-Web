import Link from "next/link";
import { notFound } from "next/navigation";
import { AddTask } from "@/components/crm/AddTask";
import { Related } from "@/components/crm/Related";
import { ContactLinks } from "@/components/ContactLinks";
import { SendMessageButton } from "@/components/relay/SendMessageButton";
import { SubmitButton } from "@/components/SubmitButton";
import { ViewOnly } from "@/components/ViewOnly";
import { can } from "@/lib/access";
import { listUsers, requireArea } from "@/lib/auth";
import { crmReady, getLead } from "@/lib/crm";
import { saveLeadDetails, setLeadStage, startProject } from "@/lib/crm-actions";
import { leadStage, LEAD_STAGES } from "@/lib/crm-shared";
import { studioDay } from "@/lib/studio/shared";
import { deskTime } from "@/lib/time";
import { control } from "@/lib/ui";

export const dynamic = "force-dynamic";

const SAVED: Record<string, string> = { "1": "Saved.", stage: "Stage changed.", task: "Task added." };

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireArea("leads", "view");
  const canEdit = can(user, "leads", "edit");
  const query = await searchParams;
  const lead = await getLead((await params).id);
  if (!lead) notFound();
  const [ready, staff] = await Promise.all([crmReady(), listUsers().catch(() => [])]);
  const owners = staff.filter((person) => person.active && can(person, "leads", "view"));
  const stage = leadStage(lead);
  const name = lead.business_name || lead.contact_name || "Lead";
  const over = stage === "won" || stage === "lost";
  const late = Boolean(lead.follow_up_on && lead.follow_up_on <= studioDay()) && !over;
  const notice = SAVED[query.saved || ""] || "";

  return (
    <div className="max-w-5xl">
      <Link href="/dashboard/leads" className="text-sm text-ink/60">← Leads</Link>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 dir="auto" className="min-w-0 break-words font-serif text-2xl">{name}</h1>
        <span className={`rounded-full px-2.5 py-1 text-xs ${LEAD_STAGES.find((item) => item.id === stage)!.tone}`}>{LEAD_STAGES.find((item) => item.id === stage)!.label}</span>
        {late ? <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs text-red-800">Follow up now</span> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <ContactLinks phones={lead.phones} emails={lead.emails} name={name} />
        {canEdit && can(user, "phone", "edit") ? <SendMessageButton phone={lead.phones} whatsapp={lead.whatsapp} name={name} defaultChannel={lead.whatsapp ? "whatsapp" : "sms"} about={{ kind: "lead", id: lead.id }} /> : null}
        {/^https?:\/\//i.test(lead.website) ? <a href={lead.website} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center px-2 text-moss">Website</a> : null}
      </div>
      <div role="status">{notice ? <p className="mt-3 text-sm text-moss">{notice}</p> : null}</div>
      {query.error ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{query.error === "project" ? "Could not start the project. Run supabase/workspace.sql and supabase/crm.sql once, then try again." : query.error === "email" ? "That email address already belongs to another lead. Nothing was saved." : "Could not save that. Try again."}</p> : null}
      {!ready ? <p className="mt-3 rounded-lg border border-amber-800/20 bg-amber-50 px-3 py-2 text-sm">{user.role === "owner" ? <>Run <code>supabase/crm.sql</code> in Supabase to turn on stages, follow-up dates and owners.</> : "Ask an owner to turn on stages, follow-up dates and owners."}</p> : null}
      <ViewOnly show={!canEdit} />

      {ready ? (
        <section className="mt-4" aria-labelledby="stage">
          <h2 id="stage" className="text-sm font-medium">Stage</h2>
          <form action={setLeadStage} className="mt-2 flex flex-wrap gap-1.5">
            <input type="hidden" name="id" value={lead.id} />
            {LEAD_STAGES.map((item) => (
              <button key={item.id} type="submit" name="stage" value={item.id} disabled={!canEdit} aria-pressed={item.id === stage} className={`min-h-9 rounded-full px-3.5 text-sm ${item.id === stage ? "bg-ink text-paper" : "border border-ink/15 bg-white hover:bg-ink/5 disabled:opacity-60"}`}>
                {item.label}
              </button>
            ))}
          </form>
          <p className="mt-1.5 text-xs text-ink/60">From Talking on, the Sales rep stops writing to them.</p>
          {stage === "won" && can(user, "work_projects", "edit") ? (
            <form action={startProject} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-ink/10 bg-white p-3 text-sm">
              <input type="hidden" name="id" value={lead.id} />
              <label className="min-w-0 flex-1 sm:max-w-sm">Project name<input className={control} name="name" defaultValue={name.slice(0, 120)} required maxLength={120} /></label>
              <SubmitButton label="Start project" pendingLabel="Starting" dark />
            </form>
          ) : null}
        </section>
      ) : null}

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-ink/10 bg-white p-3" aria-labelledby="details">
          <h2 id="details" className="text-sm font-medium">Details</h2>
          <form action={saveLeadDetails} className="mt-2">
            <fieldset disabled={!canEdit} className="m-0 grid min-w-0 gap-3 border-0 p-0 text-sm sm:grid-cols-2">
              <input type="hidden" name="id" value={lead.id} />
              {ready ? (
                <>
                  <label>Follow up on<input className={control} type="date" name="follow_up_on" defaultValue={lead.follow_up_on || ""} /></label>
                  <label>
                    Who looks after them
                    <select className={control} name="owner_id" defaultValue={lead.owner_id || ""}>
                      <option value="">Nobody yet</option>
                      {owners.map((person) => <option key={person.id} value={person.id}>{person.name || person.email}</option>)}
                    </select>
                  </label>
                </>
              ) : null}
              <label className="sm:col-span-2">Notes<textarea className={control} name="notes" rows={6} defaultValue={lead.notes} maxLength={8000} /></label>
              <label>Business<input className={control} name="business_name" defaultValue={lead.business_name} maxLength={300} /></label>
              <label>Contact person<input className={control} name="contact_name" defaultValue={lead.contact_name} maxLength={300} /></label>
              <label>Email<input className={control} name="emails" defaultValue={lead.emails} maxLength={1000} /></label>
              <label>Phone<input className={control} name="phones" defaultValue={lead.phones} maxLength={1000} /></label>
              <label>Website<input className={control} name="website" defaultValue={lead.website} maxLength={300} /></label>
              <label>City<input className={control} name="city" defaultValue={lead.city} maxLength={300} /></label>
              <label>Category<input className={control} name="category" defaultValue={lead.category} maxLength={300} /></label>
              {canEdit ? <div className="sm:col-span-2"><SubmitButton label="Save" pendingLabel="Saving" dark /></div> : null}
            </fieldset>
          </form>
          <p className="mt-3 text-xs text-ink/60">Added {deskTime(lead.created_at)}</p>
        </section>
        <div className="space-y-3">
          <Related user={user} kind="lead" id={lead.id} emails={lead.emails} phones={[lead.phones, lead.whatsapp || ""].join(";")} title="Everything with this customer" empty="No emails, tasks, projects or messages yet." />
          {ready ? <AddTask user={user} kind="lead" id={lead.id} title={`Follow up with ${name}`} client={name} /> : null}
        </div>
      </div>
    </div>
  );
}
