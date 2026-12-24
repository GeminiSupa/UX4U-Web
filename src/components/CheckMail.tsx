"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkMail } from "@/lib/mail-actions";

const EVERY_MS = 3 * 60 * 1000;

/** Looks for customers' answers when the page opens, every few minutes while it is visible, and on click. */
export function CheckMail() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const running = useRef(false);

  const check = useCallback(
    async (asked: boolean) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      try {
        const result = await checkMail(asked);
        if (result.state === "failed") setNote({ ok: false, text: result.error });
        else if (result.added) setNote({ ok: true, text: `${result.added} new answer${result.added === 1 ? "" : "s"}` });
        else if (asked) setNote({ ok: true, text: result.state === "skipped" ? "Checked a moment ago" : "No new answers" });
        if (result.added) router.refresh();
      } catch {
        if (asked) setNote({ ok: false, text: "Could not check. Try again." });
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [router]
  );

  useEffect(() => {
    void check(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check(false);
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [check]);

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      <button type="button" onClick={() => void check(true)} disabled={busy} className="rounded-full border border-ink/15 bg-white px-2.5 py-1 hover:bg-ink/5 disabled:opacity-60">
        {busy ? "Checking…" : "Check mail"}
      </button>
      <span role="status" className={note?.ok === false ? "text-red-800" : "text-moss"}>{note?.text}</span>
    </span>
  );
}
