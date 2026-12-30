"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { HR_SIGNATURE, HR_SIGNER, hrEmailHtml, unfilledGap } from "@/lib/email-brand";
import { unstable_rethrow } from "next/navigation";
import { sendReply, type ReplyState } from "@/lib/mail-actions";

/** Keeps the draft on screen when the request itself fails, for example after a site update. */
async function trySend(previous: ReplyState, form: FormData): Promise<ReplyState> {
  try {
    return await sendReply(previous, form);
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "Could not confirm the send. Copy your text, reload the page and check above whether it went out.", at: Date.now() };
  }
}

export type ReplyTemplate = { label: string; subject: string; body: string; /** The stage this email tells an applicant about. */ tells?: string };

/** Writes and sends an email from the dashboard. The draft stays put when a send fails. */
export function ReplyBox({
  kind,
  refId,
  to,
  from,
  connected,
  templates,
  suggested,
  branded = false
}: {
  kind: "inquiry" | "application";
  refId: string;
  to: string;
  from: string;
  connected: boolean;
  templates: ReplyTemplate[];
  /** Label of the template that fills the box. The first one when left out. */
  suggested?: string;
  /** Goes out as the designed HR email with the HR signature. */
  branded?: boolean;
}) {
  const start = templates.find((item) => item.label === suggested) || templates[0];
  const [subject, setSubject] = useState(start.subject);
  const [body, setBody] = useState(start.body);
  // Kept when the text is edited: it is still that email.
  const [tells, setTells] = useState(start.tells || "");
  const [preview, setPreview] = useState(false);
  const [messageId, setMessageId] = useState("");
  const [state, send, pending] = useActionState<ReplyState, FormData>(trySend, null);

  const sending = useRef(false);

  // One id per attempt: a resent request reuses it and is rejected, a retry after an answer gets a new one.
  useEffect(() => {
    sending.current = false;
    setMessageId(crypto.randomUUID());
  }, [state]);
  useEffect(() => {
    if (!state?.ok) return;
    setBody("");
    setPreview(false);
  }, [state]);

  // What the box was last filled with. Anything else is someone's own writing.
  const [filled, setFilled] = useState(start.body);
  const edited = Boolean(body.trim()) && body !== filled;
  const gap = unfilledGap(`${subject}\n${body}`);
  const chosen = templates.find((item) => item.body === body && item.subject === subject)?.label || "";

  function use(item: ReplyTemplate) {
    if (edited && !window.confirm("Replace what you have written with this template?")) return;
    setSubject(item.subject);
    setBody(item.body);
    setFilled(item.body);
    setTells(item.tells || "");
  }

  // Moving an applicant to another stage, or planning the interview, loads the fitting email, unless a draft is being written.
  const wanted = `${suggested}\n${start.body}`;
  const loaded = useRef(wanted);
  useEffect(() => {
    if (loaded.current === wanted) return;
    loaded.current = wanted;
    if (edited) return;
    setSubject(start.subject);
    setBody(start.body);
    setFilled(start.body);
    setTells(start.tells || "");
  }, [wanted, edited, start]);

  const input = "w-full border border-ink/15 bg-white px-3 py-1.5 text-sm";

  return (
    <form
      id="reply"
      className="scroll-mt-4 rounded-xl border border-ink/10 bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (sending.current || !connected || !messageId) return;
        sending.current = true;
        const form = new FormData(event.currentTarget);
        startTransition(() => send(form));
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="ref_id" value={refId} />
      <input type="hidden" name="message_id" value={messageId} />
      <input type="hidden" name="tells" value={tells} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs text-ink/55">
          To <span className="text-ink">{to}</span> · from {branded ? `${HR_SIGNER.name}, ${HR_SIGNER.title}` : from}
        </p>
        {branded ? (
          <select
            aria-label="Email template"
            className="max-w-full rounded-full border border-ink/15 bg-white px-3 py-1 text-xs"
            value={chosen}
            onChange={(event) => {
              const item = templates.find((option) => option.label === event.target.value);
              if (item) use(item);
            }}
          >
            <option value="" disabled>{body ? "Edited message" : "Choose a template"}</option>
            {templates.map((item) => <option key={item.label}>{item.label}</option>)}
          </select>
        ) : (
        <div className="flex flex-wrap gap-1.5">
          {templates.map((item) => (
            <button
              key={item.label}
              type="button"
              className="rounded-full border border-ink/15 px-2.5 py-1 text-xs hover:bg-ink/5"
              onClick={() => use(item)}
            >
              {item.label}
            </button>
          ))}
        </div>
        )}
      </div>
      <input className={`mt-2 ${input}`} name="subject" aria-label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required />
      <textarea
        className={`mt-2 ${input} leading-relaxed ${preview ? "hidden" : ""}`}
        name="body"
        aria-label="Message"
        rows={branded ? 14 : 7}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={10000}
        placeholder="Write your reply"
        required
      />
      {branded && preview ? (
        <iframe title="Email preview" sandbox="" srcDoc={hrEmailHtml(body)} className="mt-2 h-[560px] w-full rounded-lg border border-ink/15 bg-white" />
      ) : null}
      {gap ? <p className="mt-1.5 text-xs text-amber-900">Fill in {gap} before sending.</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending || !connected || !messageId || Boolean(gap)} className="rounded-full bg-ink px-4 py-1.5 text-sm text-paper disabled:opacity-50">
          {pending ? "Sending…" : branded ? "Send email" : "Send reply"}
        </button>
        {branded ? (
          <button type="button" onClick={() => setPreview(!preview)} disabled={!body.trim()} aria-pressed={preview} className="rounded-full border border-ink/15 px-3 py-1.5 text-xs hover:bg-ink/5 disabled:opacity-50">
            {preview ? "Edit" : "Preview"}
          </button>
        ) : null}
        <a
          className="rounded-full border border-ink/15 px-3 py-1.5 text-xs"
          href={`mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(branded ? `${body}\n\n${HR_SIGNATURE}` : body)}`}
        >
          Open in mail app
        </a>
        <p role="status" className={`text-xs ${state && !state.ok ? "text-red-800" : "text-moss"}`}>
          {!connected ? <span className="text-amber-900">Email is not connected, so sending from here is off.</span> : pending ? "" : state?.message}
        </p>
      </div>
    </form>
  );
}
