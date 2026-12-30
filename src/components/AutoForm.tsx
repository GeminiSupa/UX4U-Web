"use client";

import Form from "next/form";
import { useRef } from "react";

/** A filter form that applies itself: at once for a list, after a short pause while typing. */
export function AutoForm({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  return (
    <Form
      ref={form}
      action={action}
      replace
      scroll={false}
      className={className}
      onChange={(event) => {
        clearTimeout(timer.current);
        const typing = event.target instanceof HTMLInputElement;
        timer.current = setTimeout(() => form.current?.requestSubmit(), typing ? 350 : 0);
      }}
    >
      {children}
    </Form>
  );
}
