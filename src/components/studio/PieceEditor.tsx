"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveBox, LiveContext, type SaveAnswer, type SaveState } from "@/components/studio/LiveBox";
import { Notes } from "@/components/studio/Notes";
import { PostingKit } from "@/components/studio/PostingKit";
import {
  dayLabel, fileProblem, kindOf, KINDS, missingParts, nameOf, playerFor, PLATFORMS, seconds, sectionsFor, sizeLabel, STAGES, stageOf,
  type Brand, type Kind, type PieceState, type Platform, type Scene, type Section, type Stage
} from "@/lib/studio/shared";
import { shortTime } from "@/lib/time";
import { colorOf } from "@/lib/workspace-shared";

const EVERY = 4000;
const TINTS: Record<Section["field"], [string, string]> = {
  idea: ["#fdf3d3", "#d9a514"],
  hook: ["#fde8e2", "#cf4f2e"],
  outline: ["#efe7fb", "#7a52c7"],
  scenes: ["#e4effb", "#2f7fd0"],
  script: ["#e2f3e8", "#0f7a56"],
  caption: ["#fbe6ee", "#c8436e"],
  hashtags: ["#ecefee", "#56646e"]
};
const EVENTS: Record<string, string> = { created: "added this", submitted: "sent it for review", approved: "approved it", returned: "sent it back", reopened: "reopened it", posted: "marked it as posted" };
type Answer = { ok: boolean; error?: string; gone?: boolean; retry?: boolean } & Record<string, unknown>;

