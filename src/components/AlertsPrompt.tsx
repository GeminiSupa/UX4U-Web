"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "ux4u-alerts-later";

/** Points to phone alerts on devices that have not answered yet. Goes away once turned on, blocked or put off. */
export function AlertsPrompt() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const open = "Notification" in window ? Notification.permission === "default" : ios;
    setShow(open && !localStorage.getItem(KEY));
  }, []);
  if (!show) return null;
  return (
    <div className="mt-4 flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-ink/10 bg-white py-2 pl-4 pr-2 text-sm">
      <p className="min-w-0 flex-1 basis-60">Get an alert on this device when a customer writes or a task is yours.</p>
      <Link href="/dashboard/notifications" className="flex min-h-10 items-center rounded-full bg-ink px-4 font-medium text-paper">Set up alerts</Link>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(KEY, "1");
          setShow(false);
        }}
        className="min-h-10 rounded-full px-3 text-ink/60 hover:text-ink"
      >
        Not now
      </button>
    </div>
  );
}
