"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import type { BulkState } from "@/lib/bulk-actions";

type Action = (previous: BulkState, form: FormData) => Promise<BulkState>;
export type BulkButton = { do: string; label: string; /** Asked first. {n} becomes "3 posts". */ ask?: string; danger?: boolean };
export type BulkField = { name: string; label: string; type?: "text" | "datetime-local"; options?: { value: string; label: string }[] };

const boxesOf = (id: string) => Array.from(document.querySelectorAll<HTMLInputElement>(`input[name="pick"][form="${id}"]:not(:disabled)`));

/** Ticked rows are read from the page itself, so only what is on screen can ever be changed. */
function usePicked(id: string) {
  const [picked, setPicked] = useState({ count: 0, total: 0 });
  const read = useCallback(() => {
    const boxes = boxesOf(id);
    const next = { count: boxes.filter((box) => box.checked).length, total: boxes.length };
    setPicked((now) => (now.count === next.count && now.total === next.total ? now : next));
  }, [id]);
  // Every render: the list may have been filtered or refreshed.
  useEffect(read);
  useEffect(() => {
    // A form is reset just after its event, so look once that has happened.
    const later = () => setTimeout(read);
    document.addEventListener("change", read);
    document.addEventListener("reset", later);
    return () => {
      document.removeEventListener("change", read);
      document.removeEventListener("reset", later);
    };
  }, [read]);
  const setAll = useCallback((on: boolean) => {
    boxesOf(id).forEach((box) => (box.checked = on));
    document.dispatchEvent(new Event("change"));
  }, [id]);
  return { ...picked, setAll };
}

/** The checkbox in front of one row. */
export function Pick({ list, value, label }: { list: string; value: string; label: string }) {
  return (
    // The padding makes it easy to hit without opening the row.
    <label className="-m-2 flex shrink-0 cursor-pointer items-center self-start p-2">
      <input type="checkbox" name="pick" form={list} value={value} aria-label={`Select ${label}`} className="h-[18px] w-[18px] accent-moss" />
    </label>
  );
}

