import "server-only";
import { randomUUID } from "node:crypto";
import { aiConfigured } from "../ai";
import { unsubscribeUrl } from "../autopilot";
import { isEmailAddress } from "../email";
import { mapCategories, searchMap } from "../maps";
import { admin } from "../supabase";
import { judgeCompany, readAnswer, searchCompanies, writeSequence, type Candidate } from "./brain";
import { advanceLead, leadWithEmail } from "../crm";
import { readOutreachMailbox } from "./mailbox";
import {
  allowedToday, chooseAngle, companyDomain, countryName, domainCountry, FOLLOWUP_DAYS, inOfficeHours, isCompanySite, needsPerson,
  nextOfficeTime, pickEmail, refusesOffers, ruleFor, signature, tooManyBounces, validZone, withFooter,
  type Campaign, type Prospect, type SalesEmail, type SalesSettings
} from "./shared";
import { acceptsMail, readSite, SiteError, type SiteRead } from "./site";
import {
  emailsFor, getCampaign, getSalesSettings, isStopped, mailboxStates, must, outreachMailboxes, SALES, salesCounts, sendFrom, stopWriting, tellSales,
  type Mailbox, type MailboxState
} from "./store";

/**
 * One turn of the sales rep: read answers first, then send what is due, then find and write to new companies.
 * Every step can be interrupted: work is claimed in the database, and an email in doubt is never sent twice.
 */

const LEASE_MS = 6 * 60000;
const DAY = 86400000;
const now = () => new Date().toISOString();
const lab = () => process.env.NODE_ENV !== "production" && process.env.SALES_LAB === "1";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (error: unknown, fallback: string) => {
  const message = error instanceof Error && error.message ? error.message : fallback;
  return /aborted|timeout/i.test(message) ? "The AI took too long." : message.slice(0, 300);
};

const setProspect = (id: string, patch: Partial<Prospect> & Record<string, unknown>) =>
  must(admin().from("sales_prospects").update({ ...patch, updated_at: now() }).eq("id", id));

/** What is still missing before the first email may go out. */
export function missingForSending(settings: SalesSettings) {
  return [
    !settings.company || !settings.offer ? "what you sell" : "",
    !settings.signer_name ? "the name of the person who signs" : "",
    !settings.postal_address ? "your postal address" : "",
    !outreachMailboxes().length ? "an outreach mailbox" : "",
    !unsubscribeUrl("a@example.com") ? "DASHBOARD_SECRET, for the unsubscribe link" : ""
  ].filter(Boolean);
}

/* ---------------------------------------------------------------- Finding */

type FindResult = { added: number; note: string };

export async function addCompanies(campaign: Campaign, found: Candidate[], extra: Record<string, { lead_id?: string }> = {}): Promise<number> {
  const rows = new Map<string, Record<string, unknown>>();
  for (const item of found) {
    const domain = companyDomain(item.website);
    if (!isCompanySite(domain)) continue;
    rows.set(domain, { campaign_id: campaign.id, domain, website: item.website, company: item.company || domain, why_found: item.why, country: item.country, city: item.city, lead_id: extra[domain]?.lead_id || null });
  }
  if (!rows.size) return 0;
  const saved = await must(admin().from("sales_prospects").upsert([...rows.values()], { onConflict: "domain", ignoreDuplicates: true }).select("id"));
  return (saved as unknown[]).length;
}

async function findCompanies(settings: SalesSettings, campaign: Campaign, room: number): Promise<FindResult> {
  const supabase = admin();
  const sources = campaign.sources.filter((source) => source !== "map" || mapCategories.some((item) => item.id === campaign.map_category));
  if (!sources.length) return { added: 0, note: "Choose where to look in the campaign settings." };
  const source = sources[campaign.find_count % sources.length];
  // The web and map searches each work through the places at their own pace.
  const round = Math.floor(campaign.find_count / sources.length);
  const count = Math.min(room, 20);

  if (source === "web") {
    const known = (await must(supabase.from("sales_prospects").select("domain").order("created_at", { ascending: false }).limit(1000))) as { domain: string }[];
    const found = await searchCompanies(settings, { ...campaign, find_count: round }, known.map((row) => row.domain), count);
    const added = await addCompanies(campaign, found);
    return { added, note: `Web search: ${found.length} found, ${added} new.` };
  }
  if (source === "map") {
    const places = campaign.places.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!places.length) return { added: 0, note: "The map search needs at least one place." };
    const place = places[round % places.length];
    // Wider circles each time all places have been searched.
    const radiusKm = [5, 10, 25][Math.min(2, Math.floor(round / places.length))];
    const result = await searchMap({ category: campaign.map_category, city: place, keyword: "", needPhone: false, needWebsite: true, radiusKm, limit: 80 });
    const added = await addCompanies(
      campaign,
      result.places.map((row) => ({ company: row.business_name, website: row.website, country: /^[A-Z]{2}$/.test(row.country) ? row.country : "", city: row.city, why: `${row.category} on the map near ${place}` }))
    );
    return { added, note: `Map near ${place}: ${result.places.length} with a website, ${added} new.` };
  }
  const leads = (await must(
    supabase.from("leads").select("id, business_name, website, city, category").eq("contacted", false).neq("consent_status", "do_not_contact").neq("website", "").order("created_at", { ascending: false }).limit(300)
  )) as { id: string; business_name: string; website: string; city: string; category: string }[];
  const extra = Object.fromEntries(leads.map((lead) => [companyDomain(lead.website), { lead_id: lead.id }]));
  const added = await addCompanies(campaign, leads.map((lead) => ({ company: lead.business_name, website: lead.website, country: "", city: lead.city, why: `From Leads${lead.category ? `: ${lead.category}` : ""}` })), extra);
  return { added, note: `Leads list: ${leads.length} not contacted, ${added} new.` };
}

