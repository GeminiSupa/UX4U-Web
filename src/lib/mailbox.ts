import "server-only";
import { randomUUID } from "node:crypto";
import { ImapFlow } from "imapflow";
import PostalMime from "postal-mime";
import { can } from "./access";
import { listUsers } from "./auth";
import { htmlToText } from "./mail-text";
import { admin } from "./supabase";
import { notify } from "./team";

/**
 * Reads customers' answers from the studio mailbox into the dashboard.
 * The mailbox is opened read-only: nothing is marked read, moved or deleted there.
 * Only the sender and subject lines are looked at, and a message is downloaded only when it comes
 * from someone who already wrote through the site or applied for a job. Other mail is never stored.
 */
const FIRST_RUN_DAYS = 30;
const PER_RUN = 300;
const TIME_BUDGET_MS = 40_000;
const MAX_SOURCE = 2_000_000;

export type SyncResult = { state: "done" | "skipped" | "off" | "failed"; added: number; error: string };

function settings() {
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  if (!user || !pass) return null;
  const host = (process.env.IMAP_HOST || process.env.SMTP_HOST || "mail.privateemail.com").trim();
  return { host, port: Number(process.env.IMAP_PORT) || 993, user, pass };
}

export function mailboxConfigured() {
  return Boolean(settings());
}

type Header = { uid: number; messageId: string; from: string; name: string; subject: string; date: Date; refs: string[]; automatic: boolean };
type Match = { kind: "inquiry" | "application"; refId: string; person: string };

function chunks<T>(items: T[], size = 40) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

/** Finds the conversation each email belongs to: first by the email it answers, then by its sender. */
async function matcher(headers: Header[]) {
  const supabase = admin();
  const people: { kind: Match["kind"]; id: string; name: string; email: string; created: number }[] = [];
  const threads = new Map<string, { kind: Match["kind"]; refId: string }>();
  for (const emails of chunks([...new Set(headers.map((item) => item.from))])) {
    for (const [table, kind] of [["inquiries", "inquiry"], ["job_applications", "application"]] as const) {
      const { data, error } = await supabase.from(table).select("*").in("email", emails);
      // Careers may not be set up; inquiries always are.
      if (error && kind === "inquiry") throw new Error("database");
      for (const row of data || []) {
        if (row.spam) continue;
        people.push({ kind, id: String(row.id), name: String(row.name), email: String(row.email).toLowerCase(), created: Date.parse(String(row.created_at)) });
      }
    }
  }
  for (const ids of chunks([...new Set(headers.flatMap((item) => item.refs))])) {
    const { data, error } = await supabase.from("email_messages").select("kind, ref_id, provider_id").in("provider_id", ids);
    if (error) throw new Error("database");
    for (const row of data || []) threads.set(String(row.provider_id), { kind: row.kind as Match["kind"], refId: String(row.ref_id) });
  }
  return (item: Header): Match | null => {
    const thread = item.refs.map((id) => threads.get(id)).find(Boolean);
    if (thread) return { ...thread, person: people.find((row) => row.id === thread.refId)?.name || item.name || item.from };
    const known = people.filter((row) => row.email === item.from && row.created <= item.date.getTime()).sort((a, b) => b.created - a.created)[0];
    return known ? { kind: known.kind, refId: known.id, person: known.name } : null;
  };
}

async function readBody(client: ImapFlow, uid: number) {
  try {
    const message = await client.fetchOne(String(uid), { source: { maxLength: MAX_SOURCE } }, { uid: true });
    if (!message || !message.source) return "(This email could not be read here. Open it in the mailbox.)";
    const parsed = await PostalMime.parse(message.source);
    const text = (parsed.text || htmlToText(parsed.html || "")).replace(/\r\n/g, "\n").replace(/\0/g, "").trim().slice(0, 20000);
    const files = parsed.attachments.filter((file) => file.disposition === "attachment").length;
    const note = files ? `[${files} attachment${files === 1 ? "" : "s"}: open the email in the mailbox to see ${files === 1 ? "it" : "them"}]` : "";
    return [note, text || (note ? "" : "(No text in this email.)")].filter(Boolean).join("\n\n");
  } catch (error) {
    if (!client.usable) throw error;
    return "(This email could not be read here. Open it in the mailbox.)";
  }
}

/** Saves one answer, reopens the inquiry and tells the team. Returns false when it was already stored. */
async function store(item: Header, match: Match, body: string) {
  const supabase = admin();
  const { error } = await supabase.from("email_messages").insert({
    id: randomUUID(),
    kind: match.kind,
    ref_id: match.refId,
    direction: "in",
    from_email: item.from,
    to_email: settings()?.user || "",
    subject: item.subject,
    body,
    status: "sent",
    message_id: item.messageId,
    sent_by_name: item.name || match.person,
    created_at: item.date.toISOString()
  });
  if (error?.code === "23505") return false;
  if (error) throw new Error("database");
  // An out-of-office note is kept but does not need anyone's attention.
  if (item.automatic) return true;
  if (match.kind === "inquiry") {
    await supabase.from("inquiries").update({ read_at: null, done: false, replied_at: null }).eq("id", match.refId);
  }
  const area = match.kind === "inquiry" ? "inquiries" : "careers";
  const link = match.kind === "inquiry" ? `/dashboard/inquiries?id=${match.refId}` : `/dashboard/careers/applicants/${match.refId}`;
  const staff = (await listUsers()).filter((person) => person.active && can(person, area, "view"));
  await Promise.all(staff.map((person) => notify(person.id, { kind: "answer", body: `${match.person} answered your email.`, link })));
  return true;
}

