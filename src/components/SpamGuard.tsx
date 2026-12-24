"use client";

import { useEffect, useRef } from "react";

/** Goes inside a public form: a field only bots fill in, and how long the visitor took. */
export function SpamGuard() {
  const timer = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const opened = Date.now();
    const field = timer.current;
    const form = field?.form;
    if (!field || !form) return;
    const stamp = () => {
      field.value = String(Date.now() - opened);
    };
    form.addEventListener("submit", stamp, true);
    return () => form.removeEventListener("submit", stamp, true);
  }, []);

  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>
        Leave this empty
        <input name="fax_number" tabIndex={-1} autoComplete="off" />
      </label>
      <input ref={timer} type="hidden" name="elapsed" />
    </div>
  );
}