async function runFind(settings: SalesSettings, campaign: Campaign, room: number): Promise<FindResult & { failed?: boolean }> {
  const supabase = admin();
  try {
    const result = await findCompanies(settings, campaign, room);
    await must(
      supabase.from("sales_campaigns").update({
        find_count: campaign.find_count + 1, empty_finds: result.added ? 0 : campaign.empty_finds + 1, last_find_at: now(), find_note: result.note, updated_at: now()
      }).eq("id", campaign.id)
    );
    return result;
  } catch (error) {
    // A busy search service is not an empty one, but the next source gets its turn.
    const note = say(error, "The search failed.");
    await must(supabase.from("sales_campaigns").update({ find_count: campaign.find_count + 1, last_find_at: now(), find_note: note }).eq("id", campaign.id));
    return { added: 0, note, failed: true };
  }
}

/* ---------------------------------------------------------------- Reading one company and writing to it */

async function alreadyKnown(domain: string) {
  if (await isStopped(`x@${domain}`)) return "They asked not to be contacted.";
  const supabase = admin();
  const wrote = (await must(supabase.from("inquiries").select("id").ilike("email", `%@${domain}`).limit(1))) as unknown[];
  if (wrote.length) return "They already wrote to us. Answer them in the Inbox.";
  const blocked = (await must(supabase.from("leads").select("id").eq("consent_status", "do_not_contact").ilike("website", `%${domain}%`).limit(1))) as unknown[];
  return blocked.length ? "Marked \"do not contact\" in Leads." : "";
}

/** Null when the company may be written to, otherwise why not. */
const countryBlock = (codes: string[]) => {
  if (ruleFor(codes) !== "blocked") return null;
  const code = codes.find((item) => ruleFor([item]) === "blocked") || "";
  return `Email to companies in ${countryName(code)} needs their permission first.`;
};

async function prepare(settings: SalesSettings, campaign: Campaign, prospect: Prospect): Promise<"written" | "skipped"> {
  const supabase = admin();
  const skip = async (note: string, extra: Record<string, unknown> = {}) => {
    await setProspect(prospect.id, { status: "skipped", status_note: note, ...extra });
    return "skipped" as const;
  };
  // Free checks first, so credits are only spent on companies that can be written to.
  if (prospect.domain === companyDomain(settings.website)) return skip("That is us.");
  const known = await alreadyKnown(prospect.domain);
  if (known) return skip(known);
  const early = countryBlock([domainCountry(prospect.domain), prospect.country]);
  if (early) return skip(early);

  let site: SiteRead;
  try {
    site = await readSite(prospect.website);
  } catch (error) {
    if (error instanceof SiteError) return skip(error.message);
    throw error;
  }
  const domain = companyDomain(site.website);
  if (domain !== prospect.domain) {
    if (!isCompanySite(domain)) return skip("Has no website of its own.");
    const twin = (await must(supabase.from("sales_prospects").select("id").eq("domain", domain).limit(1))) as unknown[];
    if (twin.length) return skip(`Same company as ${domain}, which is already on the list.`);
    const other = await alreadyKnown(domain);
    if (other) return skip(other);
  }
  if (site.pages.some((page) => refusesOffers(page.text))) return skip("Their website asks not to be sent offers.");
  if (!pickEmail(site.emails, domain)) return skip("No email address for general contact on the website.");

  const result = await judgeCompany(settings, campaign, prospect, site);
  const place = {
    company: result.company, website: site.website, score: result.score, reason: result.reason, facts: result.facts, language: result.language,
    country: result.country || prospect.country || domainCountry(domain), city: result.city || prospect.city, contact_name: result.contact_name, contact_role: result.contact_role, researched_at: now()
  };
  if (result.competitor) return skip("Sells the same as we do.", place);
  if (result.score < campaign.min_score) return skip(`Score ${result.score} is under ${campaign.min_score}.`, place);
  const countries = [domainCountry(domain), prospect.country, result.country].filter(Boolean);
  const late = countryBlock(countries);
  if (late) return skip(late, place);

  const chosen = pickEmail(site.emails, domain, result.contact_name)!;
  if ((await acceptsMail(chosen.email)) === false) return skip("Their published address cannot receive email.", place);
  if (await isStopped(chosen.email)) return skip("They asked not to be contacted.", place);
  const used = (await must(supabase.from("sales_prospects").select("id").eq("email", chosen.email).neq("id", prospect.id).limit(1))) as unknown[];
  if (used.length) return skip("Another company on the list uses the same address.", place);

  const ready: Prospect = { ...prospect, ...place, email: chosen.email, email_source: chosen.page, timezone: validZone(result.timezone, place.country) };
  const angle = chooseAngle((await salesCounts()).angles);
  // Saved before writing, so a failed attempt still counts towards the daily limit on credits.
  await setProspect(prospect.id, { ...place, email: ready.email, email_source: ready.email_source, timezone: ready.timezone, angle });
  const sequence = await writeSequence(settings, campaign, ready, angle);

  // Leftovers of an attempt that was cut off.
  await must(supabase.from("sales_emails").delete().eq("prospect_id", prospect.id).eq("status", "draft"));
  await must(
    supabase.from("sales_emails").insert(
      sequence.emails.map((mail, step) => ({ campaign_id: campaign.id, prospect_id: prospect.id, step, subject: mail.subject, body: mail.body, warnings: sequence.warnings[step] }))
    )
  );
  const clean = !sequence.warnings.some((list) => list.length);
  if (campaign.mode === "auto" && clean && ruleFor(countries) === "auto") {
    await release(ready, "Autopilot");
  } else {
    const why = campaign.mode !== "auto" ? "" : !clean ? "Autopilot left this to you: the checker found something." : `Autopilot leaves ${countryName(ready.country) || "companies with an unknown country"} to you.`;
    await setProspect(prospect.id, { status: "review", status_note: why });
  }
  return "written";
}

