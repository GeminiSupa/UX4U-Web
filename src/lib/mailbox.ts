import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { ImapFlow } from "imapflow";
import PostalMime from "postal-mime";
import { can } from "./access";
import { listUsers } from "./auth";
import { filesIn, isAutomatic, nameFrom, plainSubject, type MailFile } from "./mail-rules";
import { htmlToText, splitQuoted } from "./mail-text";
import { salesHeardFrom } from "./sales/store";
import { mailSpamReason } from "./spam";
import { admin } from "./supabase";
import { notify } from "./team";

/**
 * Brings the studio mailbox into the dashboard: every email that arrives, and answers sent from other mail apps.
 * The mailbox is opened read-only: nothing is marked read, moved or deleted there.
 * One person is one conversation: an application, or else an inquiry, which is created when someone new writes.
 * Until supabase/crm.sql has been run, only answers from people already in the dashboard are stored.
 */
const FIRST_RUN_DAYS = 30;
const PER_RUN = 300;
const TIME_BUDGET_MS = 40_000;
const MAX_SOURCE = 2_000_000;
const MAX_FILE = 25_000_000;
/** When a first run brings in old mail, only what is newer than this alerts anyone. */
const FRESH_MS = 48 * 3600000;
const ALERTS_PER_RUN = 5;

export type SyncResult = { state: "done" | "skipped" | "off" | "failed"; added: number; error: string };

function settings() {
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  if (!user || !pass) return null;
  const host = (process.env.IMAP_HOST || process.env.SMTP_HOST || "mail.privateemail.com").trim();
  return { host, port: Number(process.env.IMAP_PORT) || 993, user, pass };
}
type Settings = NonNullable<ReturnType<typeof settings>>;

export function mailboxConfigured() {
  return Boolean(settings());
}

export type MailboxState = { configured: boolean; everything: boolean; checkedAt: string | null; error: string };

/** What the inbox page says about the connection. `everything` is false until supabase/crm.sql has been run. */
export async function mailboxState(): Promise<MailboxState> {
  const supabase = admin();
  const [{ data }, { error }] = await Promise.all([
    supabase.from("mail_sync").select("checked_at, error").eq("id", 1).maybeSingle(),
    supabase.from("inquiries").select("source").limit(1)
  ]);
  const at = String(data?.checked_at || "");
  return { configured: mailboxConfigured(), everything: !error, checkedAt: Date.parse(at) > 0 ? at : null, error: String(data?.error || "") };
}

type Kind = "inquiry" | "application";
type Header = {
  uid: number;
  messageId: string;
  from: string;
  to: string[];
  name: string;
  subject: string;
  date: Date;
  refs: string[];
  raw: string;
  automatic: boolean;
  seen: boolean;
  answered: boolean;
  files: MailFile[];
};
type Person = { kind: Kind; id: string; name: string; email: string; created: number; spam: boolean };
type Match = { kind: Kind; refId: string; person: string; spam: boolean };
type Alert = { area: "inquiries" | "applicants"; body: string; link: string; kind: string };

function chunks<T>(items: T[], size = 40) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

const pathOf = (kind: Kind, id: string) => (kind === "inquiry" ? `/dashboard/inquiries?id=${id}` : `/dashboard/careers/applicants/${id}`);

