"use server";

import { requireOwner } from "./auth";
import type { ReplyState } from "./mail-actions";
import { sendWhatsAppAlert, whatsappStatus } from "./whatsapp";

export async function sendTestWhatsApp(_previous: ReplyState): Promise<ReplyState> {
  await requireOwner();
  const answer = (ok: boolean, message: string) => ({ ok, message, at: Date.now() });
  if (!whatsappStatus().connected) return answer(false, "WhatsApp is not connected yet.");
  const { sent, problems } = await sendWhatsAppAlert("Test", "checking WhatsApp alerts");
  if (problems.length) return answer(false, `${sent ? `Sent to ${sent}. ` : ""}Not sent to ${problems.join(" Not sent to ")}`);
  return answer(true, "WhatsApp accepted it. It should arrive within a minute.");
}