/** Puts an approved sequence in the queue. Follow-ups get their date when the email before them is sent. */
export async function release(prospect: Prospect, by: string) {
  const supabase = admin();
  const start = nextOfficeTime(new Date(), validZone(prospect.timezone, prospect.country), prospect.country).toISOString();
  await must(supabase.from("sales_emails").update({ status: "ready", approved_by_name: by }).eq("prospect_id", prospect.id).eq("kind", "step").eq("status", "draft"));
  await must(supabase.from("sales_emails").update({ send_after: start }).eq("prospect_id", prospect.id).eq("kind", "step").eq("step", 0).eq("status", "ready"));
  await setProspect(prospect.id, { status: "ready", status_note: "" });
}

/** Works on found companies until time, the daily limit, or the list runs out. */
async function prepareBatch(settings: SalesSettings, campaign: Campaign, max: number, deadline: number) {
  const supabase = admin();
  const queue = (await must(
    supabase.from("sales_prospects").select("*").eq("campaign_id", campaign.id).eq("status", "found").order("tries").order("created_at").limit(Math.max(max * 3, 12))
  )) as Prospect[];
  const done = { written: 0, skipped: 0, failed: 0, problem: "" };
  let researched = 0;
  const worker = async () => {
    for (let prospect = queue.shift(); prospect; prospect = queue.shift()) {
      // One company normally takes under a minute; the reserve covers slow answers.
      if (researched >= max || Date.now() > deadline - 110000 || done.failed >= 4) return;
      const claimed = (await must(
        supabase.from("sales_prospects").update({ status: "working", tries: prospect.tries + 1, updated_at: now() }).eq("id", prospect.id).eq("status", "found").select("id")
      )) as unknown[];
      if (!claimed.length) continue;
      researched += 1;
      try {
        const result = await prepare(settings, campaign, prospect);
        done[result] += 1;
        // Companies left out for free do not use up the batch.
        if (result === "skipped") {
          const [row] = (await must(supabase.from("sales_prospects").select("researched_at").eq("id", prospect.id))) as { researched_at: string | null }[];
          if (!row?.researched_at) researched -= 1;
        }
      } catch (error) {
        done.failed += 1;
        done.problem = say(error, "Something went wrong.");
        await setProspect(prospect.id, { status: prospect.tries >= 2 ? "failed" : "found", status_note: done.problem });
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return done;
}

export type CampaignRun = { ok: boolean; message: string };

/** One batch for one campaign. `asked`: someone pressed the button, so the waiting pile and pause between searches do not hold it back. */
export async function workCampaign(settings: SalesSettings, campaign: Campaign, deadline: number, asked: boolean): Promise<CampaignRun> {
  const supabase = admin();
  if (!aiConfigured()) return { ok: false, message: "Add KIE_API_KEY to the server environment first." };
  if (!settings.company || !settings.offer) return { ok: false, message: "First tell the sales rep what you sell, in Setup." };
  const counts = await salesCounts();
  const mine = counts.prospects.filter((row) => row.campaign_id === campaign.id);
  const count = (...statuses: string[]) => mine.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row.n, 0);
  const left = settings.research_cap - counts.researched_today;
  // Reaching the limit is how it should work, so only someone who asked for more is told.
  if (left <= 0) return { ok: !asked, message: asked ? `Today's limit of ${settings.research_cap} companies is used up. Change it in Setup.` : "Nothing more today." };
  // Writing more than can be approved and sent only burns credits.
  const pile = Math.max(15, settings.daily_cap * 2);
  if (!asked && count("review", "ready") >= pile) return { ok: true, message: "Enough emails are waiting." };

  let found = "";
  const total = mine.reduce((sum, row) => sum + row.n, 0);
  const room = campaign.max_companies - total;
  if (count("found") < 5) {
    const rested = Date.now() - Date.parse(campaign.last_find_at) > (asked ? 0 : 3 * 3600000);
    if (room <= 0) found = "This campaign reached its number of companies.";
    else if (!asked && campaign.empty_finds >= 3) found = "The searches find nothing new. Widen the audience or the places.";
    else if (rested) {
      const result = await runFind(settings, campaign, room);
      found = result.note;
      if (result.failed && !count("found")) return { ok: false, message: result.note };
    }
  }
  const done = await prepareBatch(settings, campaign, Math.min(asked ? 6 : 10, left), deadline);
  if (!asked && room <= 0 && !count("found", "working", "review", "ready", "contacted")) {
    await must(supabase.from("sales_campaigns").update({ status: "done", updated_at: now() }).eq("id", campaign.id));
  }
  const parts = [found, done.written ? `Wrote to ${done.written}: see Needs approval${campaign.mode === "auto" ? " and Approved" : ""}.` : "", done.skipped ? `Left out ${done.skipped}.` : "", done.failed ? `${done.failed} did not work: ${done.problem}` : ""];
  return { ok: !done.failed || done.written > 0, message: parts.filter(Boolean).join(" ") || "Nothing to do right now." };
}

/* ---------------------------------------------------------------- Sending */

async function stopSending(reason: string) {
  await must(admin().from("sales_settings").update({ sending_on: false, stopped_reason: reason }).eq("id", 1));
  await tellSales(`Sending stopped: ${reason}`, SALES, true);
}

async function checkHealth(settings: SalesSettings) {
  const supabase = admin();
  // Counted from when sending was last turned on, so an owner who fixed the list can go on.
  const since = new Date(Math.max(Date.now() - 30 * DAY, Date.parse(settings.sending_from) || 0)).toISOString();
  const sent = await supabase.from("sales_emails").select("id", { count: "exact", head: true }).eq("kind", "step").eq("direction", "out").gte("sent_at", since);
  const bounced = await supabase.from("sales_prospects").select("id", { count: "exact", head: true }).eq("status", "bounced").gte("updated_at", since);
  if (sent.error || bounced.error) throw new Error("The database did not answer.");
  if (!tooManyBounces(sent.count || 0, bounced.count || 0)) return true;
  await stopSending(`${bounced.count} of the last ${sent.count} emails went to addresses that do not work. Check the companies before turning it on again.`);
  return false;
}

function unsubscribeHeaders(email: string, box: Mailbox) {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl(email)}>, <mailto:${box.address}?subject=stop>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
  };
}

