import "server-only";
import { can } from "../access";
import { listUsers } from "../auth";
import { viaSmtp, type Delivery, type Email, type SmtpSettings } from "../email";
import { admin } from "../supabase";
import { notify } from "../team";
import { isFreeMail, mailDomain, type AngleStat, type Campaign, type Prospect, type ProspectStatus, type SalesEmail, type SalesSettings } from "./shared";

export const SALES = "/dashboard/sales";
const PROBLEM = "The database did not answer. Try again.";

/** Throws on a database error, so a failed read is never mistaken for "nothing there". */
export async function must<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) {
    console.error("Sales rep database error", error.message);
    throw new Error(PROBLEM);
  }
  return data;
}

/** Null until supabase/sales.sql has been run. */
export async function getSalesSettings(): Promise<SalesSettings | null> {
  try {
    const { data, error } = await admin().from("sales_settings").select("*").eq("id", 1).maybeSingle();
    return error || !data ? null : (data as SalesSettings);
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- Mailboxes */

export type Mailbox = { address: string; end: string; smtp: SmtpSettings; imap: { host: string; port: number; user: string; pass: string } };

/**
 * OUTREACH_SMTP_USER and OUTREACH_SMTP_PASS, then the same names ending in _2 to _5 for more mailboxes.
 * Kept apart from the studio mailbox on purpose: first emails must not put info@ at risk.
 */
export function outreachMailboxes(): Mailbox[] {
  return ["", "_2", "_3", "_4", "_5"].flatMap((end) => {
    const read = (name: string) => (process.env[`OUTREACH_${name}${end}`] || "").trim();
    const user = read("SMTP_USER");
    const pass = process.env[`OUTREACH_SMTP_PASS${end}`] || "";
    if (!user || !pass) return [];
    // More mailboxes are usually at the same provider, so they take the first one's servers.
    const server = (name: string) => read(name) || (process.env[`OUTREACH_${name}`] || "").trim();
    const host = server("SMTP_HOST") || "mail.privateemail.com";
    return [{
      address: user.toLowerCase(),
      end,
      smtp: { host, port: Number(server("SMTP_PORT")) || 465, user, pass, from: user },
      imap: { host: server("IMAP_HOST") || host, port: Number(server("IMAP_PORT")) || 993, user, pass }
    }];
  });
}

/** Sends from an outreach mailbox. A problem names that mailbox's own settings, not the studio's. */
export async function sendFrom(box: Mailbox, mail: Email): Promise<Delivery> {
  const result = await viaSmtp(box.smtp, mail);
  return result.ok ? result : { ...result, error: result.error.replace(/\bSMTP_[A-Z]+/g, (name) => `OUTREACH_${name}${box.end}`) };
}

export type MailboxState = { address: string; uid_validity: string; last_uid: number; checked_at: string | null; error: string; first_sent_at: string | null };

export async function mailboxStates(boxes: Mailbox[]): Promise<Map<string, MailboxState>> {
  if (!boxes.length) return new Map();
  const supabase = admin();
  await must(supabase.from("sales_mailboxes").upsert(boxes.map((box) => ({ address: box.address })), { onConflict: "address", ignoreDuplicates: true }));
  const rows = await must(supabase.from("sales_mailboxes").select("*").in("address", boxes.map((box) => box.address)));
  return new Map(((rows || []) as MailboxState[]).map((row) => [row.address, row]));
}

/* ---------------------------------------------------------------- Lists and numbers */

export type Counts = {
  prospects: { campaign_id: string; status: ProspectStatus; n: number }[];
  reached: { campaign_id: string; n: number }[];
  angles: AngleStat[];
  waiting: number;
  sent_today: number;
  researched_today: number;
};

export async function salesCounts(): Promise<Counts> {
  return (await must(admin().rpc("sales_counts"))) as Counts;
}

export async function listCampaigns(): Promise<Campaign[]> {
  return (await must(admin().from("sales_campaigns").select("*").order("created_at", { ascending: false }).limit(100))) as Campaign[];
}

export async function getCampaign(id: string): Promise<Campaign | null> {
  return (await must(admin().from("sales_campaigns").select("*").eq("id", id).maybeSingle())) as Campaign | null;
}

export async function listProspects(campaignId: string, statuses: ProspectStatus[], limit = 50): Promise<Prospect[]> {
  return (await must(
    admin().from("sales_prospects").select("*").eq("campaign_id", campaignId).in("status", statuses).order("score", { ascending: false }).order("updated_at", { ascending: false }).limit(limit)
  )) as Prospect[];
}

export async function emailsFor(prospectIds: string[]): Promise<Map<string, SalesEmail[]>> {
  const result = new Map<string, SalesEmail[]>();
  if (!prospectIds.length) return result;
  const rows = (await must(admin().from("sales_emails").select("*").in("prospect_id", prospectIds).order("created_at", { ascending: true }).limit(1000))) as SalesEmail[];
  for (const row of rows) result.set(row.prospect_id, [...(result.get(row.prospect_id) || []), row]);
  // The steps of one sequence are saved in the same moment, so their order comes from the step.
  const time = (mail: SalesEmail) => Date.parse(mail.sent_at || mail.created_at);
  for (const list of result.values()) list.sort((a, b) => (a.kind === "step" && b.kind === "step" ? a.step - b.step : time(a) - time(b)));
  return result;
}

/** Conversations where a company wrote something. */
export async function listAnswers(handled: boolean): Promise<{ reply: SalesEmail; prospect: Prospect }[]> {
  const rows = (await must(
    admin().from("sales_emails").select("*").eq("kind", "reply").eq("handled", handled).order("created_at", { ascending: false }).limit(handled ? 40 : 100)
  )) as SalesEmail[];
  // Only the newest answer of each company; the thread shows the rest.
  const newest = [...new Map([...rows].reverse().map((row) => [row.prospect_id, row])).values()].reverse();
  if (!newest.length) return [];
  const people = (await must(admin().from("sales_prospects").select("*").in("id", newest.map((row) => row.prospect_id)))) as Prospect[];
  const byId = new Map(people.map((row) => [row.id, row]));
  return newest.flatMap((reply) => (byId.has(reply.prospect_id) ? [{ reply, prospect: byId.get(reply.prospect_id)! }] : []));
}

/** For the menu. */
export async function waitingAnswers() {
  try {
    const { count } = await admin().from("sales_emails").select("id", { count: "exact", head: true }).eq("kind", "reply").eq("handled", false);
    return count || 0;
  } catch {
    return 0;
  }
}

/* ---------------------------------------------------------------- People who must not be written to */

/** A company that says stop is left alone as a whole; at gmail.com and the like only that person. */
const stopKeys = (email: string) => {
  const domain = mailDomain(email);
  return [email.toLowerCase(), ...(domain && !isFreeMail(domain) ? [`@${domain}`] : [])];
};

export async function isStopped(email: string) {
  const rows = await must(admin().from("email_suppressions").select("email").in("email", stopKeys(email)).limit(1));
  return Boolean((rows as unknown[] | null)?.length);
}

export async function cancelPending(prospectId: string) {
  await must(admin().from("sales_emails").update({ status: "canceled" }).eq("prospect_id", prospectId).eq("direction", "out").in("status", ["draft", "ready"]));
}

/** Records the wish first, then tidies up, so a problem halfway can never lead to another email. */
export async function stopWriting(emails: string[], reason: "unsubscribe" | "stop" | "declined" | "bounced") {
  const supabase = admin();
  const clean = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  if (!clean.length) return;
  // A dead address says nothing about the rest of the company.
  const keys = [...new Set(clean.flatMap((email) => (reason === "bounced" ? [email] : stopKeys(email))))];
  await must(supabase.from("email_suppressions").upsert(keys.map((email) => ({ email, reason })), { onConflict: "email", ignoreDuplicates: true }));
  const people = (await must(supabase.from("sales_prospects").select("id").in("email", clean))) as { id: string }[];
  const note = { unsubscribe: "Used the unsubscribe link.", stop: "Asked us to stop.", declined: "Not interested.", bounced: "The address does not work." }[reason];
  for (const person of people) {
    await cancelPending(person.id);
    await must(
      supabase.from("sales_prospects").update({ status: reason === "bounced" ? "bounced" : "declined", status_note: note, updated_at: new Date().toISOString() }).eq("id", person.id)
    );
  }
}

/** Not talking yet, so the assistant may still have first emails planned. */
const UNANSWERED: ProspectStatus[] = ["found", "review", "ready", "contacted", "finished", "later"];

/** They wrote to the studio directly: a person answers now, so planned emails to them stop. */
export async function salesHeardFrom(emails: string[]) {
  const people = await must(admin().from("sales_prospects").select("id, company").in("email", emails.slice(0, 100)).in("status", UNANSWERED));
  for (const person of (people || []) as { id: string; company: string }[]) {
    await cancelPending(person.id);
    await must(admin().from("sales_prospects").update({ status: "replied", status_note: "Wrote to the studio inbox.", updated_at: new Date().toISOString() }).eq("id", person.id));
    await tellSales(`${person.company} wrote to the studio inbox. The planned emails to them are stopped.`, "/dashboard/inquiries");
  }
}

/** The team moved this company's lead, so the assistant follows: it never keeps selling to someone a person is already talking to. */
export async function salesFollowsLead(leadId: string, status: "interested" | "won" | "declined") {
  const { data } = await admin().from("sales_prospects").select("id, status").eq("lead_id", leadId);
  for (const row of data || []) {
    await cancelPending(String(row.id));
    if (row.status !== status) await must(admin().from("sales_prospects").update({ status, updated_at: new Date().toISOString() }).eq("id", row.id));
  }
}

/** Tells everyone who can see the Sales rep. */
export async function tellSales(body: string, link: string, ownersOnly = false) {
  const people = (await listUsers()).filter((person) => person.active && (ownersOnly ? person.role === "owner" : can(person, "sales", "view")));
  await Promise.all(people.map((person) => notify(person.id, { kind: "sales", body, link })));
}
