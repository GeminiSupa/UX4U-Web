"use client";

import { useActionState, useEffect, useState } from "react";
import { control } from "@/lib/ui";
import { AutoVersion } from "./AutoVersion";
import { startPairing, type PairState } from "@/lib/relay-actions";

/**
 * Get the phone app, and for owners make a one-time pairing code. The code works on any phone, so an
 * owner can read it out to a team member somewhere else.
 * On the phone itself, ux4u-relay://pair?base=<site>&code=<CODE> opens the app with both filled in.
 */
export function PairPhone({ base, isOwner }: { base: string; isOwner: boolean }) {
  const [state, pair, pending] = useActionState<PairState, FormData>(startPairing, null);
  const [left, setLeft] = useState(0);

  const code = state?.ok ? state.code : undefined;
  const expiresAt = state?.ok ? state.expiresAt : undefined;

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setLeft(Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const expired = Boolean(expiresAt) && left <= 0;

  return (
    <section className="rounded-2xl border border-ink/10 bg-white p-5">
      <h2 className="font-serif text-xl">Link a phone</h2>
      <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm text-ink/75">
        <li>
          On your Android phone, sign in here, open Phone link and press
          <a href="/api/relay/app" className="mx-1.5 inline-flex min-h-9 items-center rounded-full bg-moss px-4 text-white">Get the app</a>
          <span className="mt-1 block text-xs text-ink/70">Open the downloaded file. Android asks to allow installing apps from your browser, because the app is not from the Play Store. Allow it. If it says the app was not installed, uninstall the old UX4U Relay first.</span>
        </li>
        <li>
          {isOwner
            ? "Make a code below, type it into the UX4U Relay app and press Pair this phone. For a team member's phone, send them the code: it works from anywhere for 10 minutes."
            : "Ask an owner for a code. They make it on this page and it works for 10 minutes. Type it into the UX4U Relay app and press Pair this phone."}
        </li>
        <li>
          Allow texts, then allow the app to keep running in the background. Sending starts by itself.
          <span className="mt-1 block text-xs text-ink/70">Texts go out by themselves. For WhatsApp the phone shows a notification: tap it, press Send in WhatsApp, then press Yes, sent. Android blocks downloaded apps that press Send for you.</span>
        </li>
      </ol>

      {!isOwner ? null : code && !expired ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-ink/10 bg-paper/60 p-4 text-center">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-ink/70">Pairing code</p>
            <p className="font-mono text-2xl tracking-[0.2em]">{code}</p>
            <p className="mt-1 text-xs text-ink/70">Server: <code className="break-all">{base}</code></p>
          </div>
          <a href={`ux4u-relay://pair?base=${encodeURIComponent(base)}&code=${encodeURIComponent(code)}`} className="inline-flex min-h-10 items-center rounded-full bg-ink px-5 text-sm text-paper md:hidden">Open in the app</a>
          <p className="text-xs text-ink/70">{left > 60 ? `Expires in ${Math.ceil(left / 60)} min` : `Expires in ${left}s`}</p>
          <form action={pair}>
            <input type="hidden" name="name" value="My phone" />
            <button type="submit" disabled={pending} className="min-h-9 rounded-full border border-ink/15 px-4 text-sm disabled:opacity-60">New code</button>
          </form>
        </div>
      ) : (
        <form action={pair} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-48 flex-1 text-sm">
            <span className="text-ink/70">Phone name</span>
            <input className={control} name="name" defaultValue="My phone" maxLength={60} placeholder="My phone" aria-label="Phone name" />
          </label>
          <button type="submit" disabled={pending} className="min-h-10 rounded-full bg-ink px-5 text-sm text-paper disabled:opacity-60">
            {pending ? "Making code…" : "Make a code"}
          </button>
        </form>
      )}

      {state && !state.ok && !pending ? <p role="status" className="mt-3 text-sm text-red-800">{state.message}</p> : null}
      {expired ? <p className="mt-3 text-sm text-ink/70">That code expired. Make a new one.</p> : null}
      <AutoVersion />
    </section>
  );
}