/** One piece of content, open for two or more people at once. */
export function PieceEditor({ start, brands, people, me, manage, setup }: {
  start: PieceState;
  brands: Brand[];
  people: { id: string; name: string }[];
  me: string;
  manage: boolean;
  /** Signed in with the setup password: can look, not change. */
  setup: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState(start);
  const [asOf, setAsOf] = useState(0);
  const [boxes, setBoxes] = useState<Record<string, SaveState>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [offline, setOffline] = useState(false);
  const [gone, setGone] = useState(false);
  const [playAt, setPlayAt] = useState<number | null>(null);
  const [returning, setReturning] = useState(false);
  const [returnNote, setReturnNote] = useState("");
  const [uploading, setUploading] = useState(0);
  const at = useRef("");
  const flushers = useRef(new Map<string, () => Promise<boolean>>());
  const latest = useRef(0);
  const { item, scenes, notes, files, events, here } = state;
  const brand = brands.find((one) => one.id === item.brand_id);
  const stage = stageOf(item.stage);
  const approved = item.stage === "ready" || item.stage === "posted";
  const readOnly = setup || gone || (approved && !manage);
  const mine = item.assignee_id === me;

  const send = useCallback(async (input: Record<string, unknown>): Promise<Answer> => {
    const response = await fetch(`/api/studio/${start.item.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      // Lets the last words arrive when the page is closed. Browsers allow this for small requests only.
      keepalive: input.op === "save" && String(input.value).length < 15000
    });
    const answer = (await response.json()) as Answer;
    if (response.status === 401) setMessage(answer.error || "");
    return answer;
  }, [start.item.id]);

  const sync = useCallback(async () => {
    const began = performance.now();
    try {
      const answer = await send({ op: "sync", at: at.current });
      setOffline(false);
      if (answer.gone) setGone(true);
      if (!answer.ok || began < latest.current) return;
      latest.current = began;
      setState(answer.state as PieceState);
      setAsOf(began);
    } catch {
      setOffline(true);
    }
  }, [send]);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void sync();
    };
    look();
    const timer = window.setInterval(look, EVERY);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [sync]);

  const report = useCallback((key: string, next: SaveState | null, flush?: () => Promise<boolean>) => {
    if (flush) flushers.current.set(key, flush);
    if (next === null) flushers.current.delete(key);
    setBoxes((now) => {
      if (next === null) {
        const { [key]: _gone, ...rest } = now;
        return rest;
      }
      return now[key] === next ? now : { ...now, [key]: next };
    });
  }, []);

  const save = useCallback(async (box: { field: string; scene?: string; base: string; value: string }) => (await send({ op: "save", ...box })) as SaveAnswer, [send]);
  const setAt = useCallback((key: string) => { at.current = key; }, []);
  const live = useMemo(() => ({ save, report, setAt, here, readOnly, asOf }), [save, report, setAt, here, readOnly, asOf]);

  const states = Object.values(boxes);
  const unsaved = states.some((one) => one !== "saved");
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  /** Saves every box first, then makes the change and shows the result. */
  const change = useCallback(async (input: Record<string, unknown>): Promise<Answer> => {
    setBusy(String(input.op));
    try {
      if (input.op === "stage" || input.op === "delete") {
        const all = await Promise.all([...flushers.current.values()].map((flush) => flush()));
        if (input.op === "stage" && all.includes(false)) return { ok: false, error: "Some text is not saved yet. Look for a box with a message, then try again." };
      }
      const answer = await send(input);
      if (answer.gone) setGone(true);
      await sync();
      return answer;
    } catch {
      return { ok: false, error: "No connection. Try again." };
    } finally {
      setBusy("");
    }
  }, [send, sync]);

  async function act(input: Record<string, unknown>, done = "") {
    const answer = await change(input);
    setMessage(answer.ok ? done : answer.error || "That could not be saved.");
    return answer.ok;
  }

  const move = (to: Stage, done: string, more: Record<string, unknown> = {}) => act({ op: "stage", from: item.stage, to, ...more }, done);

  async function upload(list: File[]) {
    setMessage("");
    for (const file of list) {
      const problem = fileProblem(file.type, file.size);
      if (problem) {
        setMessage(`${file.name}: ${problem}`);
        continue;
      }
      setUploading((count) => count + 1);
      try {
        const sign = await send({ op: "file-sign", type: file.type, size: file.size });
        if (!sign.ok) throw new Error(sign.error);
        // Straight to storage, because the web server refuses files over about 4.5 MB.
        const body = new FormData();
        body.append("cacheControl", "3600");
        body.append("", file);
        const stored = await fetch(String(sign.url), { method: "PUT", headers: { "x-upsert": "false" }, body });
        if (!stored.ok) throw new Error("The upload did not finish. Try again.");
        const added = await send({ op: "file-add", path: sign.path, name: file.name });
        if (!added.ok) throw new Error(added.error);
      } catch (error) {
        setMessage(`${file.name}: ${error instanceof Error && error.message ? error.message : "The upload did not finish. Try again."}`);
      } finally {
        setUploading((count) => count - 1);
      }
    }
    await sync();
  }

  const sections = sectionsFor(item.kind, item, scenes.length);
  const spots = new Set<string>([...sections.map((section) => section.field), ...scenes.map((scene) => scene.id)]);
  // Notes about the whole piece, and notes whose shot or section is no longer there.
  const loose = notes.filter((note) => !spots.has(note.spot));
  const openNotes = notes.filter((note) => !note.done_at).length;
  const missing = missingParts(item, scenes);
  const player = playerFor(item.reference_url);
  const noteTools = { me, manage, change };

  const saving = gone ? "Deleted" : offline || states.includes("failed") ? "Not saved. Trying again…" : states.includes("conflict") ? "Choose a text below" : unsaved ? "Saving…" : "All saved";

  return (
    <LiveContext.Provider value={live}>
      <div
        onPaste={(event) => {
          const pasted = [...event.clipboardData.files];
          if (!pasted.length || readOnly) return;
          event.preventDefault();
          void upload(pasted);
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
          <Link href={`/dashboard/studio?brand=${item.brand_id}`} className="py-1 text-ink/65 hover:text-ink">← {brand?.name || "Content studio"}</Link>
          <div className="flex items-center gap-3">
            {here.length ? (
              <span className="flex items-center gap-1.5 text-ink/70">
                <span className="flex -space-x-1.5" aria-hidden>
                  {here.map((person) => <span key={person.id} className="grid h-6 w-6 place-items-center rounded-full border-2 border-[#f6f4ef] bg-[#7a52c7] text-[10px] text-[#fff]">{person.name.slice(0, 1).toUpperCase()}</span>)}
                </span>
                {here.map((person) => person.name.split(" ")[0]).join(", ")} {here.length === 1 ? "is" : "are"} here too
              </span>
            ) : null}
            <span role="status" className={saving === "All saved" ? "text-moss" : saving === "Saving…" ? "text-ink/65" : "font-medium text-red-800"}>{saving}</span>
          </div>
        </div>

        <div className="mt-2 flex items-start gap-3">
          <span className="mt-2 rounded-md px-2 py-1 text-xs font-medium" style={{ background: kindOf(item.kind).tint }}>{kindOf(item.kind).label}</span>
          <div className="min-w-0 flex-1">
            <h1 className="sr-only">{nameOf(item)}</h1>
            <LiveBox field="title" value={item.title} label="Name of this piece" placeholder="Name this piece" oneLine maxLength={200} className="!border-transparent !px-1 !py-0.5 font-serif text-2xl hover:!border-ink/15 focus:!border-moss" />
          </div>
        </div>

        <ol className="mt-3 flex flex-wrap gap-1.5 text-xs" aria-label="Stage">
          {STAGES.map((one, index) => {
            const now = STAGES.findIndex((other) => other.id === item.stage);
            return (
              <li key={one.id} aria-current={index === now ? "step" : undefined} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 ${index === now ? "font-medium" : "text-ink/60"}`} style={{ background: index <= now ? one.tint : "transparent" }}>
                <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full text-[10px]" style={{ background: index <= now ? one.dot : "rgba(11,18,16,.12)", color: "#fff" }}>{index < now ? "✓" : ""}</span>
                {one.one}
              </li>
            );
          })}
        </ol>

        {/* The one thing to do next */}
        <section className="mt-3 rounded-2xl border border-ink/10 bg-white p-4" aria-label="Next step">
          {gone ? (
            <p className="text-sm">This piece was deleted. Copy any text you still need, then <Link href="/dashboard/studio" className="text-moss underline">go back to the board</Link>.</p>
          ) : item.stage === "idea" || item.stage === "writing" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="min-w-0 flex-1 basis-64 text-sm">
                {item.returned ? <strong className="font-medium text-red-800">Sent back. </strong> : null}
                {item.returned && openNotes ? `${openNotes} note${openNotes === 1 ? "" : "s"} to work through. Tick each one off, then send it again.` : missing.length ? <>Still empty: {missing.join(", ")}.</> : "Everything is filled in."}
              </p>
              {!setup ? <button type="button" disabled={Boolean(busy)} onClick={() => move("review", "Sent for review. Your part is done.")} className="rounded-full bg-lime px-5 py-2 text-sm font-medium disabled:opacity-50">{item.returned ? "Send again" : "Send for review"}</button> : null}
            </div>
          ) : item.stage === "review" ? (
            <div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="min-w-0 flex-1 basis-64 text-sm">
                  {item.submitted_at ? `Sent ${shortTime(item.submitted_at)}. ` : ""}{manage ? "Stick notes where something should change, then decide." : "Waiting for a manager. You can still fix small things."}
                  {missing.length ? <span className="text-amber-900"> Still empty: {missing.join(", ")}.</span> : null}
                </p>
                {manage && !setup ? (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={Boolean(busy)} onClick={() => (openNotes ? move("writing", "Sent back to the writer.") : setReturning(true))} className="rounded-full border border-red-300 px-4 py-2 text-sm text-red-800 disabled:opacity-50">Send back{openNotes ? ` with ${openNotes} note${openNotes === 1 ? "" : "s"}` : ""}</button>
                    <button type="button" disabled={Boolean(busy)} onClick={() => move("ready", "Approved. The words are locked for the writer.")} className="rounded-full bg-moss px-5 py-2 text-sm text-white disabled:opacity-50">✓ Approve</button>
                  </div>
                ) : !setup ? (
                  <button type="button" disabled={Boolean(busy)} onClick={() => move("writing", "Back in writing.")} className="rounded-full border border-ink/20 px-4 py-2 text-sm disabled:opacity-50">Take it back</button>
                ) : null}
              </div>
              {returning && !openNotes ? (
                <form
                  className="mt-3 flex flex-wrap items-end gap-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (await move("writing", "Sent back to the writer.", { note: returnNote })) {
                      setReturning(false);
                      setReturnNote("");
                    }
                  }}
                >
                  <label className="min-w-0 flex-1 basis-64 text-sm">What should change?<textarea autoFocus required dir="auto" rows={2} maxLength={2000} value={returnNote} onChange={(event) => setReturnNote(event.target.value)} className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2" /></label>
                  <button type="submit" disabled={Boolean(busy)} className="rounded-full bg-ink px-4 py-2 text-sm text-paper disabled:opacity-50">Send back</button>
                </form>
              ) : null}
            </div>
          ) : (
            <PostingKit item={item} brand={brand} canPost={!setup && (manage || mine)} busy={Boolean(busy)} act={act} />
          )}
          {approved && !gone ? (
            <p className="mt-3 border-t border-ink/10 pt-3 text-xs text-ink/65">
              Approved{item.approved_by_name ? ` by ${item.approved_by_name}` : ""}{item.approved_at ? `, ${shortTime(item.approved_at)}` : ""}.{" "}
              {manage && !setup ? <button type="button" onClick={() => move("writing", "Open for writing again.")} className="underline">Reopen for writing</button> : "The words are locked. Ask a manager to reopen it."}
            </p>
          ) : null}
          {message ? <p role="status" className="mt-2 text-sm font-medium">{message}</p> : null}
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="order-2 min-w-0 space-y-4 lg:order-none">
            {sections.map((section) => (
              <section key={section.field} aria-label={section.label} className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
                <header className="flex flex-wrap items-baseline gap-x-3 px-4 py-2" style={{ background: TINTS[section.field][0] }}>
                  <h2 className="flex items-center gap-2 text-sm font-medium">
                    <span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: TINTS[section.field][1] }} />
                    {section.label}
                  </h2>
                  {section.field !== "hashtags" ? <p className="text-xs text-ink/65">{section.help}</p> : null}
                </header>
                <div className="p-3 sm:p-4">
                  {section.field === "scenes" ? (
                    <Storyboard kind={item.kind} scenes={scenes} readOnly={readOnly} seek={player?.seek ? setPlayAt : undefined} act={act} busy={Boolean(busy)} notes={notes} noteTools={noteTools} />
                  ) : (
                    <LiveBox field={section.field} value={item[section.field]} label={section.label} placeholder={section.field === "hashtags" ? section.help : "Write here"} rows={section.rows} className={section.field === "hook" ? "text-lg font-medium" : "text-sm"} />
                  )}
                  {!setup ? <Notes spot={section.field} notes={notes.filter((note) => note.spot === section.field)} {...noteTools} /> : null}
                </div>
              </section>
            ))}
          </div>

          <aside className="contents lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1 lg:block lg:max-h-[calc(100vh-2rem)] lg:space-y-4 lg:self-start lg:overflow-y-auto lg:[scrollbar-width:thin]">
            <section aria-label="Sample video" className="order-1 rounded-2xl border border-ink/10 bg-white p-3">
              <h2 className="mb-2 px-1 text-sm font-medium">Sample to follow</h2>
              {player ? (
                <iframe
                  key={`${player.src}-${playAt}`}
                  src={`${player.src}${player.seek && playAt !== null ? `?start=${playAt}&autoplay=1` : ""}`}
                  title="Sample video"
                  loading="lazy"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className={`mb-2 w-full rounded-lg bg-ink/5 ${player.tall ? "mx-auto h-[420px] max-w-[280px]" : "aspect-video"}`}
                />
              ) : null}
              <LiveBox field="reference_url" value={item.reference_url} label="Sample link" placeholder="Paste a YouTube, TikTok or Instagram link" link oneLine maxLength={1000} className="break-all text-xs" />
              {item.reference_url ? (
                <p className="mt-1.5 px-1 text-xs text-ink/65">
                  <a href={item.reference_url} target="_blank" rel="noreferrer noopener" className="text-moss underline">Open it</a>
                  {!player ? ". To play it here, open it and copy the full address." : null}
                </p>
              ) : null}
            </section>

            <div className="order-3 space-y-4">
              <Details state={state} brands={brands} people={people} me={me} manage={manage} locked={readOnly} disabled={setup || gone} act={act} />

              <section aria-label="Files" className="rounded-2xl border border-ink/10 bg-white p-4">
                <h2 className="text-sm font-medium">Files and visuals</h2>
                <ul className="mt-2 space-y-2">
                  {files.map((file) => (
                    <li key={file.id} className="flex items-center gap-2.5 text-sm">
                      <a href={`/api/studio/file/${file.id}`} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-2.5 hover:text-moss">
                        {file.type.startsWith("image/") ? <img src={`/api/studio/file/${file.id}`} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-md object-cover" /> : <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-[#fde8e2] text-[10px] font-semibold text-[#a53a1f]">PDF</span>}
                        <span className="min-w-0"><span className="block truncate">{file.name}</span><span className="block text-xs text-ink/60">{sizeLabel(file.size)} · {file.user_name}</span></span>
                      </a>
                      {!setup && (manage || file.user_id === me) ? <button type="button" aria-label={`Delete ${file.name}`} onClick={() => window.confirm(`Delete "${file.name}"?`) && act({ op: "file-del", file: file.id })} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink/55 hover:bg-red-50 hover:text-red-800">✕</button> : null}
                    </li>
                  ))}
                </ul>
                {!setup && !gone ? (
                  <label className="mt-2 flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-ink/25 px-3 py-3 text-center text-xs text-ink/70 focus-within:border-moss hover:border-ink/50">
                    {uploading ? `Uploading ${uploading}…` : "Add a PDF or picture, or paste one anywhere on this page"}
                    <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => { void upload([...(event.target.files || [])]); event.target.value = ""; }} />
                  </label>
                ) : null}
                <p className="mt-3 text-xs text-ink/65">Google Drive link for the finished video or designs</p>
                <LiveBox field="visuals_url" value={item.visuals_url} label="Google Drive link" placeholder="https://drive.google.com/…" link oneLine maxLength={1000} className="mt-1 break-all text-xs" />
                <p className="mt-1.5 flex gap-4 px-1 text-xs">
                  {item.visuals_url ? <a href={item.visuals_url} target="_blank" rel="noreferrer noopener" className="text-moss underline">Open it</a> : null}
                  {brand?.drive_url ? <a href={brand.drive_url} target="_blank" rel="noreferrer noopener" className="text-moss underline">{brand.name} folder</a> : null}
                </p>
              </section>

              {!setup ? (
                <section aria-label="Notes on the whole piece" className="rounded-2xl border border-ink/10 bg-white p-4">
                  <h2 className="text-sm font-medium">Notes on the whole piece</h2>
                  <Notes spot="" notes={loose} {...noteTools} />
                </section>
              ) : null}

              {brand?.voice ? (
                <details className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
                  <summary className="cursor-pointer font-medium">How {brand.name} talks</summary>
                  <p dir="auto" className="mt-2 whitespace-pre-line text-ink/75">{brand.voice}</p>
                </details>
              ) : null}

              <details className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
                <summary className="cursor-pointer font-medium">History</summary>
                <ol className="mt-2 space-y-1.5 text-xs text-ink/70">
                  {events.map((event) => <li key={event.id}><span className="font-medium text-ink">{event.user_name || "Someone"}</span> {EVENTS[event.kind] || event.kind} · {shortTime(event.created_at)}</li>)}
                </ol>
                {!setup && !gone && (manage || (item.created_by === me && !approved && item.stage !== "review")) ? (
                  <button
                    type="button"
                    className="mt-3 text-xs text-red-800 hover:underline"
                    onClick={async () => {
                      if (window.confirm(`Delete "${nameOf(item)}" with its notes and files? This cannot be undone.`) && (await act({ op: "delete" }))) router.push(`/dashboard/studio?brand=${item.brand_id}`);
                    }}
                  >
                    Delete this piece
                  </button>
                ) : null}
              </details>
            </div>
          </aside>
        </div>
        <p className="sr-only">{stage.label}</p>
      </div>
    </LiveContext.Provider>
  );
}

