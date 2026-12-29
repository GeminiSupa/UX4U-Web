import "server-only";
import { ImapFlow } from "imapflow";
import PostalMime from "postal-mime";
import { htmlToText, splitQuoted } from "../mail-text";
import { admin } from "../supabase";
import { asksToStop, isFreeMail, isMailSystem, looksAutomatic, mailDomain, readBounce, type Prospect } from "./shared";
import { cancelPending, must, SALES, stopWriting, tellSales, type Mailbox, type MailboxState } from "./store";

/**
 * Reads the outreach mailboxes, read-only, for answers and failed deliveries.
 * A message is downloaded only when it belongs to a company we wrote to, or is a delivery report.
 */
const PER_RUN = 300;
const MAX_SOURCE = 1_000_000;

type Header = { uid: number; id: string; from: string; name: string; subject: string; date: Date; refs: string[]; raw: string };
export type Incoming = { answers: number; bounces: number; error: string };

const clean = (value: string, max: number) => value.replace(/\0/g, "").slice(0, max);
function* chunks<T>(items: T[], size = 40) {
  for (let index = 0; index < items.length; index += size) yield items.slice(index, index + size);
}

/** Finds which company each message is from: by the email it answers, by address, then by company domain. */
async function matcher(headers: Header[]) {
  const supabase = admin();
  const byMessage = new Map<string, string>();
  const people = new Map<string, Prospect>();
  for (const ids of chunks([...new Set(headers.flatMap((item) => item.refs))])) {
    const rows = (await must(supabase.from("sales_emails").select("message_id, prospect_id").eq("direction", "out").in("message_id", ids))) as { message_id: string; prospect_id: string }[];
    rows.forEach((row) => byMessage.set(row.message_id, row.prospect_id));
  }
  const add = (rows: unknown) => (rows as Prospect[]).forEach((row) => people.set(row.id, row));
  for (const ids of chunks([...new Set(byMessage.values())])) add(await must(supabase.from("sales_prospects").select("*").in("id", ids)));
  for (const emails of chunks([...new Set(headers.map((item) => item.from).filter(Boolean))])) add(await must(supabase.from("sales_prospects").select("*").in("email", emails)));
  const domains = [...new Set(headers.map((item) => mailDomain(item.from)).filter((domain) => domain && !isFreeMail(domain)))];
  for (const list of chunks(domains)) add(await must(supabase.from("sales_prospects").select("*").in("domain", list)));
  // Only companies we really wrote to.
  const reached = (person: Prospect | undefined) => (person?.mailbox ? person : undefined);
  return (item: Header) => {
    const thread = item.refs.map((id) => byMessage.get(id)).find(Boolean);
    if (thread) return people.get(thread) || null;
    const all = [...people.values()];
    return reached(all.find((person) => person.email === item.from)) || reached(all.find((person) => person.domain === mailDomain(item.from))) || null;
  };
}

async function save(box: Mailbox, item: Header, person: Prospect, row: Record<string, unknown>) {
  const { error } = await admin().from("sales_emails").insert({
    campaign_id: person.campaign_id, prospect_id: person.id, direction: "in", status: "received", mailbox: box.address,
    from_email: item.from, message_id: item.id, subject: item.subject, created_at: item.date.toISOString(), ...row
  });
  if (error?.code === "23505") return false;
  if (error) throw new Error("database");
  return true;
}

async function bounced(box: Mailbox, item: Header, source: string): Promise<boolean> {
  const report = readBounce(source);
  if (!report.lasting) return false;
  const supabase = admin();
  const mails = report.ids.length ? ((await must(supabase.from("sales_emails").select("prospect_id").eq("direction", "out").in("message_id", report.ids).limit(1))) as { prospect_id: string }[]) : [];
  const query = supabase.from("sales_prospects").select("*");
  const person = mails.length || report.recipient
    ? ((await must((mails.length ? query.eq("id", mails[0].prospect_id) : query.eq("email", report.recipient).neq("mailbox", "")).limit(1))) as Prospect[])[0]
    : undefined;
  if (!person) return false;
  const isNew = await save(box, item, person, { kind: "bounce", handled: true, body: "The mail system reported that this address does not work." });
  if (isNew) await stopWriting([person.email], "bounced");
  return isNew;
}

async function answered(box: Mailbox, item: Header, person: Prospect, body: string): Promise<boolean> {
  const supabase = admin();
  const now = new Date();
  if (looksAutomatic(item.raw, item.subject)) {
    const isNew = await save(box, item, person, { kind: "auto_reply", handled: true, body });
    // They are away: give them a few more days before the next follow-up.
    const later = new Date(now.getTime() + 4 * 86400000).toISOString();
    if (isNew) await must(supabase.from("sales_emails").update({ send_after: later }).eq("prospect_id", person.id).eq("kind", "step").eq("status", "ready").lt("send_after", later));
    return false;
  }
  // First of all no follow-up may go out any more, also if a later step here fails.
  await must(supabase.from("sales_emails").update({ status: "canceled" }).eq("prospect_id", person.id).eq("kind", "step").in("status", ["draft", "ready"]));
  // The unsubscribe button of some mail apps sends an empty email with this subject.
  const stop = asksToStop(item.subject) || asksToStop(splitQuoted(body).text);
  if (stop) {
    await stopWriting([person.email, item.from], "stop");
    await cancelPending(person.id);
    await must(supabase.from("sales_prospects").update({ status: "declined", status_note: "Asked us to stop.", updated_at: now.toISOString() }).eq("id", person.id));
  }
  const isNew = await save(box, item, person, { kind: "reply", body, ...(stop ? { handled: true, intent: "stop", summary: "They asked us not to write again. Done." } : {}) });
  if (!isNew || stop) return isNew;
  const keep = ["won", "interested"].includes(person.status);
  // An older suggested answer no longer fits.
  await must(supabase.from("sales_emails").update({ status: "canceled" }).eq("prospect_id", person.id).eq("kind", "answer").eq("status", "draft"));
  await must(supabase.from("sales_prospects").update({ ...(keep ? {} : { status: "replied", status_note: "" }), updated_at: now.toISOString() }).eq("id", person.id));
  return true;
}