const newMessageId = (box: Mailbox) => `<${randomUUID()}@${box.address.split("@")[1]}>`;

async function sentIn24Hours(box: Mailbox) {
  const { count, error } = await admin().from("sales_emails").select("id", { count: "exact", head: true })
    .eq("mailbox", box.address).eq("direction", "out").gt("sent_at", new Date(Date.now() - DAY).toISOString());
  if (error) throw new Error("The database did not answer.");
  return count || 0;
}

type Lane = { box: Mailbox; state: MailboxState; left: number; turn: number };

async function openLanes(settings: SalesSettings, states: Map<string, MailboxState>): Promise<Lane[]> {
  const lanes: Lane[] = [];
  for (const box of outreachMailboxes()) {
    const state = states.get(box.address);
    if (!state) continue;
    // A mailbox that cannot be read must not send: a "stop" could be waiting in it.
    if (state.error) continue;
    const allowed = allowedToday(settings.daily_cap, state.first_sent_at);
    const left = Math.max(0, allowed - (await sentIn24Hours(box)));
    lanes.push({ box, state, left, turn: Math.min(left, Math.max(2, Math.ceil(allowed / 5))) });
  }
  return lanes;
}

async function sendStep(settings: SalesSettings, lanes: Lane[], mail: SalesEmail): Promise<"sent" | "later" | "dropped" | "failed"> {
  const supabase = admin();
  const [prospect] = (await must(supabase.from("sales_prospects").select("*").eq("id", mail.prospect_id))) as Prospect[];
  const drop = async () => {
    await must(supabase.from("sales_emails").update({ status: "canceled" }).eq("id", mail.id).eq("status", "ready"));
    return "dropped" as const;
  };
  if (!prospect || prospect.status !== (mail.step === 0 ? "ready" : "contacted") || !isEmailAddress(prospect.email)) return drop();
  if (countryBlock([domainCountry(prospect.domain), prospect.country])) return drop();
  const zone = validZone(prospect.timezone, prospect.country);
  if (!inOfficeHours(new Date(), zone, prospect.country) && !lab()) {
    await must(supabase.from("sales_emails").update({ send_after: nextOfficeTime(new Date(), zone, prospect.country).toISOString() }).eq("id", mail.id));
    return "later";
  }
  // A conversation stays in the mailbox it began in.
  const lane = prospect.mailbox ? lanes.find((item) => item.box.address === prospect.mailbox) : [...lanes].sort((a, b) => b.left - a.left)[0];
  if (!lane || lane.turn <= 0) return "later";
  if (await isStopped(prospect.email)) {
    await stopWriting([prospect.email], "stop");
    return "dropped";
  }
  const [fresh] = (await must(supabase.from("sales_settings").select("sending_on").eq("id", 1))) as { sending_on: boolean }[];
  if (!fresh?.sending_on) return "later";

  const { box } = lane;
  const messageId = newMessageId(box);
  // Claimed, and the id saved, before anything leaves: a crash here can lose an email but never send it twice.
  const claimed = (await must(
    supabase.from("sales_emails").update({ status: "sending", claimed_at: now(), mailbox: box.address, message_id: messageId, error: "" }).eq("id", mail.id).eq("status", "ready").select("id")
  )) as unknown[];
  if (!claimed.length) return "dropped";
  lane.turn -= 1;
  lane.left -= 1;
  const before = mail.step
    ? ((await must(supabase.from("sales_emails").select("message_id").eq("prospect_id", prospect.id).eq("kind", "step").eq("status", "sent").order("step"))) as { message_id: string }[]).map((row) => row.message_id)
    : [];
  const result = await sendFrom(box, {
    to: prospect.email,
    fromName: [settings.signer_name, settings.company].filter(Boolean).join(", "),
    subject: mail.step && before.length ? `Re: ${mail.subject}` : mail.subject,
    text: withFooter(mail.body, settings, prospect, unsubscribeUrl(prospect.email)),
    messageId,
    headers: unsubscribeHeaders(prospect.email, box),
    ...(before.length ? { inReplyTo: before.at(-1), references: before } : {})
  });

  if (!result.ok && !result.uncertain && !result.refused) {
    // Certain that nothing left: try again later, and give this mailbox a rest.
    await must(supabase.from("sales_emails").update({ status: "ready", message_id: "", error: result.error, send_after: new Date(Date.now() + 2 * 3600000).toISOString() }).eq("id", mail.id));
    lane.turn = 0;
    if (/sign-in|reach the mail server/.test(result.error)) await must(supabase.from("sales_mailboxes").update({ error: result.error }).eq("address", box.address));
    return "failed";
  }
  const at = now();
  if (!result.ok && result.refused) {
    await must(supabase.from("sales_emails").update({ status: "failed", error: result.error, sent_at: at }).eq("id", mail.id));
    await stopWriting([prospect.email], "bounced");
    return "failed";
  }
  await must(supabase.from("sales_emails").update({ status: result.ok ? "sent" : "unknown", sent_at: at, error: result.ok ? "" : "The connection broke while sending. It may have arrived." }).eq("id", mail.id));
  // Only if nothing changed meanwhile: an unsubscribe during sending stays an unsubscribe.
  const moved = (await must(
    supabase.from("sales_prospects").update({ status: "contacted", mailbox: box.address, status_note: "", updated_at: at }).eq("id", prospect.id).in("status", ["ready", "contacted"]).select("id")
  )) as unknown[];
  if (moved.length) {
    const next = new Date(Date.now() + (FOLLOWUP_DAYS[mail.step] || 8) * DAY);
    await must(
      supabase.from("sales_emails").update({ send_after: nextOfficeTime(next, zone, prospect.country).toISOString() }).eq("prospect_id", prospect.id).eq("kind", "step").eq("step", mail.step + 1).eq("status", "ready")
    );
  }
  if (!lane.state.first_sent_at) {
    lane.state.first_sent_at = at;
    await must(supabase.from("sales_mailboxes").update({ first_sent_at: at }).eq("address", box.address));
  }
  if (prospect.lead_id) await supabase.from("leads").update({ contacted: true, last_outreach_at: at }).eq("id", prospect.lead_id);
  return result.ok ? "sent" : "failed";
}

