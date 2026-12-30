"use client";

import { useState } from "react";
import { noteColor, type Note } from "@/lib/studio/shared";
import { shortTime } from "@/lib/time";

export type NoteChange = (input: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;

/** Sticky notes on one section or one shot. Coloured by person, ticked off when done. */
export function Notes({ spot, notes, me, manage, change, open: startOpen = false }: { spot: string; notes: Note[]; me: string; manage: boolean; change: NoteChange; open?: boolean }) {
  const [writing, setWriting] = useState(startOpen);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showDone, setShowDone] = useState(false);
  const open = notes.filter((note) => !note.done_at);
  const done = notes.filter((note) => note.done_at);

  async function run(input: Record<string, unknown>) {
    setBusy(true);
    const answer = await change(input);
    setBusy(false);
    setError(answer.ok ? "" : answer.error || "That could not be saved.");
    return answer.ok;
  }

  async function add() {
    if (!body.trim() || busy) return;
    if (await run({ op: "note-add", spot, body })) {
      setBody("");
      setWriting(false);
    }
  }

  return (
    <div>
      {open.length || (showDone && done.length) ? (
        <ul className="mt-3 flex flex-wrap gap-3">
          {[...open, ...(showDone ? done : [])].map((note) => (
            <li
              key={note.id}
              className={`flex w-full min-w-0 flex-col rounded-sm p-3 text-sm shadow-[0_6px_14px_-8px_rgba(11,18,16,0.45)] sm:w-60 ${note.done_at ? "opacity-60" : ""}`}
              style={{ background: noteColor(note.user_id || note.user_name) }}
            >
              <p className="text-xs text-ink/70"><span className="font-medium text-ink">{note.user_name}</span> · {shortTime(note.created_at)}</p>
              <p dir="auto" className={`mt-1 flex-1 whitespace-pre-wrap break-words ${note.done_at ? "line-through" : ""}`}>{note.body}</p>
              <div className="mt-2 flex items-center justify-between text-xs">
                <button type="button" disabled={busy} onClick={() => run({ op: "note-done", note: note.id, done: !note.done_at })} className="rounded-full bg-white/70 px-3 py-1 font-medium hover:bg-white">
                  {note.done_at ? "Open again" : "✓ Done"}
                </button>
                {manage || note.user_id === me ? (
                  <button type="button" disabled={busy} onClick={() => window.confirm("Delete this note?") && run({ op: "note-del", note: note.id })} className="px-1 py-1 text-ink/65 hover:text-red-800">Delete</button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {writing ? (
        <form
          className="mt-3 max-w-md"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <textarea
            autoFocus
            dir="auto"
            rows={2}
            value={body}
            maxLength={2000}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void add();
              if (event.key === "Escape" && !body) setWriting(false);
            }}
            aria-label="Note"
            placeholder="Not like this, like this… @name tells someone"
            className="w-full rounded-sm border border-ink/15 px-3 py-2 text-sm"
            style={{ background: noteColor(me) }}
          />
          <div className="mt-1.5 flex gap-2 text-sm">
            <button type="submit" disabled={busy || !body.trim()} className="rounded-full bg-ink px-4 py-1.5 text-paper disabled:opacity-40">{busy ? "Saving" : "Stick it"}</button>
            <button type="button" onClick={() => { setWriting(false); setBody(""); }} className="rounded-full px-3 py-1.5 text-ink/70">Cancel</button>
          </div>
        </form>
      ) : (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <button type="button" onClick={() => setWriting(true)} className="py-1 text-ink/65 hover:text-ink">+ Sticky note</button>
          {done.length ? <button type="button" onClick={() => setShowDone(!showDone)} className="py-1 text-ink/65 hover:text-ink">{showDone ? "Hide" : "Show"} {done.length} done</button> : null}
        </div>
      )}
      {error ? <p role="alert" className="mt-1 text-xs text-red-800">{error}</p> : null}
    </div>
  );
}
