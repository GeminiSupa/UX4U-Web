"use client";

import { useState, type ComponentPropsWithoutRef } from "react";

/** Password field with an eye button that shows or hides what was typed. */
export function PasswordInput({ className = "", ...props }: Omit<ComponentPropsWithoutRef<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      {/* Edge draws its own reveal icon, so hide it to avoid showing two. */}
      <input {...props} type={visible ? "text" : "password"} className={`${className} pr-12 [&::-ms-reveal]:hidden`} />
      <button
        type="button"
        onClick={() => setVisible((shown) => !shown)}
        aria-label={visible ? "Hide password" : "Show password"}
        title={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center opacity-60 hover:opacity-100 focus-visible:opacity-100"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible ? <path d="M4 4l16 16" /> : null}
        </svg>
      </button>
    </span>
  );
}