async function sendDue(settings: SalesSettings, states: Map<string, MailboxState>, deadline: number) {
  const supabase = admin();
  const lanes = await openLanes(settings, states);
  const result = { sent: 0, failed: 0 };
  if (!lanes.some((lane) => lane.turn > 0)) return result;
  const active = ((await must(supabase.from("sales_campaigns").select("id").eq("status", "active"))) as { id: string }[]).map((row) => row.id);
  if (!active.length) return result;
  // Follow-ups first: finishing a conversation comes before starting one.
  const due = (await must(
    supabase.from("sales_emails").select("*").eq("kind", "step").eq("status", "ready").in("campaign_id", active).lte("send_after", now()).order("step", { ascending: false }).order("send_after").limit(200)
  )) as SalesEmail[];
  for (const mail of due) {
    if (Date.now() > deadline - 30000 || !lanes.some((lane) => lane.turn > 0)) break;
    const outcome = await sendStep(settings, lanes, mail);
    if (outcome === "sent") result.sent += 1;
    if (outcome === "failed") result.failed += 1;
    // A person does not send ten emails in the same second.
    if (outcome === "sent" && !lab()) await sleep(8000 + Math.random() * 17000);
  }
  return result;
}

/* ---------------------------------------------------------------- Answers */

/** Sends an answer in the conversation. `auto`: nobody read it first, and it says so. */
export async function sendAnswer(answerId: string, text: string, by: string, auto = false): Promise<{ ok: boolean; error: string }> {
  const supabase = admin();
  const settings = await getSalesSettings();
  const [mail] = (await must(supabase.from("sales_emails").select("*").eq("id", answerId).eq("kind", "answer"))) as SalesEmail[];
  if (!settings || !mail || mail.status !== "draft") return { ok: false, error: "This answer was already sent or replaced. Reload the page." };
  const [prospect] = (await must(supabase.from("sales_prospects").select("*").eq("id", mail.prospect_id))) as Prospect[];
  const thread = (await emailsFor([mail.prospect_id])).get(mail.prospect_id) || [];
  const last = [...thread].reverse().find((item) => item.kind === "reply");
  if (!prospect || !last) return { ok: false, error: "The conversation no longer exists." };
  const to = last.from_email || prospect.email;
  if (await isStopped(to)) return { ok: false, error: "They asked not to be written to." };
  const box = outreachMailboxes().find((item) => item.address === (last.mailbox || prospect.mailbox));
  if (!box) return { ok: false, error: `The mailbox ${last.mailbox || prospect.mailbox} is no longer connected.` };
  const messageId = newMessageId(box);
  const claimed = (await must(
    supabase.from("sales_emails").update({ status: "sending", body: text, claimed_at: now(), mailbox: box.address, message_id: messageId, approved_by_name: by }).eq("id", mail.id).eq("status", "draft").select("id")
  )) as unknown[];
  if (!claimed.length) return { ok: false, error: "This answer was already sent." };
  const ids = thread.filter((item) => item.message_id.startsWith("<") && ["sent", "received"].includes(item.status)).map((item) => item.message_id);
  const notice = auto ? `\n\n--\nWritten by the AI assistant of ${settings.company}. ${settings.signer_name} reads every conversation.` : "";
  const result = await sendFrom(box, {
    to,
    fromName: [settings.signer_name, settings.company].filter(Boolean).join(", "),
    subject: /^re:/i.test(last.subject) ? last.subject : `Re: ${last.subject}`,
    text: `${text.trim()}\n\n${signature(settings)}${notice}`,
    messageId,
    headers: unsubscribeHeaders(to, box),
    ...(last.message_id.startsWith("<") ? { inReplyTo: last.message_id, references: ids.slice(-20) } : {})
  });
  if (!result.ok && !result.uncertain) {
    await must(supabase.from("sales_emails").update({ status: "draft", message_id: "", error: result.error }).eq("id", mail.id));
    return { ok: false, error: result.error };
  }
  await must(supabase.from("sales_emails").update({ status: result.ok ? "sent" : "unknown", sent_at: now(), error: result.ok ? "" : "The connection broke while sending. It may have arrived." }).eq("id", mail.id));
  await must(supabase.from("sales_emails").update({ handled: true }).eq("prospect_id", prospect.id).eq("kind", "reply"));
  await setProspect(prospect.id, auto ? { auto_answers: prospect.auto_answers + 1 } : {});
  return result.ok ? { ok: true, error: "" } : { ok: false, error: "The connection broke while sending. Check the mailbox's Sent folder before writing again." };
}

