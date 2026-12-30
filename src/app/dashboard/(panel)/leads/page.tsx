import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { bulkLeads } from "@/lib/bulk-actions";
import { BulkBar, Pick, SelectAll } from "@/components/BulkBar";
import { ViewOnly } from "@/components/ViewOnly";
import Link from "next/link";
import { collectLeads, deleteLead, saveMapLeads, updateLead } from "@/lib/actions";
import { control } from "@/lib/ui";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { SwitchForm } from "@/components/ToggleForm";
import { setLeadContacted } from "@/lib/toggle-actions";
import { SubmitButton } from "@/components/SubmitButton";
import { getLeads, type Lead } from "@/lib/data";
import { isLeadStage, leadStage, LEAD_STAGES } from "@/lib/crm-shared";
import { studioDay } from "@/lib/studio/shared";
import { ContactLinks } from "@/components/ContactLinks";
import { SendMessageButton } from "@/components/relay/SendMessageButton";
import { FindingRow, SelectAllButton } from "@/components/FindingRow";
import { UseMyLocation } from "@/components/UseMyLocation";
import { limitOf, mapCategories, radiusKmOf, searchMap, type MapPlace } from "@/lib/maps";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LIST = "bulk-leads";

function on(value: string | undefined) {
  return value === "1" || value === "on";
}

function matches(lead: Lead, find: string, hasEmail: boolean, hasPhone: boolean, hasSite: boolean, notContacted: boolean) {
  if (hasEmail && !lead.emails) return false;
  if (hasPhone && !lead.phones) return false;
  if (hasSite && !lead.website) return false;
  if (notContacted && lead.contacted) return false;
  if (!find) return true;
  const haystack = [lead.business_name, lead.emails, lead.phones, lead.city, lead.category, lead.website]
    .join(" ")
    .toLowerCase();
  return haystack.includes(find);
}