export function SelectAll({ list }: { list: string }) {
  const { count, total, setAll } = usePicked(list);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = count > 0 && count < total;
  }, [count, total]);
  return (
    <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink/70 ${total ? "" : "invisible"}`}>
      <input ref={box} type="checkbox" checked={total > 0 && count === total} onChange={(event) => setAll(event.target.checked)} className="pick-all h-[18px] w-[18px] accent-moss" />
      Select all {total}
    </label>
  );
}

/** Appears as soon as a row is ticked: how many, what can be done with them, and afterwards how it went. */
export function BulkBar({ list, one, many, action, buttons, fields = [] }: { list: string; one: string; many: string; action: Action; buttons: BulkButton[]; fields?: BulkField[] }) {
  const { count, setAll } = usePicked(list);
  const [state, run, pending] = useActionState(action, null);
  const [seen, setSeen] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const last = useRef<HTMLInputElement | null>(null);
  const items = `${count} ${count === 1 ? one : many}`;

  useEffect(() => {
    const click = (event: MouseEvent) => {
      const box = event.target as HTMLInputElement;
      if (!(box instanceof HTMLInputElement) || box.name !== "pick" || box.getAttribute("form") !== list) return;
      // Shift and click ticks everything in between.
      const boxes = boxesOf(list);
      const [from, to] = [last.current ? boxes.indexOf(last.current) : -1, boxes.indexOf(box)].sort((a, b) => a - b);
      if (event.shiftKey && from >= 0) {
        boxes.slice(from, to + 1).forEach((item) => (item.checked = box.checked));
        document.dispatchEvent(new Event("change"));
      }
      last.current = box;
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setAll(false);
    };
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", click);
      document.removeEventListener("keydown", key);
    };
  }, [list, setAll]);

  useEffect(() => {
    if (state) dialog.current?.close();
    if (!state?.ok) return;
    const timer = setTimeout(() => setSeen(state.at), 6000);
    return () => clearTimeout(timer);
  }, [state]);

  const result = !count && !pending && state && state.at !== seen ? state : null;
  const button = "min-h-11 whitespace-nowrap rounded-full px-4 text-sm disabled:opacity-50 lg:min-h-10";
  const place = "fixed inset-x-2 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mx-auto w-auto max-w-3xl rounded-2xl bg-ink p-2.5 text-paper shadow-xl lg:bottom-4 lg:left-[232px] lg:right-6";

  return (
    <>
      {count || pending ? <div aria-hidden className="h-28 lg:h-20" /> : null}
      <form id={list} action={run} aria-label={`Change selected ${many}`} className={count || pending ? place : "hidden"}>
        {/* Enter on a checkbox would press the first button of the form. This one does nothing. */}
        <button type="submit" disabled hidden />
        <div className="flex flex-wrap items-center gap-2">
          <p className="flex-1 pl-2 text-sm font-medium" role="status">{pending ? "Working…" : `${items} selected`}</p>
          <button type="button" disabled={pending} onClick={() => setAll(false)} className="min-h-11 rounded-full px-3 text-sm text-paper/75 hover:text-paper sm:order-last lg:min-h-10">Clear</button>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {fields.length ? (
              <button type="button" disabled={pending} onClick={() => dialog.current?.showModal()} className={`${button} bg-lime font-medium text-ink`}>Edit</button>
            ) : null}
            {buttons.map((item) => (
              <button
                key={item.do}
                type="submit"
                name="do"
                value={item.do}
                disabled={pending}
                onClick={(event) => {
                  if (item.ask && !window.confirm(item.ask.replaceAll("{n}", items))) event.preventDefault();
                }}
                className={`${button} ${item.danger ? "bg-red-700 text-white hover:bg-red-600" : "border border-white/25 hover:bg-white/10"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {fields.length ? (
          <dialog ref={dialog} aria-labelledby={`${list}-edit`} className="mx-auto mb-0 mt-auto w-full max-w-md rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink backdrop:bg-ink/50 sm:my-auto sm:rounded-2xl">
            <h2 id={`${list}-edit`} className="text-lg font-medium">Edit {items}</h2>
            <p className="mt-1 text-sm text-ink/60">Only what you fill in here changes.</p>
            <div className="mt-4 grid gap-3">
              {fields.map((field) => (
                <label key={field.name} className="text-sm">
                  {field.label}
                  {field.options ? (
                    <select name={field.name} defaultValue="" className="mt-1 min-h-11 w-full rounded-lg border border-ink/15 bg-white px-3">
                      <option value="">Leave as it is</option>
                      {field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  ) : (
                    <input name={field.name} type={field.type || "text"} placeholder="Leave as it is" maxLength={120} className="mt-1 min-h-11 w-full rounded-lg border border-ink/15 bg-white px-3" />
                  )}
                </label>
              ))}
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-full border border-ink/15 px-5 text-sm">Cancel</button>
              <button type="submit" name="do" value="edit" disabled={pending} className="min-h-11 flex-1 rounded-full bg-ink px-4 text-sm font-medium text-paper disabled:opacity-50">{pending ? "Saving…" : `Change ${items}`}</button>
            </div>
          </dialog>
        ) : null}
      </form>
      <div role="status" className={result ? `${place} flex items-center gap-3` : "sr-only"}>
        {result ? (
          <>
            <p className="min-w-0 flex-1 pl-2 text-sm"><span className={result.ok ? "text-lime" : "text-red-300"}>{result.ok ? "Done. " : "Check this. "}</span>{result.message}</p>
            <button type="button" onClick={() => setSeen(result.at)} className="min-h-10 rounded-full px-3 text-sm text-paper/75 hover:text-paper">Close</button>
          </>
        ) : null}
      </div>
    </>
  );
}

/** One of the same changes for a single row, with the answer shown under the button. */
export function RowAction({ action, pick, what, label, ask, className }: { action: Action; pick: string; what: string; label: string; ask: string; className: string }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run}>
      <input type="hidden" name="pick" value={pick} />
      <input type="hidden" name="do" value={what} />
      <button type="submit" disabled={pending} className={className} onClick={(event) => { if (!window.confirm(ask)) event.preventDefault(); }}>
        {pending ? "Working…" : label}
      </button>
      {state && !state.ok ? <p role="alert" className="px-3 pb-2 text-sm text-red-800">{state.message}</p> : null}
    </form>
  );
}