/** An interested company belongs in Leads, where the team works. */
export async function saveLead(prospect: Prospect, note: string) {
  if (prospect.lead_id) return;
  // They may already be in Leads, from the map or the inbox.
  const known = await leadWithEmail(prospect.email);
  if (known) return void (await must(admin().from("sales_prospects").update({ lead_id: known.id }).eq("id", prospect.id)));
  const { data, error } = await admin().from("leads").insert({
    business_name: prospect.company, website: prospect.website, emails: prospect.email, contact_name: prospect.contact_name, city: [prospect.city, countryName(prospect.country)].filter(Boolean).join(", "),
    source_url: prospect.website, notes: `Sales rep: ${note}`.slice(0, 1000), contacted: true, last_outreach_at: now()
  }).select("id").single();
  const lead = error?.code === "23505" ? await leadWithEmail(prospect.email) : data;
  if (lead) await must(admin().from("sales_prospects").update({ lead_id: lead.id }).eq("id", prospect.id));
}

/** Keeps the lead in step with what happened in the sales conversation. */
export async function advanceLeadOf(prospectId: string, stage: "talking" | "won") {
  const { data } = await admin().from("sales_prospects").select("lead_id").eq("id", prospectId).maybeSingle();
  await advanceLead(data?.lead_id, stage);
}

