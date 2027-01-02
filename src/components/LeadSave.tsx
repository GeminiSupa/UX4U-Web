"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { LeadSaved } from "@/lib/actions";

/**
 * The Save button of one row in Leads, between its other buttons, with the answer below them.
 * The row's inputs belong to this form through their `form` attribute.
 * Sent by hand instead of through `action`, because React empties a form after its action, even when saving failed.
 */
export function LeadSave({ formId, id, name, action, before, after }: {
  formId: string;
  id: string;
  name: string;
  action: (form: FormData) => Promise<LeadSaved>;
  before: ReactNode;
  after: ReactNode;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<LeadSaved | null>(null);
  return (
    <div>
      <div className="flex items-center gap-1.5">
        {before}
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const form = new FormData(event.currentTarget);
            setResult(null);
            start(async () => {
              try {
                setResult(await action(form));
              } catch {
                setResult({ ok: false, message: "Could not save. Check your connection and try again." });
              }
            });
          }}
        >
          <input type="hidden" name="id" value={id} />
          <button className="min-h-8 rounded-full bg-moss px-3 text-xs text-white disabled:opacity-60" type="submit" disabled={pending} aria-label={`Save ${name || "lead"}`}>
            {pending ? "Saving" : "Save"}
          </button>
        </form>
        {after}
      </div>
      <p role="status" className={`max-w-48 whitespace-normal text-xs ${result ? "mt-1.5" : ""} ${result?.ok ? "text-moss" : "text-red-800"}`}>{result?.message}</p>
    </div>
  );
}