export default async function LeadsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireArea("leads", "view");
  const canEdit = can(user, "leads", "edit");
  const query = await searchParams;
  const what = query.what || "restaurant";
  const where = query.where || "";
  const keyword = query.keyword || "";
  const needPhone = on(query.needPhone);
  const needSite = on(query.needSite);
  const find = (query.find || "").trim().toLowerCase();
  const hasEmail = on(query.hasEmail);
  const hasPhone = on(query.hasPhone);
  const hasSite = on(query.hasSite);
  const notContacted = on(query.open);
  const km = radiusKmOf(query.km);
  const limit = limitOf(query.limit);
  const lat = Number(query.lat);
  const lon = Number(query.lon);
  const nearMe = where === "Near me" && Number.isFinite(lat) && Number.isFinite(lon);

  let places: MapPlace[] = [];
  let mapNote = "";
  let mapError = "";
  if (where) {
    try {
      const found = await searchMap({
        category: what,
        city: where,
        keyword,
        needPhone,
        needWebsite: needSite,
        radiusKm: km,
        limit,
        lat: nearMe ? lat : undefined,
        lon: nearMe ? lon : undefined
      });
      places = found.places;
      mapNote = found.note;
    } catch (error) {
      mapError = error instanceof Error ? error.message : "The map search failed.";
    }
  }

  const saved = await getLeads();
  const today = studioDay();
  const stage = query.stage || "";
  const due = (lead: Lead) => Boolean(lead.follow_up_on && lead.follow_up_on <= today) && !["won", "lost"].includes(leadStage(lead));
  const leads = saved
    .filter((lead) => matches(lead, find, hasEmail, hasPhone, hasSite, notContacted))
    .filter((lead) => (stage === "due" ? due(lead) : !isLeadStage(stage) || leadStage(lead) === stage));
  const withEmail = leads.filter((lead) => lead.emails).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl">Leads</h1>
          <p className="mt-2 max-w-xl text-sm text-ink/65">
            Search a city or your current location, save the rows you want, then open one to see everything with that customer.
          </p>
        </div>
        <Link href="/dashboard/leads/export" className="rounded-full border border-ink/15 px-4 py-2 text-sm">
          Download CSV
        </Link>
      </div>

      {query.saved ? <p className="mt-4 text-sm text-moss">Saved {query.saved} listing{query.saved === "1" ? "" : "s"}.</p> : null}
      {query.error ? <p className="mt-4 text-sm text-red-800">{query.error}</p> : null}
      {mapError ? <p className="mt-4 text-sm text-red-800">{mapError}</p> : null}
      {mapNote ? <p className="mt-4 text-sm text-ink/70">{mapNote}</p> : null}

      {/* Open while searching. Otherwise the saved leads come first. */}
      <details open={Boolean(where) || !saved.length} className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
      <summary className="cursor-pointer text-sm">Find new businesses on the map</summary>
      <form id="map-search" method="get" className="mt-4 grid gap-2">
        {nearMe ? (
          <>
            <input type="hidden" name="lat" value={lat} />
            <input type="hidden" name="lon" value={lon} />
          </>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <label className="text-sm">
            Category
            <select className={control} name="what" defaultValue={what}>
              {mapCategories.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            City
            <input className={control} name="where" defaultValue={where} placeholder="Melbourne, or a suburb" />
          </label>
          <label className="text-sm">
            Name contains
            <input className={control} name="keyword" defaultValue={keyword} placeholder="Optional" />
          </label>
          <label className="text-sm">
            Radius
            <select className={control} name="km" defaultValue={String(km)}>
              {[1, 2, 5, 10, 25].map((value) => (
                <option key={value} value={value}>{value} km</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Results
            <select className={control} name="limit" defaultValue={String(limit)}>
              {[25, 50, 80].map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="needPhone" value="1" defaultChecked={needPhone} />
            Has a phone
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="needSite" value="1" defaultChecked={needSite} />
            Has a website
          </label>
          <button className="rounded-full bg-ink px-4 py-2 text-sm text-paper" type="submit">
            Search map
          </button>
          <UseMyLocation />
        </div>
        <p className="text-xs leading-relaxed text-ink/55">
          A city search starts at the centre. For the next batch, raise Results, widen the radius, or search a suburb such as Carlton. Use my location searches around this device, usually 5 km.
        </p>
        <div className="flex flex-wrap gap-2 text-sm">
          {[
            ["Germany", "Germany"],
            ["UAE", "United Arab Emirates"],
            ["Australia", "Australia"]
          ].map(([label, place]) => (
            <Link
              key={place}
              href={`/dashboard/leads?what=restaurant&where=${encodeURIComponent(place)}`}
              className="rounded-full border border-ink/15 px-3 py-1"
            >
              Restaurants in {label}
            </Link>
          ))}
        </div>
      </form>
      </details>

      {places.length ? (
        <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
        <form action={saveMapLeads} className="mt-4 border border-ink/10 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">{places.length} listings. Edit a cell, then save the ticked rows.</p>
              <SelectAllButton startSelected />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="readSites" />
              Also read up to 4 public websites
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="stack min-w-[760px] w-full text-left text-sm">
              <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.12em] text-ink/45">
                <tr>
                  {["", "Name", "Address", "City", "Phone", "Email", "Website", "Contact"].map((heading) => (
                    <th key={heading || "pick"} className="px-3 py-2 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {places.map((place) => (
                  <FindingRow key={place.id} place={place} checked />
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3">
            <SubmitButton label="Save selected" pendingLabel="Saving" dark />
          </div>
        </form>
        </fieldset>
      ) : where && !mapError ? (
        <p className="mt-4 text-sm text-ink/60">No listings matched those filters.</p>
      ) : null}

      {canEdit ? (
      <details className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
        <summary className="cursor-pointer text-sm">Or paste websites you already have</summary>
        <form action={collectLeads} className="mt-4 grid gap-3">
          <label className="text-sm">
            Website URLs
            <textarea className={control} name="urls" rows={4} placeholder={"https://example.com\nhttps://another-business.com"} />
          </label>
          <label className="text-sm">
            Or one public directory page
            <input className={control} name="directory" placeholder="https://example.com/members" />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm">City<input className={control} name="city" /></label>
            <label className="text-sm">Category<input className={control} name="category" placeholder="plumbers" /></label>
          </div>
          <SubmitButton label="Collect public contacts" pendingLabel="Reading pages" dark />
        </form>
      </details>
      ) : null}

      <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
        {where ? <input type="hidden" name="where" value={where} /> : null}
        {what ? <input type="hidden" name="what" value={what} /> : null}
        {keyword ? <input type="hidden" name="keyword" value={keyword} /> : null}
        <input type="hidden" name="km" value={km} />
        <input type="hidden" name="limit" value={limit} />
        {nearMe ? <input type="hidden" name="lat" value={lat} /> : null}
        {nearMe ? <input type="hidden" name="lon" value={lon} /> : null}
        {needPhone ? <input type="hidden" name="needPhone" value="1" /> : null}
        {needSite ? <input type="hidden" name="needSite" value="1" /> : null}
        <label className="w-full text-sm sm:w-64">
          Search saved
          <input className={control} name="find" defaultValue={query.find || ""} placeholder="Name, email, phone, city" />
        </label>
        <label className="text-sm">
          Stage
          <select className={control} name="stage" defaultValue={stage}>
            <option value="">Any</option>
            <option value="due">Follow up now</option>
            {LEAD_STAGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="hasEmail" value="1" defaultChecked={hasEmail} />
          Email
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="hasPhone" value="1" defaultChecked={hasPhone} />
          Phone
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="hasSite" value="1" defaultChecked={hasSite} />
          Website
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="open" value="1" defaultChecked={notContacted} />
          Not contacted
        </label>
        <button className="mb-0.5 rounded-full border border-ink/15 px-4 py-2 text-sm" type="submit">
          Filter
        </button>
      </form>
      <p className="mt-4 text-sm text-ink/60">
        {leads.length} saved rows, {withEmail} with an email.
      </p>
      <ViewOnly show={!canEdit} />
      {canEdit && leads.length ? <div className="mt-2 pl-3"><SelectAll list={LIST} /></div> : null}
      <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
      <div className="mt-1 overflow-x-auto border border-ink/10 bg-white">
        <table className="stack w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.12em] text-ink/45">
            <tr>
              {["Business", "Email and phone", "Owner and POS", "Website", "Actions"].map((heading) => (
                <th key={heading || "actions"} className="px-3 py-2 font-medium">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => {
              const formId = `lead-${lead.id}`;
              return (
                <tr key={lead.id} className="border-b border-ink/5 align-top">
                  <td className="min-w-40 px-2 py-1.5">
                    <form id={formId} action={updateLead}>
                      <input type="hidden" name="id" value={lead.id} />
                    </form>
                    <div className="flex items-center gap-3">
                      {canEdit ? <span className="mt-1 flex pl-1"><Pick list={LIST} value={lead.id} label={lead.business_name || "this lead"} /></span> : null}
                      <input className={control} name="business_name" form={formId} defaultValue={lead.business_name} placeholder="Name" aria-label="Name" />
                    </div>
                    <input className={control} name="city" form={formId} defaultValue={lead.city} placeholder="City" aria-label="City" />
                  </td>
                  <td className="min-w-44 px-2 py-1.5">
                    <input className={control} name="emails" form={formId} defaultValue={lead.emails} placeholder="Email" aria-label="Email" />
                    <input className={control} name="phones" form={formId} defaultValue={lead.phones} placeholder="Phone" aria-label="Phone" />
                  </td>
                  <td className="min-w-32 px-2 py-1.5">
                    <input className={control} name="contact_name" form={formId} defaultValue={lead.contact_name} placeholder="Owner" aria-label="Owner" />
                    <input className={control} name="current_pos" form={formId} defaultValue={lead.current_pos || ""} placeholder="Current POS" aria-label="Current POS" />
                  </td>
                  <td className="min-w-36 px-2 py-1.5">
                    <input className={control} name="website" form={formId} defaultValue={lead.website} placeholder="Website" aria-label="Website" />
                    <div className="mt-2 flex flex-wrap gap-1">
                      <ContactLinks phones={lead.phones} emails={lead.emails} name={lead.business_name} />
                      {canEdit && can(user, "phone", "edit") ? (
                        <SendMessageButton
                          phone={lead.phones}
                          whatsapp={lead.whatsapp}
                          name={lead.business_name || lead.contact_name}
                          defaultChannel={lead.whatsapp ? "whatsapp" : "sms"}
                          about={{ kind: "lead", id: lead.id }}
                        />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-2 py-2.5">
                    <div className="flex flex-col items-start gap-2.5 whitespace-nowrap">
                      {lead.outcome ? (
                        <span className={`rounded-full px-2.5 py-1 text-xs ${LEAD_STAGES.find((item) => item.id === leadStage(lead))!.tone}`}>{LEAD_STAGES.find((item) => item.id === leadStage(lead))!.label}</span>
                      ) : (
                        <SwitchForm action={setLeadContacted} fields={{ id: lead.id }} on={lead.contacted} disabled={!canEdit} label={`${lead.business_name || "Lead"}: contacted`} text={lead.contacted ? "Contacted" : "Not contacted"} />
                      )}
                      {due(lead) ? <span className="text-xs text-red-800">Follow up now</span> : null}
                      <div className="flex items-center gap-1.5">
                        <Link href={`/dashboard/leads/${lead.id}`} aria-label={`Open ${lead.business_name || lead.contact_name || "lead"}`} className="inline-flex min-h-8 items-center rounded-full border border-ink/15 px-3 text-xs hover:bg-ink/5">Open</Link>
                        <button className="min-h-8 rounded-full bg-moss px-3 text-xs text-white" type="submit" form={formId}>Save</button>
                        <form action={deleteLead}>
                          <input type="hidden" name="id" value={lead.id} />
                          <ConfirmSubmit label="Remove" question={`Remove ${lead.business_name || "this lead"}? This cannot be undone.`} className="min-h-8 rounded-full px-2 text-xs text-red-800 hover:bg-red-50" />
                        </form>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!leads.length ? (
              <tr>
                <td className="px-3 py-6 text-ink/50" colSpan={5}>{find || hasEmail || hasPhone || hasSite || notContacted || stage ? "No leads match those filters." : "No leads yet."}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      </fieldset>
      {canEdit ? (
        <BulkBar
          list={LIST}
          one="lead"
          many="leads"
          action={bulkLeads}
          fields={[{ name: "city", label: "City" }, { name: "category", label: "Category" }, { name: "current_pos", label: "Current POS" }]}
          buttons={[
            { do: "contacted", label: "Contacted" },
            { do: "open", label: "Not contacted" },
            { do: "delete", label: "Delete", danger: true, ask: "Delete {n}? This cannot be undone." }
          ]}
        />
      ) : null}
    </div>
  );
}