/** Reads one answer and prepares the reply. Used by the hourly run and by the button on the page. */
export async function handleAnswer(settings: SalesSettings, reply: SalesEmail, mayAnswer: boolean): Promise<void> {
  const supabase = admin();
  const [prospect] = (await must(supabase.from("sales_prospects").select("*").eq("id", reply.prospect_id))) as Prospect[];
  const campaign = await getCampaign(reply.campaign_id);
  if (!prospect || !campaign) return;
  const link = `${SALES}/replies?id=${prospect.id}`;
  const thread = ((await emailsFor([prospect.id])).get(prospect.id) || []).filter((mail) => ["sent", "unknown", "received"].includes(mail.status) && !["bounce", "auto_reply"].includes(mail.kind));
  let reading;
  try {
    reading = await readAnswer(settings, campaign, prospect, thread.map((mail) => ({ from: mail.direction === "out" ? "us" : "them", body: mail.body })));
  } catch (error) {
    await must(supabase.from("sales_emails").update({ intent: "other", summary: `Not read by the AI: ${say(error, "no answer")} Please read it yourself.` }).eq("id", reply.id));
    await tellSales(`${prospect.company} answered. Please read it yourself.`, link);
    return;
  }
  const { intent } = reading;
  await must(supabase.from("sales_emails").update({ intent, summary: reading.summary }).eq("id", reply.id));
  if (intent === "stop" || intent === "not_interested") {
    await stopWriting([prospect.email, reply.from_email], intent === "stop" ? "stop" : "declined");
    await setProspect(prospect.id, { status: "declined", status_note: reading.summary });
    await must(supabase.from("sales_emails").update({ handled: true }).eq("id", reply.id));
    return;
  }
  const good = intent === "interested" || intent === "meeting";
  if (prospect.status !== "won") {
    const status = good ? "interested" : intent === "later" ? "later" : prospect.status === "interested" ? "interested" : "replied";
    // Without a date from them, three months is a polite pause.
    const day = reading.later_on > now().slice(0, 10) ? reading.later_on : new Date(Date.now() + 90 * DAY).toISOString().slice(0, 10);
    await setProspect(prospect.id, { status, status_note: reading.summary, later_on: intent === "later" ? day : null });
  }
  if (good) {
    await saveLead(prospect, reading.summary);
    await advanceLeadOf(prospect.id, "talking");
  }

  let answered = false;
  if (reading.reply) {
    await must(supabase.from("sales_emails").update({ status: "canceled" }).eq("prospect_id", prospect.id).eq("kind", "answer").eq("status", "draft"));
    const [draft] = (await must(
      supabase.from("sales_emails").insert({ campaign_id: prospect.campaign_id, prospect_id: prospect.id, kind: "answer", subject: reply.subject, body: reading.reply, warnings: reading.warnings }).select("id")
    )) as { id: string }[];
    const safe = !reading.needs_person && !reading.warnings.length && !needsPerson(`${reply.body.split("\n>")[0]}\n${reading.reply}`) && ["interested", "meeting", "question", "later"].includes(intent);
    if (mayAnswer && settings.answer_mode === "auto" && settings.sending_on && safe && prospect.auto_answers < 2) answered = (await sendAnswer(draft.id, reading.reply, "AI assistant", true)).ok;
    // Someone who wants to talk stays on the to-do list until a person has seen it.
    if (answered && good) await must(supabase.from("sales_emails").update({ handled: false }).eq("id", reply.id));
  }
  await tellSales(`${prospect.company}: ${reading.summary}${answered ? " The assistant answered." : ""}`, link);
}

async function readAnswers(settings: SalesSettings, deadline: number) {
  if (!aiConfigured()) return 0;
  const rows = (await must(admin().from("sales_emails").select("*").eq("kind", "reply").eq("handled", false).eq("intent", "").order("created_at").limit(20))) as SalesEmail[];
  // Two messages in a row are one answer: the newest is read, with the others in the thread.
  const newest = new Map(rows.map((row) => [row.prospect_id, row]));
  let done = 0;
  for (const row of rows) {
    if (Date.now() > deadline - 80000) break;
    if (newest.get(row.prospect_id) !== row) {
      await must(admin().from("sales_emails").update({ handled: true, intent: "other", summary: "See their next message." }).eq("id", row.id));
      continue;
    }
    await handleAnswer(settings, row, true);
    done += 1;
  }
  return done;
}

/* ---------------------------------------------------------------- Housekeeping */

