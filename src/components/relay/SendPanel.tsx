"use client";

import { useActionState, useState } from "react";
import { control } from "@/lib/ui";
import { sendMessage, type ReplyState } from "@/lib/relay-actions";

type Channel = "sms" | "whatsapp";

/**
 * Compose one message and drop it in the queue. The paired phone sends it.
 * Used inline on the Phone link page and inside the row dialog (SendMessageButton).
 */
export function SendPanel({
  phone = "",
  whatsapp = "",
  name = "",
  defaultChannel = "sms",
  about,
  onSent
}: {
  phone?: string;
  whatsapp?: string;
  name?: string;
  defaultChannel?: Channel;
  about?: { kind: "inquiry" | "lead"; id: string };
  onSent?: () => void;
}) {
  // Held in state because React clears plain form fields after every submit, refused ones included.
  const [body, setBody] = useState("");
  const [state, send, pending] = useActionState<ReplyState, FormData>(async (previous, form) => {
    const result = await sendMessage(previous, form);
    if (result?.ok) {
      // Keep anything typed while this one was on its way.
      setBody((current) => (current === body ? "" : current));
      if (!result.waiting) onSent?.();
    }
    return result;
  }, null);
  const hasWhatsApp = Boolean(whatsapp || phone);
  const [channel, setChannel] = useState<Channel>(defaultChannel === "whatsapp" && hasWhatsApp ? "whatsapp" : "sms");
  const numberFor = (next: Channel) => (next === "whatsapp" ? whatsapp || phone : phone || whatsapp);
  const [to, setTo] = useState(numberFor(channel));

  const pick = (next: Channel) => {
    setChannel(next);
    setTo(numberFor(next));
  };

  const tab = (value: Channel, label: string) =>
    `min-h-9 flex-1 rounded-full px-3 text-sm ${channel === value ? "bg-ink text-paper" : "border border-ink/15 text-ink/70"}`;

  return (
    <form action={send} className="space-y-3">
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="label" value={name} />
      {about ? <><input type="hidden" name="about_kind" value={about.kind} /><input type="hidden" name="about_id" value={about.id} /></> : null}
      <div className="flex gap-2">
        <button type="button" className={tab("sms", "Text (SMS)")} onClick={() => pick("sms")}>Text (SMS)</button>
        <button type="button" className={tab("whatsapp", "WhatsApp")} onClick={() => pick("whatsapp")}>WhatsApp</button>
      </div>
      <label className="block text-sm">
        <span className="text-ink/60">To</span>
        <input
          className={control}
          name="to"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder={channel === "whatsapp" ? "923001234567 (with country code)" : "03001234567"}
          inputMode="tel"
          aria-label="Phone number"
        />
      </label>
      <label className="block text-sm">
        <span className="text-ink/60">Message</span>
        <textarea className={`${control} min-h-24`} name="body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder="Write your message…" aria-label="Message" />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="min-h-10 rounded-full bg-lime px-5 text-sm font-medium text-ink disabled:opacity-60">
          {pending ? "Queuing…" : channel === "whatsapp" ? "Send on WhatsApp" : "Send text"}
        </button>
        {state && !pending ? <span role="status" className={`text-sm ${!state.ok ? "text-red-800" : state.waiting ? "text-amber-800" : "text-moss"}`}>{state.message}</span> : null}
      </div>
    </form>
  );
}
