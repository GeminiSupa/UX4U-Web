"use client";

import { useFormStatus } from "react-dom";

/** Submit button that asks first. For deletes that cannot be undone. */
export function ConfirmSubmit({ label, question, className }: { label: string; question: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={(event) => {
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      {pending ? "Working…" : label}
    </button>
  );
}