async function tidy() {
  const supabase = admin();
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  // The server stopped in the middle: the email may have gone, so it is not sent again.
  const lost = (await must(
    supabase.from("sales_emails").update({ status: "unknown", sent_at: now(), error: "The server stopped while sending. It may have arrived." }).eq("status", "sending").lt("claimed_at", ago(10 * 60000)).select("prospect_id, mailbox")
  )) as { prospect_id: string; mailbox: string }[];
  for (const row of lost) await must(supabase.from("sales_prospects").update({ status: "contacted", mailbox: row.mailbox, updated_at: now() }).eq("id", row.prospect_id).eq("status", "ready"));
  await must(supabase.from("sales_prospects").update({ status: "failed", status_note: "Three attempts were cut off." }).eq("status", "working").gte("tries", 3).lt("updated_at", ago(12 * 60000)));
  await must(supabase.from("sales_prospects").update({ status: "found" }).eq("status", "working").lt("updated_at", ago(12 * 60000)));

  // A week after the last email without an answer, the conversation is over.
  const quiet = (await must(supabase.from("sales_prospects").select("id").eq("status", "contacted").lt("updated_at", ago(7 * DAY)).limit(200))) as { id: string }[];
  if (quiet.length) {
    const open = new Set(((await must(supabase.from("sales_emails").select("prospect_id").eq("kind", "step").eq("status", "ready").in("prospect_id", quiet.map((row) => row.id)))) as { prospect_id: string }[]).map((row) => row.prospect_id));
    const over = quiet.map((row) => row.id).filter((id) => !open.has(id));
    if (over.length) await must(supabase.from("sales_prospects").update({ status: "finished", updated_at: now() }).in("id", over));
  }

  const back = (await must(supabase.from("sales_prospects").select("*").eq("status", "later").lte("later_on", now().slice(0, 10)).limit(20))) as Prospect[];
  for (const prospect of back) {
    await setProspect(prospect.id, { status: "replied", later_on: null, status_note: "They asked to hear from us around now." });
    const [last] = (await must(supabase.from("sales_emails").select("id").eq("prospect_id", prospect.id).eq("kind", "reply").order("created_at", { ascending: false }).limit(1))) as { id: string }[];
    if (last) await must(supabase.from("sales_emails").update({ handled: false }).eq("id", last.id));
    await tellSales(`${prospect.company} asked to hear from you around now.`, `${SALES}/replies?id=${prospect.id}`);
  }
}

/* ---------------------------------------------------------------- The turn */

/** Runs `work` only when nobody else is working. Returns null when someone is. */
export async function withLock<T>(work: (settings: SalesSettings) => Promise<T>): Promise<T | null> {
  const supabase = admin();
  const lease = new Date(Date.now() + LEASE_MS).toISOString();
  const claimed = (await must(supabase.from("sales_settings").update({ locked_until: lease }).eq("id", 1).lt("locked_until", now()).select("*"))) as SalesSettings[];
  if (!claimed.length) return null;
  try {
    return await work(claimed[0]);
  } finally {
    await supabase.from("sales_settings").update({ locked_until: new Date(0).toISOString() }).eq("id", 1).eq("locked_until", claimed[0].locked_until);
  }
}

export type TurnResult = { state: "done" | "off" | "busy" | "failed"; message: string };

export async function salesTurn(budgetMs = 270000): Promise<TurnResult> {
  const deadline = Date.now() + budgetMs;
  if (!(await getSalesSettings())) return { state: "off", message: "" };
  try {
    const message = await withLock(async (settings) => {
      const supabase = admin();
      const notes: string[] = [];
      const problems: string[] = [];
      const attempt = async (name: string, work: () => Promise<void>) => {
        try {
          await work();
        } catch (error) {
          problems.push(`${name}: ${say(error, "failed")}`);
        }
      };
      await attempt("Tidying up", tidy);

      const boxes = outreachMailboxes();
      const states = await mailboxStates(boxes);
      let answers = 0;
      for (const box of boxes) {
        const state = states.get(box.address);
        if (!state) continue;
        const read = await readOutreachMailbox(box, state, Date.now() + 40000);
        state.error = read.error;
        answers += read.answers;
        if (read.error) problems.push(`${box.address}: ${read.error}`);
      }
      if (answers) notes.push(`${answers} answered.`);

      if (settings.sending_on) {
        await attempt("Sending", async () => {
          if (missingForSending(settings).length) throw new Error(`Missing: ${missingForSending(settings).join(", ")}.`);
          if (!(await checkHealth(settings))) return;
          const result = await sendDue(settings, states, Math.min(deadline, Date.now() + 130000));
          if (result.sent) notes.push(`${result.sent} sent.`);
          if (result.failed) notes.push(`${result.failed} not delivered.`);
        });
      }
      await attempt("Reading answers", async () => void (await readAnswers(settings, deadline)));

      const active = (await must(supabase.from("sales_campaigns").select("*").eq("status", "active").order("last_find_at"))) as Campaign[];
      for (const campaign of active) {
        if (Date.now() > deadline - 120000) break;
        await attempt(campaign.name, async () => {
          const result = await workCampaign(settings, campaign, deadline, false);
          if (!result.ok) problems.push(`${campaign.name}: ${result.message}`);
          else if (!/^(Nothing|Enough)/.test(result.message)) notes.push(`${campaign.name}: ${result.message}`);
        });
      }
      await must(supabase.from("sales_settings").update({ last_run_at: now(), last_result: notes.join(" ").slice(0, 1000) || "Nothing to do.", last_error: problems.join(" ").slice(0, 1000) }).eq("id", 1));
      return notes.join(" ") || "Nothing to do.";
    });
    return message === null ? { state: "busy", message: "" } : { state: "done", message };
  } catch (error) {
    const message = say(error, "The run failed.");
    await admin().from("sales_settings").update({ last_error: message }).eq("id", 1).then(() => null, () => null);
    return { state: "failed", message };
  }
}

