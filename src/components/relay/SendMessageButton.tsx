"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { PhonesNow } from "@/lib/relay";
import { checkPhones } from "@/lib/relay-actions";
import { SendPanel } from "./SendPanel";

/**
 * A small "Message" button for a contact row (leads, inquiries). Opens a dialog with SendPanel,
 * prefilled with the contact's number. Keeps dense tables tidy. Closing it keeps what was written.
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
  /** How often it was opened. The panel is only made the first time, because a table has many of these. */
  const [visit, setVisit] = useState(0);
  const [phones, setPhones] = useState<PhonesNow | null>(null);
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const show = () => {
    setVisit((count) => count + 1);
    setOpen(true);
    // Only a warning depends on it, so a failed check changes nothing.
    checkPhones().then(setPhones, () => setPhones(null));
  };

  if (!phone && !whatsapp) return null;

  return (
    <>
      <button
        type="button"
        onClick={show}
        className={className || "inline-flex min-h-8 items-center rounded-full border border-ink/15 px-3 text-xs hover:bg-ink/5"}
      >
        Message
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => {
          // The browser can say this late, when it has already been opened again.
          if (!dialogRef.current?.open) setOpen(false);
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="w-[min(92vw,26rem)] rounded-2xl p-0 backdrop:bg-ink/40"
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="font-serif text-xl">Message {name || "contact"}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="-mr-2 -mt-1.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5 hover:text-ink">✕</button>
          </div>
          <div className="mt-4">
            {visit ? (
              <SendPanel phone={phone} whatsapp={whatsapp} name={name} defaultChannel={defaultChannel} about={about} phones={phones} visit={visit} onSent={() => setTimeout(() => setOpen(false), 1200)} />
            ) : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
