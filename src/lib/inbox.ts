import "server-only";
import { after } from "next/server";
import { can } from "./access";
import { listUsers } from "./auth";
import type { Inquiry } from "./data";
import { sendEmail } from "./email";
import type { MailFile } from "./mail-rules";
import { COMPANY_EMAIL, SITE_URL } from "./site";
import { admin } from "./supabase";
import { notify } from "./team";
import { sendWhatsAppAlert } from "./whatsapp";

export type SentEmail = {
  id: string;
  ref_id: string;
  to_email: string;
  subject: string;
  body: string;
  status: "sending" | "sent" | "failed";
  error: string;
  sent_by_name: string;
  direction: "in" | "out";
  from_email: string;
  created_at: string;
  /** Missing until supabase/crm.sql has been run. */
  files?: MailFile[];
};

export type MailKind = "inquiry" | "application";

/** True once supabase/inbox.sql has been run. */
export async function inboxReady() {
  try {
    const { error } = await admin().from("email_messages").select("message_id").limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function listInquiries(): Promise<{ rows: Inquiry[]; failed: boolean }> {
  try {
    const read = (by: string) => admin().from("inquiries").select("*").order(by, { ascending: false }).limit(500);
    // Two lists, so a flood of newsletters can never push a customer out of view.
    const [people, machines] = await Promise.all([read("last_at").eq("automatic", false), read("last_at").eq("automatic", true).limit(200)]);
    let data = people.data ? [...people.data, ...(machines.data || [])].sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at)) : null;
    let error = people.error;
    // Until supabase/crm.sql has been run.
    if (error) ({ data, error } = await read("created_at"));
    return { rows: (data || []) as Inquiry[], failed: Boolean(error) };
  } catch {
    return { rows: [], failed: true };
  }
}

export async function sentEmails(kind: MailKind, refId: string): Promise<SentEmail[]> {
  try {
    const { data } = await admin()
      .from("email_messages")
      .select("*")
      .eq("kind", kind)
      .eq("ref_id", refId)
      .order("created_at", { ascending: false })
      .limit(100);
    return ((data || []) as SentEmail[]).reverse();
  } catch {
    return [];
  }
}

export async function unreadInquiries() {
  try {
    const unread = () => admin().from("inquiries").select("id", { count: "exact", head: true }).is("read_at", null).eq("done", false);
    const clean = await unread().eq("spam", false);
    if (!clean.error) return clean.count || 0;
    // Databases without the spam column yet.
    const { count, error } = await unread();
    return error ? 0 : count || 0;
  } catch {
    return 0;
  }
}

/** The contact form is public, so a flood of posts must not become a flood of email. */
const ALERTS_PER_HOUR = 20;

/** Sends the WhatsApp alert. When it fails, owners hear why, once a day at most, so alerts never stop unnoticed. */
async function whatsappInquiry(name: string, service: string) {
  try {
    const { problems } = await sendWhatsAppAlert(name, service);
    if (!problems.length) return;
    const dayAgo = new Date(Date.now() - 24 * 3600000).toISOString();
    const { count, error } = await admin().from("notifications").select("id", { count: "exact", head: true }).eq("kind", "whatsapp").gte("created_at", dayAgo);
    if (error || count) return;
    const owners = (await listUsers()).filter((person) => person.active && person.role === "owner");
    const body = `A WhatsApp alert was not sent to ${problems[0]}`;
    await Promise.all(owners.map((person) => notify(person.id, { kind: "whatsapp", body, link: "/dashboard/notifications" })));
  } catch {
    // Best effort, like the other alerts.
  }
}

/** Tells everyone who can see the Inbox that a message arrived. Runs after the visitor has their answer. */
export function alertNewInquiry(row: { name: string; email: string; phone: string; company: string; service: string; message: string }) {
  after(async () => {
    let whatsapp: Promise<void> | undefined;
    try {
      const since = new Date(Date.now() - 3600000).toISOString();
      const { count } = await admin().from("inquiries").select("id", { count: "exact", head: true }).gte("created_at", since);
      if ((count || 0) > ALERTS_PER_HOUR) return;
      // On its own, so a problem with email or push cannot hold it back.
      whatsapp = whatsappInquiry(row.name, row.service);
      const people = (await listUsers()).filter((person) => person.active && can(person, "inquiries", "view"));
      const link = "/dashboard/inquiries";
      const subject = `New inquiry: ${row.name}${row.service ? ` (${row.service})` : ""}`;
      await Promise.all(
        people.map((person) => notify(person.id, { kind: "inquiry", body: `${row.name} sent an inquiry about ${row.service || "a project"}.`, link }))
      );
      const text = [
        `${row.name}${row.company ? `, ${row.company}` : ""}`,
        [row.email, row.phone].filter(Boolean).join(" · "),
        "",
        row.message,
        "",
        `Reply from the dashboard: ${process.env.APP_URL || SITE_URL}${link}`
      ].join("\n");
      const recipients = new Set(people.map((person) => person.email.toLowerCase()).filter(Boolean));
      if (!recipients.size) recipients.add(COMPANY_EMAIL);
      await Promise.all([...recipients].map((to) => sendEmail({ to, subject, text, replyTo: row.email || undefined })));
    } catch {
      // Alerts are best effort; the inquiry is already saved.
    } finally {
      await whatsapp;
    }
  });
}
