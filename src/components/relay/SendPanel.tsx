"use client";

import { useActionState, useState } from "react";
import { control } from "@/lib/ui";
import { numberChoices, sameNumber, type Channel } from "@/lib/phone-numbers";
import type { PhonesNow } from "@/lib/relay";
import { sendMessage, type ReplyState } from "@/lib/relay-actions";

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
  phones,
  visit = 0,
  onSent
}: {
  phone?: string;
  whatsapp?: string;
  name?: string;
  defaultChannel?: Channel;
  about?: { kind: "inquiry" | "lead"; id: string };
  /** Left out when it is not known. */
  phones?: PhonesNow | null;
  /** Goes up each time the dialog opens, so that an old "Queued" is not shown again. */
  visit?: number;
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
  const [old, setOld] = useState<{ visit: number; state: ReplyState }>({ visit, state: null });
  if (old.visit !== visit) setOld({ visit, state: state?.ok ? state : null });
  const hasWhatsApp = Boolean(whatsapp || phone);
  const [channel, setChannel] = useState<Channel>(defaultChannel === "whatsapp" && hasWhatsApp ? "whatsapp" : "sms");
  const fields = channel === "whatsapp" ? [whatsapp, phone] : [phone, whatsapp];
  const choices = numberChoices(channel, ...fields);
  // The number typed or chosen here. It stays when the channel changes; until then the contact's first one is used.
  const [own, setOwn] = useState<string | null>(null);
  const to = own ?? choices[0] ?? (fields[0] || fields[1]);

  const pick = (next: Channel) => {
    setChannel(next);
    if (!own?.trim()) setOwn(null);
  };

  const tab = (value: Channel) =>
    `min-h-9 flex-1 rounded-full px-3 text-sm ${channel === value ? "bg-ink text-paper" : "border border-ink/15 text-ink/70"}`;

  return (
    <form action={send} className="space-y-3">
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="label" value={name} />
      {about ? <><input type="hidden" name="about_kind" value={about.kind} /><input type="hidden" name="about_id" value={about.id} /></> : null}
      <div className="flex gap-2" role="group" aria-label="Send as">
        <button type="button" aria-pressed={channel === "sms"} className={tab("sms")} onClick={() => pick("sms")}>Text (SMS)</button>
        <button type="button" aria-pressed={channel === "whatsapp"} className={tab("whatsapp")} onClick={() => pick("whatsapp")}>WhatsApp</button>
      </div>
      {phones && !phones[channel] ? (
        <p role="status" className="text-sm text-amber-800">{phones.linked ? "The phone is not connected right now. Messages wait here and go out when it is." : "No phone is linked yet, so nothing can be sent."}</p>
      ) : null}
      {choices.length > 1 ? (
        <div role="group" aria-label="Choose a number" className="text-sm">
          <span className="text-ink/70">{choices.length} numbers saved. Choose one:</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {choices.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={sameNumber(choice, to)}
                onClick={() => setOwn(choice)}
                className={`min-h-9 rounded-full px-3 text-sm ${sameNumber(choice, to) ? "bg-ink text-paper" : "border border-ink/15 text-ink/70"}`}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <label className="block text-sm">
        <span className="text-ink/70">To</span>
        <input
          className={control}
          name="to"
          value={to}
          onChange={(event) => setOwn(event.target.value)}
          placeholder="0300 1234567"
          inputMode="tel"
          aria-label="Phone number"
        />
        {channel === "whatsapp" ? <span className="mt-1 block text-xs text-ink/70">A number starting with 0 goes to Pakistan (+92). For another country, write the country code.</span> : null}
      </label>
      <label className="block text-sm">
        <span className="text-ink/70">Message</span>
        <textarea className={`${control} min-h-24`} name="body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder="Write your message…" aria-label="Message" />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="min-h-10 rounded-full bg-lime px-5 text-sm font-medium text-ink disabled:opacity-60">
          {pending ? "Queuing…" : channel === "whatsapp" ? "Send on WhatsApp" : "Send text"}
        </button>
        {state && state !== old.state && !pending ? <span role="status" className={`text-sm ${!state.ok ? "text-red-800" : state.waiting ? "text-amber-800" : "text-moss"}`}>{state.message}</span> : null}
      </div>
    </form>
  );
}