/** Finds the conversation an email belongs to: first by the email it answers, then by the person. */
async function matcher(emails: string[], refs: string[], everything: boolean) {
  const supabase = admin();
  const people: Person[] = [];
  const threads = new Map<string, { kind: Kind; refId: string }>();
  for (const part of chunks([...new Set(emails)])) {
    for (const [table, kind] of [["inquiries", "inquiry"], ["job_applications", "application"]] as const) {
      const { data, error } = await supabase.from(table).select("*").in("email", part);
      // Careers may not be set up; inquiries always are.
      if (error && kind === "inquiry") throw new Error("database");
      for (const row of data || []) {
        people.push({ kind, id: String(row.id), name: String(row.name), email: String(row.email).toLowerCase(), created: Date.parse(String(row.created_at)), spam: Boolean(row.spam) });
      }
    }
  }
  for (const part of chunks([...new Set(refs)])) {
    for (const column of ["provider_id", "message_id"] as const) {
      const { data, error } = await supabase.from("email_messages").select(`kind, ref_id, ${column}`).in(column, part);
      if (error) throw new Error("database");
      for (const row of (data || []) as unknown as Record<string, string>[]) threads.set(String(row[column]), { kind: row.kind as Kind, refId: String(row.ref_id) });
    }
  }
  return {
    threads,
    add: (person: Person) => void people.push(person),
    find(email: string, item: Header): Match | null {
      const thread = item.refs.map((id) => threads.get(id)).find(Boolean);
      if (thread) return { ...thread, person: people.find((row) => row.id === thread.refId)?.name || item.name || email, spam: false };
      const same = people.filter((row) => row.email === email).sort((a, b) => b.created - a.created);
      const before = same.filter((row) => row.created <= item.date.getTime());
      // Older mail than anything we know about this person still belongs to them, once every email is kept.
      const known = before.find((row) => !row.spam) || (everything ? same.find((row) => !row.spam) || same[0] : undefined);
      return known ? { kind: known.kind, refId: known.id, person: known.name, spam: known.spam } : null;
    }
  };
}
type Matcher = Awaited<ReturnType<typeof matcher>>;

async function readBody(client: ImapFlow, item: Header, noted: boolean) {
  try {
    const message = await client.fetchOne(String(item.uid), { source: { maxLength: MAX_SOURCE } }, { uid: true });
    if (!message || !message.source) return "(This email could not be read here. Open it in the mailbox.)";
    const parsed = await PostalMime.parse(message.source);
    const text = (parsed.text || htmlToText(parsed.html || "")).replace(/\r\n/g, "\n").replace(/\0/g, "").trim().slice(0, 20000);
    const count = item.files.length;
    const note = noted && count ? `[${count} attachment${count === 1 ? "" : "s"}: open the email in the mailbox to see ${count === 1 ? "it" : "them"}]` : "";
    return [note, text || (note ? "" : "(No text in this email.)")].filter(Boolean).join("\n\n");
  } catch (error) {
    if (!client.usable) throw error;
    return "(This email could not be read here. Open it in the mailbox.)";
  }
}

