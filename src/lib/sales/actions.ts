"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { StaffUser } from "../access";
import { aiConfigured } from "../ai";
import { logActivity, requireArea, requireOwner } from "../auth";
import { isEmailAddress } from "../email";
import { mapCategories } from "../maps";
import { parseUrls } from "../scrape";
import { admin } from "../supabase";
import { learnOffer, writeSequence } from "./brain";
import { addCompanies, advanceLeadOf, handleAnswer, missingForSending, release, salesTurn, saveLead, sendAnswer, withLock, workCampaign } from "./engine";
import { ANGLES, countryName, domainCountry, ruleFor, signature, SOURCES, type Angle, type Prospect, type SalesEmail } from "./shared";
import { readSite } from "./site";
import { cancelPending, emailsFor, getCampaign, getSalesSettings, must, outreachMailboxes, SALES, sendFrom, stopWriting } from "./store";

export type SalesState = { ok: boolean; message: string } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SETUP_FIRST = { ok: false, message: "Run supabase/sales.sql in Supabase first." };
const GAP = /\[[^\]\n]{1,60}\]|\{\{?[^}\n]{1,60}\}?\}/;

const text = (form: FormData, name: string, max = 2000) => String(form.get(name) || "").replace(/\r\n/g, "\n").replace(/\0/g, "").trim().slice(0, max);
const line = (form: FormData, name: string, max = 200) => text(form, name, max).replace(/\s+/g, " ");
const whole = (form: FormData, name: string, min: number, max: number, otherwise: number) => {
  const value = Number(form.get(name));
  return form.get(name) !== null && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : otherwise;
};
const refresh = () => revalidatePath("/dashboard", "layout");
const problem = (error: unknown): SalesState => ({ ok: false, message: error instanceof Error && error.message ? error.message : "That did not work. Try again." });
const who = (user: StaffUser) => user.name || user.email || "Owner";

async function prospectOf(form: FormData): Promise<Prospect | null> {
  const id = text(form, "id", 60);
  return UUID.test(id) ? ((await must(admin().from("sales_prospects").select("*").eq("id", id).maybeSingle())) as Prospect | null) : null;
}

/* ---------------------------------------------------------------- Setup */

export async function learnFromWebsite(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  if (!(await getSalesSettings())) return SETUP_FIRST;
  if (!aiConfigured()) return { ok: false, message: "Add KIE_API_KEY to the server environment first." };
  const [website] = parseUrls(text(form, "website", 300));
  if (!website) return { ok: false, message: "Enter a website address, such as www.ux4u.site." };
  try {
    const site = await readSite(website, 6);
    const profile = await learnOffer(site);
    await must(admin().from("sales_settings").update({ ...profile, website: site.website, updated_at: new Date().toISOString() }).eq("id", 1));
  } catch (error) {
    return problem(error);
  }
  await logActivity(user, "leads", "Sales rep read the website", website);
  refresh();
  redirect(`${SALES}/setup?read=1#offer`);
}

export async function saveOffer(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  const booking = text(form, "booking_url", 300);
  if (booking && !/^https:\/\/[^\s]+\.[^\s]+$/.test(booking)) return { ok: false, message: "The booking link must start with https://" };
  const company = line(form, "company", 120);
  const offer = text(form, "offer", 1500);
  if (!company || !offer) return { ok: false, message: "Fill in the company and what it sells." };
  try {
    await must(
      admin().from("sales_settings").update({
        company, offer, problems: text(form, "problems", 1500), proof: text(form, "proof"), answers: text(form, "answers"), avoid: text(form, "avoid", 500),
        tone: line(form, "tone", 120) || "plain, friendly, direct", signer_name: line(form, "signer_name", 80), signer_title: line(form, "signer_title", 80),
        postal_address: line(form, "postal_address", 250), booking_url: booking, updated_at: new Date().toISOString()
      }).eq("id", 1)
    );
  } catch (error) {
    return problem(error);
  }
  await logActivity(user, "leads", "Changed what the sales rep sells");
  refresh();
  return { ok: true, message: "Saved." };
}

export async function saveLimits(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireOwner();
  try {
    await must(
      admin().from("sales_settings").update({
        daily_cap: whole(form, "daily_cap", 1, 50, 20), research_cap: whole(form, "research_cap", 0, 200, 30), answer_mode: form.get("answer_mode") === "auto" ? "auto" : "draft"
      }).eq("id", 1)
    );
  } catch (error) {
    return problem(error);
  }
  await logActivity(user, "leads", "Changed the sales rep's limits");
  refresh();
  return { ok: true, message: "Saved." };
}

