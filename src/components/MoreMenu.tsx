"use client";

import { useEffect, useRef } from "react";

/** Less common actions behind one button. Closes on Escape and on a press anywhere else. */
export function MoreMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      if (!box.current?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current.contains(event.target as Node)) box.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={box} className="relative">
      <summary aria-label={label} className="flex min-h-10 cursor-pointer list-none items-center rounded-full border border-ink/15 px-3.5 text-sm hover:bg-ink/5 [&::-webkit-details-marker]:hidden">More</summary>
      <div className="absolute right-0 top-full z-20 mt-1 w-60 rounded-xl border border-ink/10 bg-white p-1.5 shadow-lg">{children}</div>
    </details>
  );
}
