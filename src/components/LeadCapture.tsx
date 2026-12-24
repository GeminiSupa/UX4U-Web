"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { sendInquiry } from "@/lib/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { InquiryContactFields } from "@/components/InquiryContactFields";
import { SpamGuard } from "@/components/SpamGuard";

const STORAGE_KEY = "ux4u-lead-capture";
/** After someone closes or sends the brief, leave them alone for a week. */
const QUIET_DAYS = 7;
const SHOW_AFTER_MS = 45000;
const SCROLL_TRIGGER = 0.6;

function recentlySeen() {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY) || 0);
    return value > 0 && Date.now() - value < QUIET_DAYS * 86400000;
  } catch {
    return false;
  }
}

function remember() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    try {
      sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  }
}

/**
 * Project brief prompt. On desktop it opens on exit intent or after real reading time.
 * On phones it never covers the page (Google treats that as an intrusive interstitial):
 * a small bar offers the brief, and the form only opens when tapped.
 */
export function LeadCapture() {
  const pathname = usePathname();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const [nudge, setNudge] = useState(false);

  useEffect(() => {
    // Job seekers on /careers are not prospects: no sales pop-up there.
    if (pathname?.startsWith("/dashboard") || pathname === "/contact" || pathname?.startsWith("/careers")) return;
    if (recentlySeen()) return;
    const phone = window.matchMedia("(max-width: 767px), (hover: none)").matches;

    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      setArmed(true);
      if (phone) setNudge(true);
      else setOpen(true);
    };

    const timer = window.setTimeout(show, SHOW_AFTER_MS);

    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= SCROLL_TRIGGER) show();
    };

    const onExit = (event: MouseEvent) => {
      if (!event.relatedTarget && event.clientY <= 8) show();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    if (!phone) document.addEventListener("mouseout", onExit);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onExit);
    };
  }, [pathname]);

  const close = () => {
    setOpen(false);
    setNudge(false);
    remember();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (armed && nudge && !open) {
    return (
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-24 z-40 flex items-center gap-2 rounded-2xl bg-ink py-2 pl-4 pr-2 text-paper shadow-lift">
        <button type="button" className="min-h-11 flex-1 text-left text-sm" onClick={() => setOpen(true)}>
          <span className="font-medium text-lime">Have a project?</span> Tell us in 30 seconds
        </button>
        <button type="button" aria-label="Dismiss" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-paper/60 hover:bg-white/10" onClick={close}>
          ×
        </button>
      </div>
    );
  }

  if (!armed || !open) return null;

  return (
    <div className="lead-overlay" role="presentation" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="lead-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-ink/10 text-ink/60 hover:bg-ink/5"
          aria-label="Close"
          onClick={close}
        >
          ×
        </button>
        <p className="text-xs uppercase tracking-[0.2em] text-moss">Project brief</p>
        <h2 id={titleId} className="mt-2 font-serif text-3xl leading-none text-ink">
          Tell us what you are building.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink/70">
          Thirty seconds. We reply from info@ux4u.site with a clear next step — build, search, ads, or automation.
        </p>
        <form action={sendInquiry} onSubmit={remember} className="relative mt-5 grid gap-3">
          <SpamGuard />
          <input type="hidden" name="next" value="/contact?sent=1" />
          <input type="hidden" name="service" value="Concept to launch" />
          <label className="text-sm">
            Name
            <input className="mt-1 w-full border border-ink/15 bg-white/80 px-3 py-2.5 text-sm" name="name" required autoFocus={!nudge} />
          </label>
          <InquiryContactFields inputClassName="mt-1 w-full border border-ink/15 bg-white/80 px-3 py-2.5 text-sm" />
          <label className="text-sm">
            Company <span className="text-ink/40">(optional)</span>
            <input className="mt-1 w-full border border-ink/15 bg-white/80 px-3 py-2.5 text-sm" name="company" />
          </label>
          <label className="text-sm">
            The situation
            <textarea
              className="mt-1 w-full border border-ink/15 bg-white/80 px-3 py-2.5 text-sm"
              name="message"
              rows={3}
              required
              placeholder="Concept, half-built product, or growth stuck after launch."
            />
          </label>
          <p className="text-xs text-ink/50">
            By sending you agree to our{" "}
            <Link href="/privacy" className="underline">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SubmitButton label="Start a project" pendingLabel="Sending" dark />
            <button type="button" className="text-sm text-ink/60 underline-offset-4 hover:underline" onClick={close}>
              Not now
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
