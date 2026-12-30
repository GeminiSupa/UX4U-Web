"use client";

import { useEffect, useRef, useState } from "react";
import { SendPanel } from "./SendPanel";

/**
 * A small "Message" button for a contact row (leads, inquiries). Opens a dialog with SendPanel,
 * prefilled with the contact's number. Keeps dense tables tidy.
 */
export function SendMessageButton({
  phone = "",
  whatsapp = "",
  name = "",
  defaultChannel = "sms",
  about,
  className
}: {
  phone?: string;
  whatsapp?: string;
  name?: string;
  defaultChannel?: "sms" | "whatsapp";
  about?: { kind: "inquiry" | "lead"; id: string };
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!phone && !whatsapp) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className || "inline-flex min-h-8 items-center rounded-full border border-ink/15 px-3 text-xs hover:bg-ink/5"}
      >
        Message
      </button>
      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="w-[min(92vw,26rem)] rounded-2xl p-0 backdrop:bg-ink/40"
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-xl">Message {name || "contact"}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-ink/50 hover:text-ink">✕</button>
          </div>
          <div className="mt-4">
            {open ? (
              <SendPanel phone={phone} whatsapp={whatsapp} name={name} defaultChannel={defaultChannel} about={about} onSent={() => setTimeout(() => setOpen(false), 1200)} />
            ) : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
