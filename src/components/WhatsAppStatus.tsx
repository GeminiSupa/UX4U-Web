"use client";

import { useActionState } from "react";
import type { ReplyState } from "@/lib/mail-actions";
import { sendTestWhatsApp } from "@/lib/whatsapp-actions";

/** For owners: whether new inquiries also reach WhatsApp, what is missing, and a test. */
export function WhatsAppStatus({ connected, missing, to }: { connected: boolean; missing: string[]; to: string[] }) {
  const [state, test, pending] = useActionState<ReplyState>(sendTestWhatsApp, null);
  return (
    <section aria-labelledby="whatsapp-alerts" className="mt-3 rounded-2xl border border-ink/10 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h2 id="whatsapp-alerts" className="font-medium">WhatsApp alerts for new inquiries</h2>
          <p className="mt-0.5 text-ink/65">{connected ? `On, for ${to.join(" and ")}.` : "Not connected yet."}</p>
        </div>
        {connected ? (
          <form action={test}>
            <button type="submit" disabled={pending} className="min-h-10 rounded-full border border-ink/15 px-4 hover:bg-ink/5 disabled:opacity-60">{pending ? "Sending…" : "Send a test"}</button>
          </form>
        ) : null}
      </div>
      {!connected ? (
        <p className="mt-2 text-ink/65">
          Add {missing.map((name, index) => <span key={name}>{index ? ", " : ""}<code className="break-all">{name}</code></span>)} to the UX4U server settings. The steps are in WHATSAPP.md.
        </p>
      ) : null}
      {state && !pending ? <p role="status" className={`mt-2 ${state.ok ? "text-moss" : "text-red-800"}`}>{state.message}</p> : null}
    </section>
  );
}
