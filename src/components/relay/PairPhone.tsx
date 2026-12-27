"use client";

import QRCode from "qrcode";
import { useActionState, useEffect, useState } from "react";
import { control } from "@/lib/ui";
import { startPairing, type PairState } from "@/lib/relay-actions";

/**
 * Owner-only: make a one-time pairing code for the phone app.
 * The QR encodes ux4u-relay://pair?base=<site>&code=<CODE> so the app can scan instead of typing.
 * The same base + code are shown as text for manual entry.
 */
export function PairPhone({ base }: { base: string }) {
  const [state, pair, pending] = useActionState<PairState, FormData>(startPairing, null);
  const [qr, setQr] = useState("");
  const [left, setLeft] = useState(0);

  const code = state?.ok ? state.code : undefined;
  const expiresAt = state?.ok ? state.expiresAt : undefined;

  useEffect(() => {
    if (!code) {
      setQr("");
      return;
    }
    const payload = `ux4u-relay://pair?base=${encodeURIComponent(base)}&code=${encodeURIComponent(code)}`;
    QRCode.toDataURL(payload, { margin: 1, width: 320, color: { dark: "#05080a", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [code, base]);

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
      <p className="mt-1 text-sm text-ink/65">
        Install the UX4U Relay app on your Android phone, make a code here, then scan the QR or type the code into the app.
      </p>

      {code && !expired ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-ink/10 bg-paper/60 p-4 text-center">
          {qr ? <img src={qr} alt="Pairing QR code" width={200} height={200} className="rounded-lg" /> : null}
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Pairing code</p>
            <p className="font-mono text-2xl tracking-[0.2em]">{code}</p>
            <p className="mt-1 text-xs text-ink/50">Server: <code className="break-all">{base}</code></p>
          </div>
          <p className="text-xs text-ink/55">{left > 60 ? `Expires in ${Math.ceil(left / 60)} min` : `Expires in ${left}s`}</p>
          <form action={pair}>
            <input type="hidden" name="name" value="My phone" />
            <button type="submit" disabled={pending} className="min-h-9 rounded-full border border-ink/15 px-4 text-sm disabled:opacity-60">New code</button>
          </form>
        </div>
      ) : (
        <form action={pair} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-48 flex-1 text-sm">
            <span className="text-ink/60">Phone name</span>
            <input className={control} name="name" defaultValue="My phone" maxLength={60} placeholder="My phone" aria-label="Phone name" />
          </label>
          <button type="submit" disabled={pending} className="min-h-10 rounded-full bg-ink px-5 text-sm text-paper disabled:opacity-60">
            {pending ? "Making code…" : "Make a code"}
          </button>
        </form>
      )}

      {state && !state.ok && !pending ? <p role="status" className="mt-3 text-sm text-red-800">{state.message}</p> : null}
      {expired ? <p className="mt-3 text-sm text-ink/60">That code expired. Make a new one.</p> : null}
    </section>
  );
}