function Storyboard({ kind, scenes, readOnly, seek, act, busy, notes, noteTools }: {
  kind: Kind;
  scenes: Scene[];
  readOnly: boolean;
  seek?: (at: number) => void;
  act: (input: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
  notes: PieceState["notes"];
  noteTools: { me: string; manage: boolean; change: (input: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }> };
}) {
  const slides = kind === "carousel";
  const one = slides ? "slide" : "shot";
  const box = useRef<HTMLDivElement>(null);
  async function add() {
    if (!(await act({ op: "scene-add" }))) return;
    // Straight into the new row, so writing goes on without the mouse.
    setTimeout(() => [...(box.current?.querySelectorAll<HTMLTextAreaElement>("textarea[data-words]") || [])].pop()?.focus(), 50);
  }
  return (
    <div ref={box}>
      <ol className="space-y-3">
        {scenes.map((scene, index) => {
          const second = seek ? seconds(scene.at) : null;
          return (
            <li key={scene.id} className="rounded-xl border border-ink/10 bg-[#f7fafd] p-2.5">
              <div className="mb-2 flex items-center gap-2 text-xs text-ink/70">
                <span className="shrink-0 font-medium text-ink">{slides ? "Slide" : "Shot"} {index + 1}</span>
                {!slides ? <div className="w-[7rem] shrink-0"><LiveBox field="at" scene={scene.id} value={scene.at} label={`Time of shot ${index + 1}`} placeholder="0:00 - 0:03" oneLine maxLength={20} className="!py-1 bg-white !px-2 text-xs" /></div> : null}
                {second !== null ? <button type="button" onClick={() => seek!(second)} aria-label={`Play the sample from shot ${index + 1}`} className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[#1f5fa0] ring-1 ring-ink/10 hover:ring-ink/30">▶<span className="hidden sm:inline"> Play from here</span></button> : null}
                {!readOnly ? (
                  <span className="ml-auto flex">
                    <button type="button" disabled={busy || index === 0} onClick={() => act({ op: "scene-move", scene: scene.id, up: true })} aria-label={`Move ${one} ${index + 1} up`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30">↑</button>
                    <button type="button" disabled={busy || index === scenes.length - 1} onClick={() => act({ op: "scene-move", scene: scene.id })} aria-label={`Move ${one} ${index + 1} down`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30">↓</button>
                    <button type="button" disabled={busy} onClick={() => (!(scene.words + scene.visual).trim() || window.confirm(`Delete ${one} ${index + 1} and its words?`)) && act({ op: "scene-del", scene: scene.id })} aria-label={`Delete ${one} ${index + 1}`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-red-50 hover:text-red-800">✕</button>
                  </span>
                ) : null}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <LiveBox field="words" words scene={scene.id} value={scene.words} label={`Words, ${one} ${index + 1}`} placeholder={slides ? "Words on this slide" : "What is said or written on screen"} rows={2} className="bg-white text-sm" />
                <LiveBox field="visual" scene={scene.id} value={scene.visual} label={`Picture, ${one} ${index + 1}`} placeholder={slides ? "Picture or design" : "What we see"} rows={2} className="bg-white text-sm" />
              </div>
              <Notes spot={scene.id} notes={notes.filter((note) => note.spot === scene.id)} {...noteTools} />
            </li>
          );
        })}
      </ol>
      {!scenes.length ? <p className="text-sm text-ink/65">{slides ? "Add the first slide." : "Play the sample, then add a shot for each moment: what is said and what we see."}</p> : null}
      {!readOnly ? <button type="button" disabled={busy} onClick={add} className="mt-3 rounded-full border border-ink/20 px-4 py-1.5 text-sm hover:border-ink/40 disabled:opacity-50">+ Add {one}</button> : null}
    </div>
  );
}

function Details({ state: { item }, brands, people, me, manage, locked, disabled, act }: {
  state: PieceState;
  brands: Brand[];
  people: { id: string; name: string }[];
  me: string;
  manage: boolean;
  locked: boolean;
  disabled: boolean;
  act: (input: Record<string, unknown>) => Promise<boolean>;
}) {
  const box = "mt-1 w-full rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm disabled:bg-ink/[0.03] disabled:text-ink/70";
  const set = (change: Record<string, unknown>) => void act({ op: "details", ...change });
  // Someone who has since lost access still shows as the writer.
  const list = item.assignee_id && !people.some((person) => person.id === item.assignee_id) ? [...people, { id: item.assignee_id, name: item.assignee_name }] : people;
  return (
    <section aria-label="Details" className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
      <h2 className="font-medium">Details</h2>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="col-span-2">
          Writer
          {!manage && !item.assignee_id && !disabled ? (
            <button type="button" onClick={() => set({ assignee_id: me })} className="mt-1 block w-full rounded-lg border border-ink/20 px-3 py-1.5 text-left">Nobody yet. I will write it</button>
          ) : (
            <select className={box} disabled={disabled || !manage} value={item.assignee_id || ""} onChange={(event) => set({ assignee_id: event.target.value })}>
              <option value="">Nobody yet</option>
              {list.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          )}
        </label>
        <label>
          Due
          {/* Keyed, so a date set by someone else shows, while a half-typed one is left alone. */}
          <input key={item.due_on || "none"} type="date" className={box} disabled={disabled || (!manage && Boolean(item.due_on))} defaultValue={item.due_on || ""} onBlur={(event) => event.target.value !== (item.due_on || "") && set({ due_on: event.target.value })} />
        </label>
        <label>
          Type
          <select className={box} disabled={disabled || locked} value={item.kind} onChange={(event) => set({ kind: event.target.value })}>
            {KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </label>
        {manage ? (
          <label className="col-span-2">
            Brand
            <select className={box} disabled={disabled} value={item.brand_id} onChange={(event) => set({ brand_id: event.target.value })}>
              {brands.filter((brand) => !brand.archived || brand.id === item.brand_id).map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
            </select>
          </label>
        ) : null}
        <fieldset className="col-span-2" disabled={disabled}>
          <legend>Goes on</legend>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {PLATFORMS.map((platform) => {
              const on = item.platforms.includes(platform.id);
              return (
                <button key={platform.id} type="button" aria-pressed={on} onClick={() => set({ platforms: on ? item.platforms.filter((id: Platform) => id !== platform.id) : [...item.platforms, platform.id] })} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-ink bg-ink text-paper" : "border-ink/20 text-ink/75 hover:border-ink/40"}`}>
                  {platform.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink/60">
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: colorOf(brands.find((brand) => brand.id === item.brand_id)?.color) }} />
        Added by {item.created_by_name || "someone"}{item.due_on ? ` · due ${dayLabel(item.due_on)}` : ""}
      </p>
    </section>
  );
}
