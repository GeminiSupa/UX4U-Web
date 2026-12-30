"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AutoArea } from "@/components/AutoArea";
import type { Here } from "@/lib/studio/shared";

export type SaveState = "saved" | "waiting" | "failed" | "conflict";
export type SaveAnswer = { ok: boolean; value?: string; error?: string; retry?: boolean; conflict?: { value: string; by: string } };

type Live = {
  /** Sends one box to the server. It is only written when the box still holds `base`. */
  save: (box: { field: string; scene?: string; base: string; value: string }) => Promise<SaveAnswer>;
  /** Tells the page how a box is doing. `flush` saves what is still waiting. */
  report: (key: string, state: SaveState | null, flush?: () => Promise<boolean>) => void;
  setAt: (key: string) => void;
  here: Here[];
  readOnly: boolean;
  /** When the look at the server that brought the current values began. */
  asOf: number;
};

export const LiveContext = createContext<Live | null>(null);
const PAUSE = 700;

/**
 * A text box that saves itself while two people work on the same piece.
 * Text from the other person appears by itself unless this box has unsaved words. If both changed it, the writer chooses.
 */
export function LiveBox({
  field, scene, value: server, label, placeholder, rows = 1, className = "", oneLine = false, link = false, words = false, maxLength = 20000
}: {
  field: string;
  scene?: string;
  value: string;
  label: string;
  placeholder?: string;
  rows?: number;
  className?: string;
  oneLine?: boolean;
  /** Marks the box where writing starts in a storyboard row. */
  words?: boolean;
  /** Links are saved when the person leaves the box, not at every letter. */
  link?: boolean;
  maxLength?: number;
}) {
  const live = useContext(LiveContext)!;
  const { save, report: tell } = live;
  const key = scene ? `${scene}:${field}` : field;
  const alive = useRef(true);
  // A box that is gone, such as a deleted row, must not leave its state behind.
  const report = useCallback((name: string, state: SaveState | null, again?: () => Promise<boolean>) => {
    if (alive.current) tell(name, state, again);
  }, [tell]);
  const [value, setValue] = useState(server);
  const [clash, setClash] = useState<{ value: string; by: string } | null>(null);
  const [problem, setProblem] = useState("");
  const now = useRef(server);
  const base = useRef(server);
  const sending = useRef<Promise<boolean> | null>(null);
  const savedAt = useRef(0);
  const stuck = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (sending.current) await sending.current;
    if (stuck.current) return false;
    if (now.current === base.current) return true;
    const text = now.current;
    const send = (async () => {
      let answer: SaveAnswer;
      try {
        answer = await save({ field, scene, base: base.current, value: text });
      } catch {
        answer = { ok: false, retry: true };
      }
      savedAt.current = performance.now();
      if (answer.ok) {
        const kept = answer.value ?? text;
        base.current = kept;
        // The server tidies links. Words typed in the meantime stay.
        if (now.current === text && kept !== text) {
          now.current = kept;
          setValue(kept);
        }
        setProblem("");
        report(key, now.current === base.current ? "saved" : "waiting", flush);
        return true;
      }
      if (answer.conflict) {
        stuck.current = true;
        setClash(answer.conflict);
        report(key, "conflict", flush);
        return false;
      }
      report(key, "failed", flush);
      if (answer.retry) timer.current = setTimeout(flush, 4000);
      else setProblem(answer.error || "Not saved.");
      return false;
    })();
    sending.current = send;
    const ok = await send;
    sending.current = null;
    if (ok && now.current !== base.current) return flush();
    return ok;
  }, [field, scene, key, save, report]);

  // News from the server. Unsaved words, a save on its way, and answers older than the last save are left alone.
  useEffect(() => {
    if (sending.current || stuck.current || now.current !== base.current || live.asOf < savedAt.current) return;
    if (server === base.current) return;
    base.current = server;
    now.current = server;
    setValue(server);
  }, [server, live.asOf]);

  // Leaving the page or removing the row: send what is left.
  useEffect(() => {
    alive.current = true;
    const leave = () => void flush();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      report(key, null);
      alive.current = false;
      leave();
    };
  }, [flush, key, report]);

  function change(next: string) {
    const text = oneLine ? next.replace(/\s*\n\s*/g, " ") : next;
    now.current = text;
    setValue(text);
    setProblem("");
    if (stuck.current) return;
    report(key, text === base.current ? "saved" : "waiting", flush);
    clearTimeout(timer.current);
    if (!link) timer.current = setTimeout(flush, PAUSE);
  }

  function settle(keepMine: boolean) {
    if (!clash) return;
    base.current = clash.value;
    if (!keepMine) {
      now.current = clash.value;
      setValue(clash.value);
    }
    stuck.current = false;
    setClash(null);
    report(key, keepMine ? "waiting" : "saved", flush);
    if (keepMine) void flush();
  }

  const others = live.here.filter((person) => person.at === key);

  return (
    <div className="relative min-w-0">
      {others.length ? (
        <span className="absolute -top-2.5 right-2 z-10 rounded-full bg-[#7a52c7] px-2 py-0.5 text-[11px] text-[#fff]">{others.map((person) => person.name.split(" ")[0]).join(", ")} is here</span>
      ) : null}
      <AutoArea
        value={value}
        rows={rows}
        dir="auto"
        data-words={words || undefined}
        aria-label={label}
        placeholder={live.readOnly ? "Nothing written" : placeholder}
        readOnly={live.readOnly}
        maxLength={maxLength}
        inputMode={link ? "url" : undefined}
        spellCheck={!link}
        onChange={(event) => change(event.target.value)}
        onFocus={() => live.setAt(key)}
        onBlur={() => {
          live.setAt("");
          void flush();
        }}
        onKeyDown={(event) => {
          if (oneLine && event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className={`rounded-lg border px-3 py-2 leading-relaxed placeholder:text-ink/45 ${others.length ? "!border-[#7a52c7]" : ""} ${live.readOnly ? "border-transparent" : "border-ink/10 hover:border-ink/25 focus:border-moss"} ${className}`}
      />
      {problem ? <p role="alert" className="mt-1 text-xs text-red-800">{problem}</p> : null}
      {clash ? (
        <div role="alert" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm">
          <p className="font-medium">{clash.by || "Someone"} changed this while you were writing. Which text should stay?</p>
          <p dir="auto" className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded border border-ink/10 bg-white px-3 py-2">{clash.value || "(empty)"}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => settle(true)} className="rounded-full bg-ink px-4 py-1.5 text-paper">Keep mine</button>
            <button type="button" onClick={() => settle(false)} className="rounded-full border border-ink/20 bg-white px-4 py-1.5">Use theirs</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
