"use client";

import { useActionState, useEffect, useRef, useState } from "react";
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
  onSent
}: {
  phone?: string;
  whatsapp?: string;
  name?: string;
  defaultChannel?: Channel;
  onSent?: () => void;
}) {
  const [state, send, pending] = useActionState<ReplyState, FormData>(sendMessage, null);
  const hasWhatsApp = Boolean(whatsapp || phone);
  const [channel, setChannel] = useState<Channel>(defaultChannel === "whatsapp" && hasWhatsApp ? "whatsapp" : "sms");
  const numberFor = (next: Channel) => (next === "whatsapp" ? whatsapp || phone : phone || whatsapp);
  const [to, setTo] = useState(numberFor(channel));
  const formRef = useRef<HTMLFormElement>(null);

  // After a successful send, clear the box and let the parent close the dialog.
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      onSent?.();
    }
  }, [state, onSent]);

  const pick = (next: Channel) => {
    setChannel(next);
    setTo(numberFor(next));
  };

  const tab = (value: Channel, label: string) =>
    `min-h-9 flex-1 rounded-full px-3 text-sm ${channel === value ? "bg-ink text-paper" : "border border-ink/15 text-ink/70"}`;

  return (
    <form ref={formRef} action={send} className="space-y-3">
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="label" value={name} />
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
        <textarea className={`${control} min-h-24`} name="body" maxLength={2000} placeholder="Write your message…" aria-label="Message" />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="min-h-10 rounded-full bg-lime px-5 text-sm font-medium text-ink disabled:opacity-60">
          {pending ? "Queuing…" : channel === "whatsapp" ? "Send on WhatsApp" : "Send text"}
        </button>
        {state && !pending ? <span role="status" className={`text-sm ${state.ok ? "text-moss" : "text-red-800"}`}>{state.message}</span> : null}
      </div>
    </form>
  );
}
