"use client";

import { useEffect, useRef, useState } from "react";
import { SiteBadge } from "@/components/SiteBadge";
import { siteFace } from "@/lib/content-sites";

export type PublishCheck = { text: string; stop: boolean; fix: () => void };

/** The last step before a post goes out: which website, what is missing, and now or later. */
export function PublishDialog({
  site,
  slug,
  checks,
  review,
  scheduleAt,
  onSchedule,
  onDone,
  onClose
}: {
  site: string;
  slug: string;
  checks: PublishCheck[];
  review?: string;
  scheduleAt: string;
  onSchedule: (value: string) => void;
  onDone: (mode: "publish" | "schedule") => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [later, setLater] = useState(Boolean(scheduleAt));
  const face = siteFace(site);
  const blocked = checks.some((check) => check.stop);
  useEffect(() => box.current?.showModal(), []);

  return (
    <dialog
      ref={box}
      aria-labelledby="publish-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mb-0 mt-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-0 text-ink backdrop:bg-ink/50 sm:my-auto sm:rounded-2xl"
    >
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3">
          <SiteBadge site={site} size="lg" />
          <div className="min-w-0">
            <h2 id="publish-title" className="text-lg font-medium">Publish on {face.name}</h2>
            <p className="break-all text-sm text-ink/60">{face.host}/blog/{slug || "…"}</p>
          </div>
        </div>

        {checks.length ? (
          <ul className="mt-4 divide-y divide-ink/[0.07] rounded-xl border border-ink/10">
            {checks.map((check) => (
              <li key={check.text} className="flex items-center gap-3 py-1 pl-3 pr-1 text-sm">
                <span className="min-w-0 flex-1">
                  <span className={check.stop ? "font-medium text-red-800" : "text-ink/60"}>{check.stop ? "Needed: " : "Optional: "}</span>
                  {check.text}
                </span>
                <button type="button" onClick={check.fix} className="min-h-11 shrink-0 rounded-full px-3 text-sm font-medium text-moss">Fix</button>
              </li>
            ))}
          </ul>
        ) : null}
        {review ? <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{review}</p> : null}

        <div role="radiogroup" aria-label="When" className="mt-4 grid grid-cols-2 gap-2">
          {[["Now", false], ["Later", true]].map(([label, value]) => (
            <button
              key={String(label)}
              type="button"
              role="radio"
              aria-checked={later === value}
              onClick={() => setLater(Boolean(value))}
              className={`min-h-11 rounded-lg border text-sm ${later === value ? "border-ink font-medium ring-1 ring-ink" : "border-ink/15"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {later ? (
          <label className="mt-3 block text-sm">
            Date and time, on your clock
            <input type="datetime-local" value={scheduleAt} onChange={(event) => onSchedule(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-ink/15 bg-white px-3 outline-none focus:border-moss" />
          </label>
        ) : null}

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="min-h-12 rounded-full border border-ink/15 px-5 text-sm">Cancel</button>
          <button
            type="button"
            disabled={blocked || (later && !scheduleAt)}
            onClick={() => onDone(later ? "schedule" : "publish")}
            className="min-h-12 flex-1 rounded-full bg-ink px-4 text-sm font-medium text-paper disabled:opacity-40"
          >
            {later ? "Schedule" : "Publish now"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
