"use client";

import { useActionState } from "react";
import { sendTestEmail, type ReplyState } from "@/lib/mail-actions";

/** Shows whether the dashboard can send email, and what is missing when it cannot. */
export function EmailStatus({ connected, from, missing, owner }: { connected: boolean; from: string; missing: string[]; owner: boolean }) {
  const [state, test, pending] = useActionState<ReplyState>(sendTestEmail, null);
  if (!connected) {
    return (
      <details className="max-w-xl rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
        <summary className="cursor-pointer font-medium">Email is not connected</summary>
        <p className="mt-2">
        {owner ? (
          <>
            In Vercel, open Settings, then Environment Variables, and add{" "}
            {missing.map((name, index) => <span key={name}>{index ? " and " : ""}<code>{name}</code></span>)}: the address and password of the {from} mailbox. Then redeploy.
          </>
        ) : (
          "Replies cannot be sent from here yet. Ask an owner to connect it."
        )}
        </p>
      </details>
    );
  }
  return (
    <form action={test} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/60">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="h-2 w-2 rounded-full bg-moss" /> Sending as {from}
      </span>
      {owner ? (
        <button type="submit" disabled={pending} className="rounded-full border border-ink/15 px-2.5 py-1 hover:bg-ink/5 disabled:opacity-60">
          {pending ? "Sending…" : "Send a test"}
        </button>
      ) : null}
      {state && !pending ? <span role="status" className={state.ok ? "text-moss" : "text-red-800"}>{state.message}</span> : null}
    </form>
  );
}
