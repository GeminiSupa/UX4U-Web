"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { markTold } from "./applicants";
import { logActivity, requireArea, requireOwner } from "./auth";
import { isApplicationStatus } from "./careers-shared";
import { advanceLead } from "./crm";
import { deliverEmail, isEmailAddress } from "./email";
import { HR_FROM_NAME, hrEmailHtml, hrEmailText, unfilledGap } from "./email-brand";
import { COMPANY_EMAIL } from "./site";
import { admin } from "./supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReplyState = { ok: boolean; message: string; at: number } | null;

function answer(ok: boolean, message: string): ReplyState {
  return { ok, message, at: Date.now() };
}

/**
 * Sends a reply to an inquiry or a job applicant and keeps a copy.
 * The recipient always comes from the stored record, never from the form.
 */
export async function sendReply(_previous: ReplyState, form: FormData): Promise<ReplyState> {
  const kind = form.get("kind") === "application" ? "application" : "inquiry";
  const user = await requireArea(kind === "application" ? "applicants" : "inquiries", "edit");
  const refId = String(form.get("ref_id") || "");
  const messageId = String(form.get("message_id") || "");
  const subject = String(form.get("subject") || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const message = String(form.get("body") || "").replace(/\r\n/g, "\n").trim().slice(0, 10000);
  if (!UUID.test(refId) || !UUID.test(messageId)) return answer(false, "Reload the page and try again.");
  if (!subject || !message) return answer(false, "Add a subject and a message.");
  const gap = unfilledGap(`${subject}\n${message}`);
  if (gap) return answer(false, `Not sent. Fill in ${gap} first.`);
  // Applicants get the designed HR email; the saved copy includes the same signature.
  const body = kind === "application" ? hrEmailText(message) : message;
  const design = kind === "application" ? { html: hrEmailHtml(message), fromName: HR_FROM_NAME } : {};

  const supabase = admin();
  const table = kind === "application" ? "job_applications" : "inquiries";
  const { data: record } = await supabase.from(table).select("*").eq("id", refId).maybeSingle();
  if (!record) return answer(false, "That message no longer exists.");
  const to = String(record.email || "").trim();
  if (!isEmailAddress(to)) return answer(false, "This person did not leave a valid email address.");

  // The browser makes one id per reply, so a double click or a retried request cannot send it twice.
  const saved = await supabase.from("email_messages").insert({
    id: messageId,
    kind,
    ref_id: refId,
    to_email: to,
    subject,
    body,
    sent_by: user.bootstrap ? null : user.id,
    sent_by_name: user.name || user.email
  });
  if (saved.error?.code === "23505") return answer(false, "This reply was already submitted. Check the conversation above.");
  const logged = !saved.error;

  const { data: last } = await supabase
    .from("email_messages")
    .select("message_id")
    .eq("kind", kind)
    .eq("ref_id", refId)
    .eq("direction", "in")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const inReplyTo = /^<[^<>\s]+>$/.test(String(last?.message_id || "")) ? String(last!.message_id) : undefined;
  const result = await deliverEmail({ to, subject, text: body, ...design, inReplyTo, idempotencyKey: `reply/${messageId}` });
  if (logged) {
    await supabase
      .from("email_messages")
      .update(result.ok ? { status: "sent", provider_id: result.id } : { status: "failed", error: result.error })
      .eq("id", messageId);
  }
  const path = kind === "application" ? `/dashboard/careers/applicants/${refId}` : "/dashboard/inquiries";
  if (!result.ok) {
    if (logged) revalidatePath(path);
    return answer(false, `Not sent. ${result.error}`);
  }
  if (kind === "inquiry" && logged) {
    const now = new Date().toISOString();
    await supabase.from("inquiries").update({ replied_at: now, read_at: now }).eq("id", refId);
    await advanceLead(record.lead_id, "contacted");
  }
  // The ready-made emails say which stage they announce.
  const tells = String(form.get("tells") || "");
  if (kind === "application" && isApplicationStatus(tells)) await markTold(refId, tells);
  await logActivity(user, kind === "application" ? "careers" : "inquiries", "Sent an email reply", String(record.name || to));
  revalidatePath(path);
  return answer(true, logged ? `Sent to ${to}.` : `Sent to ${to}. Run supabase/inbox.sql to keep a copy of replies here.`);
}

export async function sendTestEmail(_previous: ReplyState): Promise<ReplyState> {
  const user = await requireOwner();
  const to = user.email || COMPANY_EMAIL;
  const result = await deliverEmail({
    to,
    subject: "UX4U dashboard: test email",
    text: "Email is connected. Replies you write in the dashboard will be sent from this address."
  });
  return result.ok ? answer(true, `Test sent to ${to}.`) : answer(false, result.error);
}

/** One switch on one inquiry: read, starred or done. */
export async function setInquiryFlag(form: FormData) {
  const user = await requireArea("inquiries", "edit");
  const id = String(form.get("id") || "");
  const flag = String(form.get("flag") || "");
  const on = form.get("value") === "1";
  if (!UUID.test(id)) return;
  const now = new Date().toISOString();
  const patch =
    flag === "read" ? { read_at: on ? now : null }
    : flag === "starred" ? { starred: on }
    : flag === "done" ? (on ? { done: true, read_at: now } : { done: false })
    : null;
  if (!patch) return;
  const { error } = await admin().from("inquiries").update(patch).eq("id", id);
  if (error) redirect("/dashboard/inquiries?error=save");
  if (flag === "done") await logActivity(user, "inquiries", on ? "Marked an inquiry done" : "Reopened an inquiry");
  revalidatePath("/dashboard", "layout");
}

/** Moves a message in or out of spam. The same sender's messages move with it, and future ones follow. */
export async function setInquirySpam(form: FormData) {
  const user = await requireArea("inquiries", "edit");
  const id = String(form.get("id") || "");
  const spam = form.get("value") === "1";
  if (!UUID.test(id)) return;
  const supabase = admin();
  const { data } = await supabase.from("inquiries").select("name, email").eq("id", id).maybeSingle();
  if (!data) return;
  const patch = { spam, spam_reason: spam ? "marked by the team" : "" };
  const change = supabase.from("inquiries").update(patch);
  const { error } = await (data.email ? change.eq("email", data.email) : change.eq("id", id));
  if (error) redirect("/dashboard/inquiries?error=save");
  await logActivity(user, "inquiries", spam ? "Marked as spam" : "Marked as not spam", String(data.name || ""));
  revalidatePath("/dashboard", "layout");
}

/** Called when a message is opened. */
export async function markInquiryRead(id: string) {
  await requireArea("inquiries", "edit");
  if (!UUID.test(id)) return;
  await admin().from("inquiries").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
  revalidatePath("/dashboard", "layout");
}
