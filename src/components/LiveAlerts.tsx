"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Newest = { at: number; title: string; body: string; link: string };
const EVERY = 60_000;

/**
 * Keeps the bell current while the dashboard is open and shows what just arrived.
 * It never refreshes a page someone may be writing on. When an owner changes this person's access, the menu
 * is redrawn at once on Home and otherwise as soon as they open another page.
 */
export function useLiveAlerts(atLoad: number, accessAtLoad: string, on: boolean) {
  const [unread, setUnread] = useState(atLoad);
  const [arrived, setArrived] = useState<Newest | null>(null);
  const known = useRef<number | null>(null);
  const [access, setAccess] = useState(accessAtLoad);
  const path = usePathname();
  const router = useRouter();
  const drawnOn = useRef(path);

  // A page change or a "mark read" brings a fresh number from the server.
  useEffect(() => setUnread(atLoad), [atLoad]);
  useEffect(() => setAccess(accessAtLoad), [accessAtLoad]);

  // Next keeps the menu between pages, so it has to be asked for again after an access change.
  useEffect(() => {
    const moved = drawnOn.current !== path;
    drawnOn.current = path;
    if (access !== accessAtLoad && (moved || path === "/dashboard")) router.refresh();
  }, [access, accessAtLoad, path, router]);

  useEffect(() => {
    if (!on) return;
    let asked = 0;
    const check = async () => {
      if (document.hidden || Date.now() - asked < 10_000) return;
      asked = Date.now();
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        if (!response.ok) return;
        const now = (await response.json()) as { unread: number; access: string; newest: Newest | null };
        setUnread(now.unread);
        setAccess(now.access);
        const at = now.newest?.at || 0;
        // The first answer only sets the starting point. Comparing times keeps older ones quiet after the newest is read.
        if (known.current !== null && now.newest && at > known.current) setArrived(now.newest);
        known.current = Math.max(known.current || 0, at);
        // The number on the installed app's icon.
        const badge = navigator as Navigator & { setAppBadge?: (count: number) => Promise<void> };
        await badge.setAppBadge?.(now.unread).catch(() => undefined);
      } catch {
        // No connection. The next round tries again.
      }
    };
    check();
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [on]);

  const toast = (
    <div role="status" className={arrived ? "fixed inset-x-2 top-[calc(3.75rem+env(safe-area-inset-top))] z-50 flex items-center gap-2 rounded-2xl bg-ink p-2.5 pl-4 text-sm text-paper shadow-xl sm:left-auto sm:right-4 sm:w-96 lg:top-4" : "sr-only"}>
      {arrived ? (
        <>
          <p className="min-w-0 flex-1">
            <span className="block text-xs text-lime">{arrived.title}</span>
            <span className="line-clamp-2">{arrived.body}</span>
          </p>
          {arrived.link.startsWith("/dashboard") ? (
            <Link href={arrived.link} onClick={() => setArrived(null)} className="flex min-h-10 items-center rounded-full bg-lime px-4 font-medium text-ink">Open</Link>
          ) : null}
          <button type="button" onClick={() => setArrived(null)} className="min-h-10 rounded-full px-2.5 text-paper/75 hover:text-paper">Close</button>
        </>
      ) : null}
    </div>
  );
  return { unread, toast };
}