/** The same email always gets the same id, so it can never be stored twice. */
function idFor(messageId: string) {
  const hash = createHash("sha256").update(`mail:${messageId}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

type Save = { item: Header; match: Match; body: string; everything: boolean };

/** Returns false when this email was already stored. */
async function saveIncoming({ item, match, body, everything }: Save) {
  const { error } = await admin().from("email_messages").insert({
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
    created_at: item.date.toISOString(),
    ...(everything ? { files: item.files } : {})
  });
  if (error?.code === "23505") return false;
  if (error) throw new Error("database");
  return true;
}

/** An email from someone we know. */
async function storeAnswer(save: Save, fresh: boolean): Promise<{ stored: boolean; alert?: Alert }> {
  const { item, match, everything } = save;
  if (!(await saveIncoming(save))) return { stored: false };
  const supabase = admin();
  const inquiry = match.kind === "inquiry";
  if (inquiry && everything) await supabase.from("inquiries").update({ last_at: item.date.toISOString() }).eq("id", match.refId).lt("last_at", item.date.toISOString());
  // An out-of-office note or a newsletter is kept but does not need anyone's attention.
  // The same goes for one that was already answered in the mail app.
  if (item.automatic || match.spam || !fresh || item.answered) return { stored: true };
  if (inquiry) {
    const patch = { read_at: item.seen ? item.date.toISOString() : null, done: false, replied_at: null, ...(everything ? { automatic: false } : {}) };
    await supabase.from("inquiries").update(patch).eq("id", match.refId);
  }
  if (item.seen) return { stored: true };
  return { stored: true, alert: { area: inquiry ? "inquiries" : "applicants", kind: "answer", body: `${match.person} answered your email.`, link: pathOf(match.kind, match.refId) } };
}

/** The first email from someone new: starts a conversation in the inbox. */
async function storeNew(item: Header, body: string, fresh: boolean, people: Matcher): Promise<{ stored: boolean; alert?: Alert }> {
  const id = randomUUID();
  const name = nameFrom(item.name, item.from).slice(0, 120);
  // The email itself first: it is what stops the same mail from being taken in twice.
  if (!(await saveIncoming({ item, body, everything: true, match: { kind: "inquiry", refId: id, person: name, spam: false } }))) return { stored: false };
  const text = splitQuoted(body).text.slice(0, 5000);
  const reason = item.automatic ? "" : mailSpamReason(name, item.from, `${item.subject}\n${text}`, item.raw);
  const at = item.date.toISOString();
  const { error } = await admin().from("inquiries").insert({
    id,
    name,
    email: item.from,
    service: plainSubject(item.subject).slice(0, 120),
    message: text,
    source: "email",
    automatic: item.automatic,
    spam: Boolean(reason),
    spam_reason: reason,
    // What was already dealt with in the mail app does not come back as new work.
    read_at: item.seen || item.automatic ? at : null,
    replied_at: item.answered ? at : null,
    created_at: at,
    last_at: at
  });
  if (error) {
    await admin().from("email_messages").delete().eq("kind", "inquiry").eq("ref_id", id);
    throw new Error("database");
  }
  people.add({ kind: "inquiry", id, name, email: item.from, created: item.date.getTime(), spam: Boolean(reason) });
  if (item.automatic || reason || !fresh || item.seen || item.answered) return { stored: true };
  return { stored: true, alert: { area: "inquiries", kind: "email", body: `${name}: ${plainSubject(item.subject) || "New email"}`, link: pathOf("inquiry", id) } };
}

/** An answer someone on the team wrote in another mail app. */
async function storeSent(item: Header, match: Match, body: string) {
  const at = item.date.toISOString();
  const { error } = await admin().from("email_messages").insert({
    id: idFor(item.messageId),
    kind: match.kind,
    ref_id: match.refId,
    direction: "out",
    from_email: item.from,
    to_email: item.to[0] || "",
    subject: item.subject,
    body,
    status: "sent",
    provider_id: item.messageId,
    sent_by_name: "Sent from the mailbox",
    created_at: at,
    files: item.files
  });
  if (error?.code === "23505") return false;
  if (error) throw new Error("database");
  if (match.kind === "inquiry") {
    // Nobody is waiting any more, unless the person wrote again after this answer.
    await admin().from("inquiries").update({ replied_at: at, read_at: at }).eq("id", match.refId).lte("last_at", at);
  }
  return true;
}

/** One message for a handful of emails, so a busy morning does not become a flood. */
async function tell(alerts: Alert[]) {
  if (!alerts.length) return;
  const staff = (await listUsers()).filter((person) => person.active);
  for (const area of ["inquiries", "applicants"] as const) {
    const mine = alerts.filter((alert) => alert.area === area);
    if (!mine.length) continue;
    const list = mine.length <= ALERTS_PER_RUN ? mine : [{ area, kind: "email", body: `${mine.length} new emails are waiting.`, link: area === "inquiries" ? "/dashboard/inquiries" : "/dashboard/careers/applicants" }];
    const people = staff.filter((person) => can(person, area, "view"));
    for (const { kind, body, link } of list) await Promise.all(people.map((person) => notify(person.id, { kind, body, link })));
  }
}

function problem(error: unknown) {
  const detail = error as { authenticationFailed?: boolean; message?: string };
  if (detail?.authenticationFailed) return "The mailbox refused the sign-in. Check SMTP_USER and SMTP_PASS.";
  if (detail?.message === "database") return "Could not save emails to the database.";
  return "Could not read the mailbox. Check IMAP_HOST and IMAP_PORT.";
}

function clientFor(config: Settings) {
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
  return client;
}

async function close(client: ImapFlow) {
  if (client.usable) await client.logout().catch(() => client.close());
  else client.close();
}

type Row = { uid_validity: string; last_uid: number; sent_validity?: string; sent_uid?: number };
type Folder = { path: string; validity: string; last: number; save: (validity: string, uid: number) => PromiseLike<unknown> };

/** Hands over every new email of one folder, oldest first, and remembers how far it came. */
async function eachNew(client: ImapFlow, folder: Folder, deadline: number, work: (items: Header[], first: boolean) => Promise<(item: Header) => Promise<void>>) {
  const lock = await client.getMailboxLock(folder.path, { readOnly: true });
  try {
    const validity = client.mailbox ? String(client.mailbox.uidValidity) : "";
    // The server renumbered the mailbox: start over. Stored emails are recognised and skipped.
    const from = folder.validity === validity ? Number(folder.last) : 0;
    const since = new Date(Date.now() - FIRST_RUN_DAYS * 86400000);
    const found = (await client.search(from ? { uid: `${from + 1}:*` } : { since }, { uid: true })) || [];
    const uids = found.filter((uid) => uid > from).sort((a, b) => a - b).slice(0, PER_RUN);
    let handled = from;
    if (!uids.length) {
      // Nothing recent on a first run: remember the position so old mail is never scanned.
      if (!from && client.mailbox) handled = Math.max(0, Number(client.mailbox.uidNext) - 1);
      await folder.save(validity, handled);
      return;
    }
    const items: Header[] = [];
    const wanted = ["references", "auto-submitted", "list-unsubscribe", "list-id", "precedence", "x-spam-flag", "x-spam-status"];
    for await (const message of client.fetch(uids.join(","), { uid: true, envelope: true, internalDate: true, flags: true, bodyStructure: true, headers: wanted }, { uid: true })) {
      const sender = message.envelope?.from?.[0];
      const address = (sender?.address || "").trim().toLowerCase();
      const raw = message.headers?.toString("utf8") || "";
      items.push({
        uid: message.uid,
        messageId: (message.envelope?.messageId || `uid:${validity}:${message.uid}`).slice(0, 500),
        from: address,
        to: (message.envelope?.to || []).map((person) => (person.address || "").trim().toLowerCase()).filter(Boolean).slice(0, 20),
        name: (sender?.name || "").replace(/\0/g, "").slice(0, 120),
        subject: (message.envelope?.subject || "(No subject)").replace(/\0/g, "").slice(0, 200),
        date: new Date(message.internalDate || message.envelope?.date || Date.now()),
        refs: [...new Set(`${message.envelope?.inReplyTo || ""} ${raw.match(/^references:.*(?:\r?\n[ \t].*)*/im)?.[0] || ""}`.match(/<[^<>\s]+>/g) || [])].slice(-20),
        raw,
        automatic: isAutomatic(address, raw),
        seen: Boolean(message.flags?.has("\\Seen")),
        answered: Boolean(message.flags?.has("\\Answered")),
        files: filesIn(message.bodyStructure as Parameters<typeof filesIn>[0])
      });
    }
    items.sort((a, b) => a.uid - b.uid);
    const each = await work(items, !from);
    try {
      for (const item of items) {
        if (Date.now() > deadline) break;
        await each(item);
        handled = item.uid;
      }
    } finally {
      await folder.save(validity, handled);
    }
  } finally {
    lock.release();
  }
}

async function sync(config: Settings, row: Row) {
  const supabase = admin();
  const deadline = Date.now() + TIME_BUDGET_MS;
  const everything = !(await supabase.from("inquiries").select("source").limit(1)).error;
  const own = config.user.toLowerCase();
  const client = clientFor(config);
  const alerts: Alert[] = [];
  const heard = new Set<string>();
  let added = 0;
  try {
    await client.connect();
    const inbox: Folder = {
      path: "INBOX",
      validity: row.uid_validity,
      last: Number(row.last_uid),
      save: (validity, uid) => supabase.from("mail_sync").update({ uid_validity: validity, last_uid: uid }).eq("id", 1)
    };
    await eachNew(client, inbox, deadline, async (items, first) => {
      const theirs = items.filter((item) => item.from && item.from !== own);
      const people = await matcher(theirs.map((item) => item.from), theirs.flatMap((item) => item.refs), everything);
      return async (item) => {
        if (!item.from || item.from === own) return;
        const match = people.find(item.from, item);
        if (!match && !everything) return;
        const fresh = !first || Date.now() - item.date.getTime() < FRESH_MS;
        const body = await readBody(client, item, !everything);
        const result = match ? await storeAnswer({ item, match, body, everything }, fresh) : await storeNew(item, body, fresh, people);
        if (!result.stored) return;
        added += 1;
        if (!match || match.kind === "inquiry") if (!item.automatic) heard.add(item.from);
        if (result.alert) alerts.push(result.alert);
      };
    });

    // Older databases have no place to remember this folder.
    if (everything && row.sent_validity !== undefined && Date.now() < deadline) {
      const sent = (await client.list()).find((box) => box.specialUse === "\\Sent" || /^(inbox[./])?sent( items| messages)?$/i.test(box.path));
      if (sent) {
        const folder: Folder = {
          path: sent.path,
          validity: row.sent_validity,
          last: Number(row.sent_uid) || 0,
          save: (validity, uid) => supabase.from("mail_sync").update({ sent_validity: validity, sent_uid: uid }).eq("id", 1)
        };
        await eachNew(client, folder, deadline, async (items) => {
          const people = await matcher(items.flatMap((item) => item.to), items.flatMap((item) => [...item.refs, item.messageId]), true);
          return async (item) => {
            // Emails written in the dashboard are already there.
            if (people.threads.has(item.messageId)) return;
            const match = item.to.filter((address) => address !== own).map((address) => people.find(address, item)).find(Boolean);
            if (match && !match.spam && (await storeSent(item, match, await readBody(client, item, false)))) added += 1;
          };
        });
      }
    }
  } finally {
    await close(client);
    // Also after a problem halfway: what was stored will not come by again.
    await tell(alerts).catch(() => undefined);
    // Someone who writes to us gets no more first emails from the sales rep.
    if (heard.size) await salesHeardFrom([...heard]).catch(() => undefined);
  }
  return added;
}

/** Reads new mail, unless someone else did so within the last `minGapSeconds`. Never throws. */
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
      .select("*");
    if (error) return { state: "failed", added: 0, error: "Run supabase/inbox.sql again to turn on incoming email." };
    if (!data?.length) return { state: "skipped", added: 0, error: "" };
    const added = await sync(config, data[0] as Row);
    await supabase.from("mail_sync").update({ error: "" }).eq("id", 1);
    return { state: "done", added, error: "" };
  } catch (error) {
    const message = problem(error);
    console.error("Mailbox check failed", (error as { code?: string })?.code, message);
    await supabase.from("mail_sync").update({ error: message }).eq("id", 1).then(() => null, () => null);
    return { state: "failed", added: 0, error: message };
  }
}

/** Fetches one attachment from the mailbox. Returns null when the email is no longer there. */
export async function readAttachment(messageId: string, part: string, outgoing = false): Promise<Buffer | null> {
  const config = settings();
  if (!config || !/^[\d.]{1,40}$/.test(part)) return null;
  const client = clientFor(config);
  try {
    await client.connect();
    const boxes = await client.list();
    const sent = boxes.find((box) => box.specialUse === "\\Sent" || /^(inbox[./])?sent( items| messages)?$/i.test(box.path));
    // Someone may have filed the email since it arrived.
    const paths = [outgoing ? sent?.path : "INBOX", ...boxes.filter((box) => !box.flags.has("\\Noselect")).map((box) => box.path)];
    for (const path of [...new Set(paths)].filter((value): value is string => Boolean(value)).slice(0, 15)) {
      const lock = await client.getMailboxLock(path, { readOnly: true });
      try {
        const [, validity, number] = messageId.match(/^uid:(\d+):(\d+)$/) || [];
        if (number && String(client.mailbox && client.mailbox.uidValidity) !== validity) continue;
        const uid = number ? Number(number) : ((await client.search({ header: { "message-id": messageId } }, { uid: true })) || [])[0];
        if (!uid) continue;
        const { content } = await client.download(String(uid), part, { uid: true, maxBytes: MAX_FILE });
        if (!content) return null;
        const pieces: Buffer[] = [];
        for await (const piece of content) pieces.push(piece as Buffer);
        return Buffer.concat(pieces);
      } finally {
        lock.release();
      }
    }
    return null;
  } finally {
    await close(client);
  }
}