function problem(error: unknown) {
  const detail = error as { authenticationFailed?: boolean; message?: string };
  if (detail?.authenticationFailed) return "The mailbox refused the sign-in. Check its password.";
  if (detail?.message === "database" || detail?.message?.startsWith("The database")) return "The database did not answer.";
  return "Could not read the mailbox. Check its IMAP host and port.";
}

async function visit(box: Mailbox, state: MailboxState, deadline: number, result: Incoming) {
  const supabase = admin();
  const local = ["localhost", "127.0.0.1"].includes(box.imap.host);
  const secure = box.imap.port === 993;
  const client = new ImapFlow({
    host: box.imap.host, port: box.imap.port, secure,
    ...(!secure && !local ? { doSTARTTLS: true } : {}),
    auth: { user: box.imap.user, pass: box.imap.pass },
    logger: false, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000
  });
  // Without a listener a dropped connection would crash the process; the pending command still rejects.
  client.on("error", () => undefined);
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const validity = client.mailbox ? String(client.mailbox.uidValidity) : "";
      const from = state.uid_validity === validity ? Number(state.last_uid) : 0;
      const found = (await client.search(from ? { uid: `${from + 1}:*` } : { since: new Date(Date.now() - 30 * 86400000) }, { uid: true })) || [];
      const uids = found.filter((uid) => uid > from).sort((a, b) => a - b).slice(0, PER_RUN);
      let handled = from;
      const keep = () => must(supabase.from("sales_mailboxes").update({ uid_validity: validity, last_uid: handled }).eq("address", box.address));
      if (!uids.length) {
        if (!from && client.mailbox) handled = Math.max(0, Number(client.mailbox.uidNext) - 1);
        await keep();
        return;
      }
      const headers: Header[] = [];
      for await (const message of client.fetch(uids.join(","), { uid: true, envelope: true, internalDate: true, headers: ["references", "auto-submitted", "x-autoreply", "x-autorespond", "precedence"] }, { uid: true })) {
        const sender = message.envelope?.from?.[0];
        const raw = message.headers?.toString("utf8") || "";
        headers.push({
          uid: message.uid,
          id: clean(message.envelope?.messageId || `uid:${box.address}:${validity}:${message.uid}`, 500),
          from: (sender?.address || "").trim().toLowerCase(),
          name: clean(sender?.name || "", 120),
          subject: clean(message.envelope?.subject || "(No subject)", 200),
          date: new Date(message.internalDate || message.envelope?.date || Date.now()),
          refs: [...new Set(`${message.envelope?.inReplyTo || ""} ${raw}`.match(/<[^<>\s]+>/g) || [])].slice(-20),
          raw
        });
      }
      headers.sort((a, b) => a.uid - b.uid);
      const others = headers.filter((item) => item.from && item.from !== box.address);
      const find = await matcher(others.filter((item) => !isMailSystem(item.from)));
      try {
        for (const item of headers) {
          if (Date.now() > deadline) break;
          const report = isMailSystem(item.from);
          const person = !report && others.includes(item) ? find(item) : null;
          if (report || person) {
            const message = await client.fetchOne(String(item.uid), { source: { maxLength: MAX_SOURCE } }, { uid: true });
            const source = message && message.source ? message.source : Buffer.alloc(0);
            if (report) {
              if (await bounced(box, item, source.toString("latin1"))) result.bounces += 1;
            } else if (person) {
              const parsed = await PostalMime.parse(source).catch(() => null);
              const body = clean((parsed?.text || htmlToText(parsed?.html || "")).replace(/\r\n/g, "\n").trim(), 20000) || "(No text could be read. Open this email in the mailbox.)";
              if (await answered(box, item, person, body)) result.answers += 1;
            }
          }
          handled = item.uid;
        }
      } finally {
        await keep();
      }
    } finally {
      lock.release();
    }
  } finally {
    if (client.usable) await client.logout().catch(() => client.close());
    else client.close();
  }
}

/** Reads one mailbox. Never throws: the problem is shown on the setup page. */
export async function readOutreachMailbox(box: Mailbox, state: MailboxState, deadline: number): Promise<Incoming> {
  const result: Incoming = { answers: 0, bounces: 0, error: "" };
  try {
    await visit(box, state, deadline, result);
  } catch (error) {
    result.error = problem(error);
    console.error("Outreach mailbox check failed", (error as { code?: string })?.code, result.error);
  }
  await admin().from("sales_mailboxes").update({ checked_at: new Date().toISOString(), error: result.error }).eq("address", box.address).then(() => null, () => null);
  if (result.error && result.error !== state.error) await tellSales(`${box.address}: ${result.error}`, `${SALES}/setup`, true).catch(() => null);
  return result;
}
