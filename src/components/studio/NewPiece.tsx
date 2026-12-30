"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { addPieces } from "@/lib/studio/actions";
import { dayLabel, KINDS, type Kind } from "@/lib/studio/shared";

const OPEN = "studio:new";

/** Opens the "new idea" window, already set to a brand or a day. */
export function NewPieceButton({ day, className, children, label }: { day?: string; className?: string; children: React.ReactNode; label?: string }) {
  return (
    <button type="button" aria-label={label} className={className} onClick={() => window.dispatchEvent(new CustomEvent(OPEN, { detail: { day } }))}>
      {children}
    </button>
  );
}

export function NewPiece({ brands, brandId, people, me, manage, days }: {
  brands: { id: string; name: string }[];
  brandId?: string;
  people: { id: string; name: string }[];
  me: string;
  manage: boolean;
  /** Fourteen days, starting on a Monday. */
  days: string[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [result, action] = useActionState(addPieces, null);
  const [kind, setKind] = useState<Kind>("reel");
  const [picked, setPicked] = useState<string[]>([]);
  // Kept across entries, because ideas usually come in a row for one brand and one writer.
  const [brand, setBrand] = useState(brandId || brands[0]?.id || "");
  const [who, setWho] = useState(manage ? "" : me);
  const [fresh, setFresh] = useState(false);

  useEffect(() => {
    if (brandId) setBrand(brandId);
  }, [brandId]);

  useEffect(() => {
    const open = (event: Event) => {
      const day = (event as CustomEvent<{ day?: string }>).detail?.day;
      setPicked(day ? [day] : []);
      setFresh(false);
      dialog.current?.showModal();
    };
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);

  // React clears a form after its action, also when something was wrong. This keeps the words.
  // It has to be a plain listener: React does not call its own handlers while it clears the form.
  useEffect(() => {
    const box = form.current;
    const keep = (event: Event) => event.preventDefault();
    box?.addEventListener("reset", keep);
    return () => box?.removeEventListener("reset", keep);
  }, []);

  useEffect(() => {
    if (!result) return;
    setFresh(true);
    if (!result.ok) return;
    setPicked([]);
    form.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-clear]").forEach((box) => (box.value = ""));
    form.current?.querySelector<HTMLInputElement>('[name="title"]')?.focus();
  }, [result]);

  const field = "mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm";
  const shown = [...new Set([...days, ...picked])].sort();

  return (
    <dialog ref={dialog} aria-labelledby="new-piece" className="m-auto max-h-[92dvh] w-[min(560px,calc(100vw-1.5rem))] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/50" onClick={(event) => event.target === dialog.current && dialog.current?.close()}>
      <form
        ref={form}
        className="grid gap-4 p-5"
        action={action}
      >
        <div className="flex items-center justify-between">
          <h2 id="new-piece" className="font-serif text-xl">New idea</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="rounded-full px-3 py-1.5 text-sm text-ink/70 hover:bg-ink/5">Close</button>
        </div>
        <fieldset>
          <legend className="sr-only">Type</legend>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((one) => (
              <label key={one.id} className="cursor-pointer">
                <input type="radio" name="kind" value={one.id} checked={kind === one.id} onChange={() => setKind(one.id)} className="peer sr-only" />
                <span className="flex min-h-10 items-center gap-2 rounded-full border border-ink/15 px-4 text-sm peer-checked:border-ink peer-checked:font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-moss" style={{ background: kind === one.id ? one.tint : undefined }}>
                  <span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: one.dot }} />{one.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm">What is it about? <span className="text-ink/60">(leave empty to add a slot the writer fills)</span><input name="title" data-clear dir="auto" maxLength={200} autoComplete="off" placeholder="3 signs you need a break" className={field} /></label>
        <label className="text-sm">Sample to follow <span className="text-ink/60">(optional)</span><input name="reference_url" data-clear inputMode="url" maxLength={1000} autoComplete="off" placeholder="Paste a YouTube, TikTok or Instagram link" className={field} /></label>
        <label className="text-sm">What do you want from it? <span className="text-ink/60">(optional)</span><textarea name="idea" data-clear dir="auto" rows={2} maxLength={5000} className={field} /></label>
        <div className={`grid gap-3 ${manage ? "sm:grid-cols-2" : ""}`}>
          <label className="text-sm">
            Brand
            <select name="brand_id" value={brand} onChange={(event) => setBrand(event.target.value)} className={field}>
              {brands.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </select>
          </label>
          {manage ? (
            <label className="text-sm">
              Writer
              <select name="assignee_id" value={who} onChange={(event) => setWho(event.target.value)} className={field}>
                <option value="">Decide later</option>
                {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
          ) : null}
        </div>
        <fieldset>
          <legend className="text-sm">Due <span className="text-ink/60">(choose several days to make one for each)</span></legend>
          <div className="mt-1.5 grid grid-cols-7 gap-1">
            {shown.map((day) => {
              const on = picked.includes(day);
              return (
                <label key={day} className="cursor-pointer">
                  <input type="checkbox" name="day" value={day} checked={on} onChange={() => setPicked(on ? picked.filter((one) => one !== day) : [...picked, day])} className="peer !sr-only" />
                  <span className="block rounded-lg border border-ink/15 py-1.5 text-center text-xs text-ink/75 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:ring-2 peer-focus-visible:ring-moss">
                    <span className="block text-[10px]">{dayLabel(day, { weekday: "short" })}</span>
                    {dayLabel(day, { day: "numeric" })}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton label={picked.length > 1 ? `Add ${picked.length}` : "Add"} pendingLabel="Adding" />
          {fresh && result ? (
            <p role="status" className={`text-sm ${result.ok ? "text-moss" : "text-red-800"}`}>
              {result.message} {result.ok && result.id ? <Link href={`/dashboard/studio/${result.id}`} className="underline">Open it</Link> : null}
            </p>
          ) : null}
        </div>
      </form>
    </dialog>
  );
}