export async function turnSendingOn(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireOwner();
  const settings = await getSalesSettings();
  if (!settings) return SETUP_FIRST;
  const missing = missingForSending(settings);
  if (missing.length) return { ok: false, message: `Still missing: ${missing.join(", ")}.` };
  if (form.get("sure") !== "on") return { ok: false, message: "Tick the box first." };
  try {
    await must(admin().from("sales_settings").update({ sending_on: true, sending_from: new Date().toISOString(), stopped_reason: "" }).eq("id", 1));
  } catch (error) {
    return problem(error);
  }
  await logActivity(user, "leads", "Turned the sales rep's sending on");
  refresh();
  return { ok: true, message: "Sending is on." };
}

/** Anyone who works with leads can pull the brake. */
export async function turnSendingOff() {
  const user = await requireArea("sales", "edit");
  await must(admin().from("sales_settings").update({ sending_on: false, stopped_reason: `Turned off by ${who(user)}.` }).eq("id", 1));
  await logActivity(user, "leads", "Turned the sales rep's sending off");
  refresh();
}

export async function testMailbox(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireOwner();
  const settings = await getSalesSettings();
  const box = outreachMailboxes().find((item) => item.address === text(form, "address", 200));
  if (!settings || !box) return { ok: false, message: "That mailbox is not connected." };
  if (!isEmailAddress(user.email)) return { ok: false, message: "Your account has no email address to send the test to." };
  const result = await sendFrom(box, {
    to: user.email, fromName: [settings.signer_name, settings.company].filter(Boolean).join(", ") || undefined, subject: "Sales rep test",
    text: `This mailbox can send. This is how the end of each email looks:\n\n${signature(settings)}`, messageId: `<${randomUUID()}@${box.address.split("@")[1]}>`
  });
  if (result.ok) await admin().from("sales_mailboxes").update({ error: "" }).eq("address", box.address);
  refresh();
  return result.ok ? { ok: true, message: `Sent to ${user.email}. Check that it is not in spam.` } : { ok: false, message: result.error };
}

/* ---------------------------------------------------------------- Campaigns */

export async function saveCampaign(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  const id = text(form, "campaign", 60);
  const before = UUID.test(id) ? await getCampaign(id).catch(() => null) : null;
  if (id && !before) return { ok: false, message: "That campaign no longer exists." };
  const name = line(form, "name", 80);
  const audience = text(form, "audience", 800);
  const sources = SOURCES.map((source) => source.id).filter((source) => form.get(`source_${source}`) === "on");
  const category = mapCategories.find((item) => item.id === form.get("map_category"))?.id || "";
  const places = text(form, "places", 1500).split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 40).join("\n");
  if (!name || audience.length < 10) return { ok: false, message: "Give it a name and describe who should be written to." };
  if (!sources.length) return { ok: false, message: "Choose at least one place to look." };
  if (sources.includes("map") && (!category || !places)) return { ok: false, message: "The map search needs a kind of business and at least one place." };
  const auto = form.get("mode") === "auto";
  // Only an owner may let emails go out unread. Others can always make it stricter.
  if (auto && user.role !== "owner" && before?.mode !== "auto") return { ok: false, message: "Only an owner can turn on autopilot." };
  const row = {
    name, audience, places, offer: text(form, "offer", 800), sources, map_category: category, mode: auto ? "auto" : "review",
    min_score: whole(form, "min_score", 30, 95, 60), max_companies: whole(form, "max_companies", 1, 2000, 100), followups: whole(form, "followups", 0, 3, 2),
    // A changed search deserves a new try.
    empty_finds: 0, updated_at: new Date().toISOString()
  };
  let saved = id;
  try {
    if (before) await must(admin().from("sales_campaigns").update(row).eq("id", id));
    else saved = ((await must(admin().from("sales_campaigns").insert({ ...row, created_by_name: who(user) }).select("id").single())) as { id: string }).id;
  } catch (error) {
    return problem(error);
  }
  await logActivity(user, "leads", before ? "Changed a sales campaign" : "Made a sales campaign", name);
  refresh();
  if (!before) redirect(`${SALES}/${saved}`);
  return { ok: true, message: "Saved." };
}

export async function setCampaignStatus(form: FormData) {
  const user = await requireArea("sales", "edit");
  const id = text(form, "campaign", 60);
  const status = text(form, "status", 20);
  if (!UUID.test(id) || !["active", "paused", "done"].includes(status)) return;
  await must(admin().from("sales_campaigns").update({ status, updated_at: new Date().toISOString() }).eq("id", id));
  await logActivity(user, "leads", `Set a sales campaign to ${status}`);
  refresh();
}

