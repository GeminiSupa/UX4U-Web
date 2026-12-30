"use server";

import { revalidatePath } from "next/cache";
import { can } from "./access";
import { requireOwner, requireUser } from "./auth";
import { advanceLead } from "./crm";
import { isAboutKind } from "./crm-shared";
import { admin } from "./supabase";
import {
  cancelQueued,
  createPairing,
  listDevices,
  queueMessage,
  revokeDevice,
  type Channel
} from "./relay";

/** "waiting": saved, but no phone is there to send it yet. */
export type ReplyState = { ok: boolean; message: string; at: number; waiting?: boolean } | null;
export type PairState = { ok: boolean; message: string; code?: string; expiresAt?: string; at: number } | null;

const reply = (ok: boolean, message: string): ReplyState => ({ ok, message, at: Date.now() });

/** Only owners may link a phone: it sends on behalf of the whole studio. */
export async function startPairing(_previous: PairState, form: FormData): Promise<PairState> {
  const user = await requireOwner();
  const name = String(form.get("name") || "My phone").slice(0, 60);
  try {
    const { code, expiresAt } = await createPairing(user.id, name);
    revalidatePath("/dashboard/phone");
    return { ok: true, message: "Type this code into the phone app within 10 minutes.", code, expiresAt, at: Date.now() };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not start pairing.", at: Date.now() };
  }
}

/** Members who can edit leads or inquiries may send a message. */
export async function sendMessage(_previous: ReplyState, form: FormData): Promise<ReplyState> {
  const user = await requireUser();
  if (!(can(user, "leads", "edit") || can(user, "inquiries", "edit"))) {
    return reply(false, "You do not have permission to send messages.");
  }
  const channel = (String(form.get("channel") || "") === "whatsapp" ? "whatsapp" : "sms") as Channel;
  const to = String(form.get("to") || "");
  const body = String(form.get("body") || "");
  const label = String(form.get("label") || "");
  const kind = form.get("about_kind");
  const id = String(form.get("about_id") || "");
  const area = kind === "inquiry" ? "inquiries" : "leads";
  const about = isAboutKind(kind) && kind !== "application" && /^[0-9a-f-]{36}$/i.test(id) && can(user, area, "edit") ? { kind, id } : null;
  const problem = await queueMessage({ channel, to, body, label, userId: user.id, userName: user.name || user.email, about });
  if (problem) return reply(false, problem);
  if (about?.kind === "lead") await advanceLead(id, "contacted");
  if (about?.kind === "inquiry") {
    // Answered by phone is answered too.
    const now = new Date().toISOString();
    const { data } = await admin().from("inquiries").update({ replied_at: now, read_at: now }).eq("id", id).select("*").maybeSingle();
    await advanceLead(data?.lead_id, "contacted");
  }
  if (about) revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/phone");
  const phones = (await listDevices()).filter((phone) => phone.online && !(channel === "whatsapp" && phone.textsOnly));
  if (!phones.length) {
    return {
      ...reply(true, "Saved, but not sent yet: the phone is not connected. Open UX4U Relay on the phone and press Start sending."),
      waiting: true
    } as ReplyState;
  }
  if (channel === "whatsapp" && phones.every((phone) => phone.tapToSend)) {
    return reply(true, "On its way to the phone. Tap the notification there and press Send in WhatsApp.");
  }
  return reply(true, channel === "whatsapp" ? "Queued. Your phone will send it on WhatsApp." : "Queued. Your phone will text it.");
}

export async function revokePhone(form: FormData): Promise<void> {
  await requireOwner();
  const id = String(form.get("id") || "");
  if (id) {
    await revokeDevice(id);
    revalidatePath("/dashboard/phone");
  }
}

export async function cancelMessage(form: FormData): Promise<void> {
  const user = await requireUser();
  if (!(can(user, "leads", "edit") || can(user, "inquiries", "edit"))) return;
  const id = String(form.get("id") || "");
  if (id) {
    await cancelQueued(id);
    revalidatePath("/dashboard/phone");
  }
}
