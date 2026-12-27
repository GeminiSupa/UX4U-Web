"use client";

import { startTransition, useActionState } from "react";

type State = { ok: boolean; message: string } | null;

/** A form that keeps its place on the page and shows the answer under its button. */
export function StateForm({ action, label, pendingLabel, dark = false, small = false, className, children }: {
  action: (previous: State, form: FormData) => Promise<State>;
  label: string;
  pendingLabel: string;
  dark?: boolean;
  small?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form
      className={className}
      // Not `action`: React would clear what was typed, also when saving failed.
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => run(form));
      }}
    >
      {children}
      <button
        type="submit"
        disabled={pending}
        className={`rounded-full text-sm disabled:opacity-60 ${small ? "min-h-8 px-3" : "min-h-10 px-4"} ${dark ? "bg-ink text-paper" : "border border-ink/15 bg-white hover:bg-ink/5"}`}
      >
        {pending ? pendingLabel : label}
      </button>
      <p role="status" className={state?.message ? `mt-2 text-sm ${state.ok ? "text-moss" : "text-red-800"}` : "sr-only"}>{pending ? "" : state?.message}</p>
    </form>
  );
}