export async function findNow(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  const id = text(form, "campaign", 60);
  try {
    const campaign = UUID.test(id) ? await getCampaign(id) : null;
    if (!campaign) return { ok: false, message: "That campaign no longer exists." };
    const result = await withLock((settings) => workCampaign(settings, campaign, Date.now() + 270000, true));
    if (!result) return { ok: false, message: "The sales rep is busy right now. Try again in a few minutes." };
    await logActivity(user, "leads", "Sales rep looked for companies", `${campaign.name}: ${result.message}`);
    refresh();
    return result;
  } catch (error) {
    return problem(error);
  }
}

export async function addWebsites(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  const id = text(form, "campaign", 60);
  const urls = parseUrls(text(form, "websites", 10000)).slice(0, 200);
  if (!urls.length) return { ok: false, message: "Paste website addresses, one per line." };
  try {
    const campaign = UUID.test(id) ? await getCampaign(id) : null;
    if (!campaign) return { ok: false, message: "That campaign no longer exists." };
    const added = await addCompanies(campaign, urls.map((url) => ({ company: "", website: new URL(url).origin, country: "", city: "", why: `Added by ${who(user)}` })));
    refresh();
    return { ok: added > 0, message: added ? `${added} added. They are read in the next run, or press Find and write now.` : "All of these are already on a list, or are not company websites." };
  } catch (error) {
    return problem(error);
  }
}

export async function runTurnNow(_previous: SalesState): Promise<SalesState> {
  await requireArea("sales", "edit");
  const result = await salesTurn(270000);
  refresh();
  if (result.state === "off") return SETUP_FIRST;
  if (result.state === "busy") return { ok: false, message: "It is already working. Look again in a few minutes." };
  return { ok: result.state === "done", message: result.message };
}

/* ---------------------------------------------------------------- Approving */

export async function approve(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  try {
    const prospect = await prospectOf(form);
    if (!prospect || prospect.status !== "review") return { ok: false, message: "This one was already handled. Reload the page." };
    if (ruleFor([domainCountry(prospect.domain), prospect.country]) === "blocked") return { ok: false, message: `Email to companies in ${countryName(prospect.country)} needs their permission first.` };
    const drafts = ((await emailsFor([prospect.id])).get(prospect.id) || []).filter((mail) => mail.kind === "step" && mail.status === "draft");
    if (!drafts.length) return { ok: false, message: "There is no email to approve. Press Write again." };
    const subject = line(form, "subject", 150);
    if (!subject) return { ok: false, message: "Add a subject." };
    const bodies = drafts.map((mail) => ({ mail, body: text(form, `body_${mail.step}`, 4000) }));
    if (!bodies.find((item) => item.mail.step === 0)?.body) return { ok: false, message: "The first email is empty." };
    const gap = `${subject}\n${bodies.map((item) => item.body).join("\n")}`.match(GAP);
    if (gap) return { ok: false, message: `Fill in ${gap[0]} first.` };
    // Emptying a follow-up drops it and the ones after it, because each waits for the one before.
    const end = bodies.find((item) => !item.body)?.mail.step ?? Infinity;
    for (const { mail, body } of bodies) {
      await must(admin().from("sales_emails").update(mail.step < end ? { subject, body, warnings: [] } : { status: "canceled" }).eq("id", mail.id).eq("status", "draft"));
    }
    await release(prospect, who(user));
    await logActivity(user, "leads", "Approved an outreach email", prospect.company);
    refresh();
    return { ok: true, message: "Approved." };
  } catch (error) {
    return problem(error);
  }
}

/** Approves every waiting company whose emails passed all checks. */
export async function approveClean(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  const ids = form.getAll("ids").map(String).filter((id) => UUID.test(id)).slice(0, 100);
  if (!ids.length) return { ok: false, message: "Nothing to approve." };
  try {
    // Only what was on the screen, so nothing that arrived since is approved unseen.
    const people = (await must(admin().from("sales_prospects").select("*").in("id", ids).eq("status", "review"))) as Prospect[];
    const mails = await emailsFor(people.map((person) => person.id));
    let done = 0;
    for (const person of people) {
      const drafts = (mails.get(person.id) || []).filter((mail) => mail.kind === "step" && mail.status === "draft");
      if (!drafts.length || drafts.some((mail) => mail.warnings.length) || ruleFor([domainCountry(person.domain), person.country]) === "blocked") continue;
      await release(person, who(user));
      done += 1;
    }
    await logActivity(user, "leads", "Approved outreach emails", `${done} companies`);
    refresh();
    return { ok: true, message: `${done} approved.` };
  } catch (error) {
    return problem(error);
  }
}

export async function skipProspect(form: FormData) {
  const user = await requireArea("sales", "edit");
  const prospect = await prospectOf(form);
  if (!prospect || !["found", "review", "ready", "contacted", "failed"].includes(prospect.status)) return;
  await cancelPending(prospect.id);
  await must(admin().from("sales_prospects").update({ status: "skipped", status_note: `Left out by ${who(user)}.`, updated_at: new Date().toISOString() }).eq("id", prospect.id).eq("status", prospect.status));
  refresh();
}

