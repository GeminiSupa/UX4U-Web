"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SyncResult } from "@/lib/mailbox";

const EVERY_MS = 3 * 60 * 1000;

async function look(asked: boolean): Promise<SyncResult | null> {
  const response = await fetch(`/api/mail/check${asked ? "?asked=1" : ""}`, { method: "POST" });
  return response.ok ? ((await response.json()) as SyncResult) : null;
}

/** Looks for new mail when the dashboard opens and every few minutes while it is on screen. Shows nothing. */
export function MailPulse() {
  const router = useRouter();
  useEffect(() => {
    let running = false;
    const check = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        if ((await look(false))?.added) router.refresh();
      } catch {
        // No connection. The next round tries again.
      } finally {
        running = false;
      }
    };
    void check();
    const timer = window.setInterval(check, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}

export function CheckMail({ checked = "" }: { checked?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function check() {
    setBusy(true);
    try {
      const result = await look(true);
      if (!result || result.state === "failed") setNote({ ok: false, text: result?.error || "Could not check. Try again." });
      else setNote({ ok: true, text: result.added ? `${result.added} new` : result.state === "skipped" ? "Checked a moment ago" : "Nothing new" });
      if (result?.added) router.refresh();
    } catch {
      setNote({ ok: false, text: "Could not check. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      <button type="button" onClick={() => void check()} disabled={busy} className="rounded-full border border-ink/15 bg-white px-2.5 py-1 hover:bg-ink/5 disabled:opacity-60">
        {busy ? "Checking…" : "Check mail"}
      </button>
      <span role="status" className={note?.ok === false ? "text-red-800" : note ? "text-moss" : "text-ink/55"}>{note ? note.text : checked ? `Checked ${checked}` : ""}</span>
    </span>
  );
}