function problem(error: unknown) {
  const detail = error as { authenticationFailed?: boolean; message?: string };
  if (detail?.authenticationFailed) return "The mailbox refused the sign-in. Check SMTP_USER and SMTP_PASS.";
  if (detail?.message === "database") return "Could not save answers to the database.";
  return "Could not read the mailbox. Check IMAP_HOST and IMAP_PORT.";
}

async function sync(config: NonNullable<ReturnType<typeof settings>>, row: { uid_validity: string; last_uid: number }) {
  const supabase = admin();
  const deadline = Date.now() + TIME_BUDGET_MS;
  const local = config.host === "localhost" || config.host === "127.0.0.1";
  const secure = config.port === 993;
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure,
    // Never send the mailbox password over an unencrypted connection.
    ...(!secure && !local ? { doSTARTTLS: true } : {}),
    auth: { user: config.user, pass: config.pass },
    logger: false,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000
  });
  // Without a listener a dropped connection would crash the process; the pending command still rejects.
  client.on("error", () => undefined);
  let added = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const validity = client.mailbox ? String(client.mailbox.uidValidity) : "";
      // The server renumbered the mailbox: start over. Stored emails are recognised and skipped.
      const from = row.uid_validity === validity ? Number(row.last_uid) : 0;
      const since = new Date(Date.now() - FIRST_RUN_DAYS * 86400000);
      const found = (await client.search(from ? { uid: `${from + 1}:*` } : { since }, { uid: true })) || [];
      const uids = found.filter((uid) => uid > from).sort((a, b) => a - b).slice(0, PER_RUN);
      let handled = from;
      const save = () => supabase.from("mail_sync").update({ uid_validity: validity, last_uid: handled }).eq("id", 1);
      if (!uids.length) {
        // Nothing recent on a first run: remember the position so old mail is never scanned.
        if (!from && client.mailbox) handled = Math.max(0, Number(client.mailbox.uidNext) - 1);
        await save();
        return added;
      }
      const headers: Header[] = [];
      for await (const message of client.fetch(uids.join(","), { uid: true, envelope: true, internalDate: true, headers: ["references", "auto-submitted"] }, { uid: true })) {
        const sender = message.envelope?.from?.[0];
        const raw = message.headers?.toString("utf8") || "";
        headers.push({
          uid: message.uid,
          messageId: (message.envelope?.messageId || `uid:${validity}:${message.uid}`).slice(0, 500),
          from: (sender?.address || "").trim().toLowerCase(),
          name: (sender?.name || "").replace(/\0/g, "").slice(0, 120),
          subject: (message.envelope?.subject || "(No subject)").replace(/\0/g, "").slice(0, 200),
          date: new Date(message.internalDate || message.envelope?.date || Date.now()),
          refs: [...new Set(`${message.envelope?.inReplyTo || ""} ${raw}`.match(/<[^<>\s]+>/g) || [])].slice(-20),
          automatic: /^auto-submitted:\s*auto-/im.test(raw)
        });
      }
      headers.sort((a, b) => a.uid - b.uid);
      const own = config.user.toLowerCase();
      const find = await matcher(headers.filter((item) => item.from && item.from !== own));
      try {
        for (const item of headers) {
          if (Date.now() > deadline) break;
          const match = item.from && item.from !== own ? find(item) : null;
          if (match && (await store(item, match, await readBody(client, item.uid)))) added += 1;
          handled = item.uid;
        }
      } finally {
        await save();
      }
      return added;
    } finally {
      lock.release();
    }
  } finally {
    if (client.usable) await client.logout().catch(() => client.close());
    else client.close();
  }
}

/** Reads new answers, unless someone else did so within the last `minGapSeconds`. Never throws. */
export async function checkMailbox(minGapSeconds: number): Promise<SyncResult> {
  const config = settings();
  if (!config) return { state: "off", added: 0, error: "" };
  const supabase = admin();
  try {
    const now = Date.now();
    const { data, error } = await supabase
      .from("mail_sync")
      .update({ checked_at: new Date(now).toISOString() })
      .eq("id", 1)
      .lt("checked_at", new Date(now - minGapSeconds * 1000).toISOString())
      .select("uid_validity, last_uid");
    if (error) return { state: "failed", added: 0, error: "Run supabase/inbox.sql again to turn on incoming email." };
    if (!data?.length) return { state: "skipped", added: 0, error: "" };
    const added = await sync(config, data[0] as { uid_validity: string; last_uid: number });
    await supabase.from("mail_sync").update({ error: "" }).eq("id", 1);
    return { state: "done", added, error: "" };
  } catch (error) {
    const message = problem(error);
    console.error("Mailbox check failed", (error as { code?: string })?.code, message);
    await supabase.from("mail_sync").update({ error: message }).eq("id", 1).then(() => null, () => null);
    return { state: "failed", added: 0, error: message };
  }
}