export async function writeAgain(_previous: SalesState, form: FormData): Promise<SalesState> {
  await requireArea("sales", "edit");
  try {
    const [settings, prospect] = await Promise.all([getSalesSettings(), prospectOf(form)]);
    const campaign = prospect ? await getCampaign(prospect.campaign_id) : null;
    if (!settings || !campaign || !prospect || prospect.status !== "review") return { ok: false, message: "This one was already handled. Reload the page." };
    const wanted = text(form, "angle", 20);
    const angle = (Object.hasOwn(ANGLES, wanted) ? wanted : "noticed") as Angle;
    const sequence = await writeSequence(settings, campaign, prospect, angle);
    // Approved by someone else while this was being written: leave it.
    const still = (await must(admin().from("sales_prospects").update({ angle, updated_at: new Date().toISOString() }).eq("id", prospect.id).eq("status", "review").select("id"))) as unknown[];
    if (!still.length) return { ok: false, message: "It was approved while this was being written, so nothing was changed." };
    await must(admin().from("sales_emails").delete().eq("prospect_id", prospect.id).eq("kind", "step").eq("status", "draft"));
    await must(
      admin().from("sales_emails").insert(sequence.emails.map((mail, step) => ({ campaign_id: campaign.id, prospect_id: prospect.id, step, subject: mail.subject, body: mail.body, warnings: sequence.warnings[step] })))
    );
    refresh();
    return { ok: true, message: "" };
  } catch (error) {
    return problem(error);
  }
}

/* ---------------------------------------------------------------- Answers */

export async function sendAnswerNow(_previous: SalesState, form: FormData): Promise<SalesState> {
  const user = await requireArea("sales", "edit");
  try {
    const prospect = await prospectOf(form);
    const body = text(form, "body", 8000);
    if (!prospect) return { ok: false, message: "The conversation no longer exists." };
    if (body.length < 2) return { ok: false, message: "Write an answer first." };
    const gap = body.match(GAP);
    if (gap) return { ok: false, message: `Fill in ${gap[0]} first.` };
    let answer = text(form, "answer", 60);
    if (!UUID.test(answer)) {
      answer = ((await must(
        admin().from("sales_emails").insert({ campaign_id: prospect.campaign_id, prospect_id: prospect.id, kind: "answer", body }).select("id").single()
      )) as { id: string }).id;
    }
    const result = await sendAnswer(answer, body, who(user));
    if (result.ok) await logActivity(user, "leads", "Answered a company", prospect.company);
    refresh();
    return result.ok ? { ok: true, message: "Sent." } : { ok: false, message: result.error };
  } catch (error) {
    return problem(error);
  }
}

export async function suggestAnswer(_previous: SalesState, form: FormData): Promise<SalesState> {
  await requireArea("sales", "edit");
  try {
    const settings = await getSalesSettings();
    const id = text(form, "reply", 60);
    const reply = UUID.test(id) ? ((await must(admin().from("sales_emails").select("*").eq("id", id).eq("kind", "reply").maybeSingle())) as SalesEmail | null) : null;
    if (!settings || !reply) return { ok: false, message: "The conversation no longer exists." };
    await handleAnswer(settings, reply, false);
    refresh();
    return { ok: true, message: "" };
  } catch (error) {
    return problem(error);
  }
}

/** Closes a conversation, or says how it ended. */
export async function setOutcome(form: FormData) {
  const user = await requireArea("sales", "edit");
  const prospect = await prospectOf(form);
  const outcome = text(form, "outcome", 20);
  if (!prospect || !["handled", "open", "interested", "won", "declined"].includes(outcome)) return;
  const supabase = admin();
  if (outcome === "open") {
    const [last] = (await must(supabase.from("sales_emails").select("id").eq("prospect_id", prospect.id).eq("kind", "reply").order("created_at", { ascending: false }).limit(1))) as { id: string }[];
    if (last) await must(supabase.from("sales_emails").update({ handled: false }).eq("id", last.id));
  } else {
    if (outcome === "declined") await stopWriting([prospect.email], "declined");
    if (outcome === "interested" || outcome === "won") {
      await must(supabase.from("sales_prospects").update({ status: outcome, later_on: null, updated_at: new Date().toISOString() }).eq("id", prospect.id));
      await saveLead(prospect, prospect.status_note || "Interested.");
      await advanceLeadOf(prospect.id, outcome === "won" ? "won" : "talking");
    }
    if (outcome !== "interested") await must(supabase.from("sales_emails").update({ handled: true }).eq("prospect_id", prospect.id).eq("kind", "reply"));
  }
  await logActivity(user, "leads", `Marked a company ${outcome}`, prospect.company);
  refresh();
}
