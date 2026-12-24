"use client";

import { useFormStatus } from "react-dom";

type Props = {
  action: (form: FormData) => Promise<void>;
  /** Hidden fields sent with the change. `value` is added: "1" to turn on, "0" to turn off. */
  fields: Record<string, string>;
  on: boolean;
  label: string;
  disabled?: boolean;
};

function Hidden({ fields, on }: Pick<Props, "fields" | "on">) {
  return (
    <>
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input type="hidden" name="value" value={on ? "0" : "1"} />
    </>
  );
}

function SwitchButton({ on, label, disabled, showLabel }: Pick<Props, "on" | "label" | "disabled"> & { showLabel?: string }) {
  const { pending } = useFormStatus();
  const shown = pending ? !on : on;
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      disabled={disabled || pending}
      className="inline-flex items-center gap-2 text-xs text-ink/65 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${shown ? "bg-moss" : "bg-ink/25"}`}>
        <span className={`absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${shown ? "translate-x-3.5" : ""}`} />
      </span>
      {showLabel}
    </button>
  );
}

/** An on/off switch that saves as soon as it is clicked. */
export function SwitchForm({ action, fields, on, label, disabled, text }: Props & { text?: string }) {
  return (
    <form action={action} className="inline-flex">
      <Hidden fields={fields} on={on} />
      <SwitchButton on={on} label={label} disabled={disabled} showLabel={text} />
    </form>
  );
}

function PillButton({ on, label, disabled, children }: Pick<Props, "on" | "label" | "disabled"> & { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-pressed={on}
      title={label}
      disabled={disabled || pending}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs disabled:opacity-60 ${
        on ? "border-moss/30 bg-moss/10 text-moss" : "border-ink/15 bg-white text-ink/70 hover:bg-ink/5"
      }`}
    >
      {children}
    </button>
  );
}

/** A small action button that stays pressed while its state is on. */
export function PillToggle({ action, fields, on, label, disabled, children }: Props & { children: React.ReactNode }) {
  return (
    <form action={action} className="inline-flex">
      <Hidden fields={fields} on={on} />
      <PillButton on={on} label={label} disabled={disabled}>{children}</PillButton>
    </form>
  );
}
