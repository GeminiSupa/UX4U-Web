"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { aiDraftPost, aiRewrite, aiSeoAdvice, type SeoAdvice } from "@/lib/ai-actions";
import { BLOCK_TYPES, blocksToText, emptyBlock, slugify, type Block, type BlockType } from "@/lib/blocks";
import { contentSite, siteFace } from "@/lib/content-sites";
import { savePostEditor, uploadPostImage, type PostStatus } from "@/lib/post-actions";
import { scorePost } from "@/lib/seo-score";
import { BlockView } from "@/components/BlockView";
import { AutoArea } from "@/components/AutoArea";
import { AddBlocks, BlockFields, BlockTools, InsertBelow, Inserter } from "@/components/BlockFields";
import { PublishDialog, type PublishCheck } from "@/components/PublishDialog";
import { SiteBadge } from "@/components/SiteBadge";

export type EditorPost = {
  id: string;
  /** The website this post is for. Empty for UX4U itself. */
  site: string;
  lang: string;
  topic: string;
  title: string;
  slug: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  coverUrl: string;
  authorName: string;
  blocks: Block[];
  status: PostStatus;
  publishAt: string | null;
  updatedAt: string;
};

const input = "w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-moss focus:ring-2 focus:ring-moss/15";
const ghost = "inline-flex min-h-9 items-center rounded-full border border-ink/15 px-3.5 text-sm hover:bg-ink/5 disabled:opacity-40";

const REWRITES = [
  ["Improve", "Improve clarity and flow without changing the meaning."],
  ["Shorter", "Make it about 40% shorter."],
  ["Longer", "Expand with one more concrete example or detail."],
  ["Simpler", "Rewrite for a reader with no technical background."],
  ["Fix grammar", "Fix spelling and grammar only."],
  ["Direct answer", "Rewrite so the first sentence directly answers the question, suitable for AI answer engines to quote."]
] as const;

const TABS = [
  ["write", "Write"],
  ["details", "Details"],
  ["seo", "Search"],
  ["ai", "AI writer"]
] as const;
type Tab = (typeof TABS)[number][0];

/** Unsaved writing is copied to this device, so a closed tab or a tapped link does not lose it. */
type Backup = { at: number; post: EditorPost };
const backupKey = (post: Pick<EditorPost, "id" | "site">) => `ux4u-post-${post.id || `new-${post.site || "ux4u"}`}`;

function readBackup(post: EditorPost): Backup | null {
  try {
    const found = JSON.parse(localStorage.getItem(backupKey(post)) || "null") as Backup | null;
    if (!found?.post || !Array.isArray(found.post.blocks)) return null;
    return !post.id || found.at > Date.parse(post.updatedAt) ? found : null;
  } catch {
    return null;
  }
}

function dropBackup(post: Pick<EditorPost, "id" | "site">) {
  try {
    localStorage.removeItem(backupKey(post));
  } catch {
    // Storage can be switched off. Then there is nothing to remove.
  }
}

type Message = { tone: "ok" | "error"; text: string };

/** The router can rebuild this screen after a new post gets its own address. This keeps the answer to the last save on show. */
let lastAnswer: { id: string; at: number; message: Message } | null = null;

function answerFor(id: string) {
  return id && lastAnswer?.id === id && Date.now() - lastAnswer.at < 15_000 ? lastAnswer.message : null;
}

function localInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Ring({ value, label }: { value: number; label: string }) {
  const tone = value >= 80 ? "#0f7a56" : value >= 50 ? "#b7791f" : "#b42318";
  const circumference = 2 * Math.PI * 22;
  return (
    <div className="flex items-center gap-3">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="22" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="6" />
        <circle
          cx="28" cy="28" r="22" fill="none" stroke={tone} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - value / 100)} transform="rotate(-90 28 28)"
        />
        <text x="28" y="32" textAnchor="middle" fontSize="14" fontWeight="600" fill="currentColor">{value}</text>
      </svg>
      <span className="text-sm">{label}</span>
    </div>
  );
}

function Counter({ value, min, max }: { value: number; min: number; max: number }) {
  const ok = value >= min && value <= max;
  return <span className={`text-xs ${ok ? "text-moss" : "text-ink/60"}`}>{value} / {min}–{max}</span>;
}

export function PostEditor({ initial, authors, aiReady, siteUrl }: { initial: EditorPost; authors: string[]; aiReady: boolean; siteUrl: string }) {
  const [post, setPost] = useState<EditorPost>(initial);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<Message | null>(() => answerFor(initial.id));
  const [preview, setPreview] = useState(false);
  const [tab, setTab] = useState<Tab>("write");
  const [publishing, setPublishing] = useState(false);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [fresh, setFresh] = useState("");
  const [scheduleAt, setScheduleAt] = useState(localInput(initial.publishAt));
  const [pending, startTransition] = useTransition();
  const [aiBusy, setAiBusy] = useState("");
  const [advice, setAdvice] = useState<SeoAdvice | null>(null);
  const [brief, setBrief] = useState({ brief: "", keyword: "", audience: "", length: "standard" as "short" | "standard" | "long" });
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [inserter, setInserter] = useState<number | null>(null);
  const slugTouched = useRef(Boolean(initial.slug));
  const site = contentSite(post.site);
  const rtl = site?.languages.find((item) => item.id === post.lang)?.rtl;
  const brand = { site: post.site, lang: post.lang };
  const publicUrl = site ? site.url : siteUrl;
  const face = siteFace(post.site);
  const listHref = `/dashboard/posts?site=${face.id}`;

  const update = useCallback((patch: Partial<EditorPost>) => {
    setPost((current) => {
      const next = { ...current, ...patch };
      if (patch.title !== undefined && !slugTouched.current) next.slug = slugify(patch.title);
      return next;
    });
    setDirty(true);
  }, []);

  const setBlocks = useCallback((fn: (blocks: Block[]) => Block[]) => {
    setPost((current) => ({ ...current, blocks: fn(current.blocks) }));
    setDirty(true);
  }, []);

  const patchBlock = (id: string, patch: Partial<Block>) =>
    setBlocks((blocks) => blocks.map((block) => (block.id === id ? ({ ...block, ...patch } as Block) : block)));

  const insertBlock = (type: BlockType, at: number) => {
    const added = emptyBlock(type);
    setBlocks((blocks) => [...blocks.slice(0, at), added, ...blocks.slice(at)]);
    setInserter(null);
    setFresh(added.id);
  };

  const move = (from: number, to: number) =>
    setBlocks((blocks) => {
      if (to < 0 || to >= blocks.length || from === to) return blocks;
      const next = [...blocks];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });

  const score = useMemo(
    () =>
      scorePost({
        title: post.title,
        seoTitle: post.seoTitle,
        seoDescription: post.seoDescription,
        slug: post.slug,
        focusKeyword: post.focusKeyword,
        excerpt: post.excerpt,
        coverUrl: post.coverUrl,
        // Articles on other websites are published under the website's own name.
        authorName: site ? site.name : post.authorName,
        linkExample: site?.linkExample,
        blocks: post.blocks
      }),
    [post, site]
  );

  const save = useCallback(
    (mode: "save" | "publish" | "schedule" | "unpublish") => {
      setMessage(null);
      lastAnswer = null;
      const answer = (id: string, message: Message) => {
        lastAnswer = { id, at: Date.now(), message };
        setMessage(message);
        if (message.tone === "error") window.scrollTo({ top: 0, behavior: "smooth" });
      };
      startTransition(async () => {
        const publishAt = mode === "schedule" && scheduleAt ? new Date(scheduleAt).toISOString() : null;
        let result: Awaited<ReturnType<typeof savePostEditor>>;
        try {
          result = await savePostEditor(JSON.stringify({ ...post, mode, publishAt }));
        } catch {
          setMessage({ tone: "error", text: "Could not reach the server. Your changes are still here; try again." });
          return;
        }
        if (!result.ok) {
          answer(result.id || post.id, { tone: "error", text: result.error || "Could not save." });
          // Stored here but refused by the other website: keep the id, so the next try updates this post.
          if (result.id) {
            dropBackup(post);
            setPost((current) => ({ ...current, id: result.id || current.id, slug: result.slug || current.slug }));
            setDirty(false);
            if (!initial.id) window.history.replaceState(null, "", `/dashboard/posts/${result.id}?site=${post.site}`);
          }
          return;
        }
        dropBackup(post);
        setBackup(null);
        setPost((current) => ({
          ...current,
          id: result.id || current.id,
          slug: result.slug || current.slug,
          status: result.status || current.status,
          publishAt: mode === "schedule" ? publishAt : mode === "save" ? current.publishAt : null,
          updatedAt: result.savedAt || current.updatedAt
        }));
        setDirty(false);
        const words = { save: post.status === "live" ? "Live post updated" : "Saved", publish: "Published", schedule: "Scheduled", unpublish: "Moved back to draft" }[mode];
        answer(result.id || post.id, { tone: "ok", text: `${words} at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
        if (!initial.id && result.id) window.history.replaceState(null, "", `/dashboard/posts/${result.id}${post.site ? `?site=${post.site}` : ""}`);
      });
    },
    [post, scheduleAt, initial.id]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save("save");
      }
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, dirty]);

  useEffect(() => setBackup(readBackup(initial)), [initial]);

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(backupKey(post), JSON.stringify({ at: Date.now(), post } satisfies Backup));
      } catch {
        // Storage is full or switched off. Saving still works.
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [dirty, post]);

  // A new block is ready to type in.
  useEffect(() => {
    if (!fresh) return;
    const item = document.querySelector<HTMLElement>(`[data-block="${fresh}"]`);
    item?.querySelector<HTMLElement>("textarea, input:not([type=file])")?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: "center", behavior: "smooth" });
    setFresh("");
  }, [fresh]);

  function show(next: Tab) {
    setPreview(false);
    setTab(next);
    window.scrollTo({ top: 0 });
  }

  function takeOffline() {
    if (window.confirm(post.status === "live" ? `Take this post off ${face.host}? It becomes a draft you can publish again.` : "Cancel the schedule? The post becomes a draft.")) save("unpublish");
  }

  /** What is still missing, most important first. "stop" items must be fixed before the post can go out. */
  function publishChecks(): PublishCheck[] {
    const go = (next: Tab) => () => {
      setPublishing(false);
      show(next);
    };
    const words = blocksToText(post.blocks).trim();
    const note = /\[(?:check:|add )[^\]]*\]?/i.exec([post.title, post.excerpt, post.seoTitle, post.seoDescription, words].join("\n"))?.[0];
    const summary = post.excerpt.trim() || post.seoDescription.trim();
    return [
      !post.title.trim() && { text: "a title", stop: true, fix: go("write") },
      !words && !post.blocks.some((block) => block.type === "image" && block.url) && { text: "some text in the post", stop: true, fix: go("write") },
      note && { text: `replace the note ${note.slice(0, 80)}`, stop: true, fix: go("write") },
      !summary && { text: "a short summary under the title", stop: Boolean(site?.needsSummary), fix: go("write") },
      site && !post.topic && { text: "choose a topic, so readers find it", stop: false, fix: go("details") },
      !post.coverUrl && { text: "a cover image", stop: false, fix: go("write") },
      score.seo < 50 && { text: `search score is ${score.seo} of 100`, stop: false, fix: go("seo") }
    ].filter(Boolean) as PublishCheck[];
  }

  async function upload(file: File | undefined, done: (url: string) => void) {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    setAiBusy("upload");
    const result = await uploadPostImage(form).catch(() => ({ url: "", error: "Upload failed. Try again." }));
    setAiBusy("");
    if (result.url) done(result.url);
    else setMessage({ tone: "error", text: result.error || "Upload failed." });
  }

  async function draft() {
    if (!brief.brief.trim()) return setMessage({ tone: "error", text: "Describe what the post should cover." });
    if (post.blocks.some((block) => "text" in block && block.text) && !window.confirm("Replace the current content with an AI draft?")) return;
    setAiBusy("draft");
    const result = await aiDraftPost({ ...brief, ...brand }).catch(() => ({ ok: false as const, error: "Could not reach the server. Try again." }));
    setAiBusy("");
    if (!result.ok) return setMessage({ tone: "error", text: result.error });
    slugTouched.current = true;
    const d = result.data;
    update({ title: d.title, excerpt: d.excerpt, seoTitle: d.seoTitle, seoDescription: d.seoDescription, slug: slugify(d.slug), focusKeyword: d.focusKeyword, blocks: d.blocks });
    show("write");
    setMessage({ tone: "ok", text: "Draft ready. Check every fact, and replace any notes in [square brackets], before publishing." });
  }

  async function rewrite(block: Block, instruction: string) {
    const text = block.type === "list" ? block.items.join("\n") : "text" in block ? block.text : block.type === "faq" ? block.answer : "";
    if (!text.trim()) return;
    setAiBusy(block.id);
    const result = await aiRewrite({ text, instruction, ...brand }).catch(() => ({ ok: false as const, error: "Could not reach the server. Try again." }));
    setAiBusy("");
    if (!result.ok) return setMessage({ tone: "error", text: result.error });
    if (block.type === "list") patchBlock(block.id, { items: result.data.text.split("\n").map((line) => line.replace(/^[-*\d.)\s]+/, "")).filter(Boolean) });
    else if (block.type === "faq") patchBlock(block.id, { answer: result.data.text });
    else patchBlock(block.id, { text: result.data.text } as Partial<Block>);
  }

  async function seoAdvice() {
    setAiBusy("seo");
    const result = await aiSeoAdvice({ title: post.title, keyword: post.focusKeyword, text: blocksToText(post.blocks), ...brand }).catch(() => ({
      ok: false as const,
      error: "Could not reach the server. Try again."
    }));
    setAiBusy("");
    if (!result.ok) return setMessage({ tone: "error", text: result.error });
    setAdvice(result.data);
  }

  const statusChip = {
    draft: "bg-ink/5 text-ink/70",
    scheduled: "bg-amber-50 text-amber-900",
    live: "bg-moss/10 text-moss"
  }[post.status];
  const statusLabel = post.status === "scheduled" && post.publishAt
    ? `Goes live ${new Date(post.publishAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`
    : { draft: "Draft", scheduled: "Scheduled", live: "Live" }[post.status];

  // On a wide screen the writing and one of the other tabs are side by side.
  const side = tab === "write" ? "details" : tab;
  const note = pending ? "Saving…" : dirty ? "Unsaved changes" : message?.tone === "ok" ? message.text : "";
  const main = post.status === "live"
    ? { label: "Update live post", go: () => save("save") }
    : { label: post.status === "scheduled" ? "Change time" : "Publish", go: () => setPublishing(true) };

  return (
    <div className="pb-6">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 lg:sticky lg:top-0 lg:z-20 lg:-mx-6 lg:-mt-4 lg:mb-5 lg:border-b lg:border-ink/10 lg:bg-[#f6f4ef]/95 lg:px-6 lg:py-3 lg:backdrop-blur">
        <Link href={listHref} className="py-1.5 text-sm text-ink/60 hover:text-ink">← Posts</Link>
        <span className="flex items-center gap-2 text-sm font-medium"><SiteBadge site={post.site} size="sm" />{face.name}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs ${statusChip}`}>{statusLabel}</span>
        <span className="text-xs text-ink/60" aria-live="polite">{note}</span>
        <span className="flex-1" />
        {post.status === "live" && post.id ? (
          <a className={ghost} href={`${site ? site.url : ""}/blog/${post.slug}`} target="_blank" rel="noreferrer">View live</a>
        ) : null}
        <div className="hidden items-center gap-2 lg:flex">
          <button type="button" className={ghost} aria-pressed={preview} onClick={() => setPreview((value) => !value)}>{preview ? "Back to editing" : "Preview"}</button>
          {post.status === "live" ? null : <button type="button" className={ghost} disabled={pending} onClick={() => save("save")} title="Ctrl/Cmd + S">Save</button>}
          <button type="button" className="min-h-10 rounded-full bg-ink px-5 text-sm font-medium text-paper disabled:opacity-50" disabled={pending} onClick={main.go}>{main.label}</button>
        </div>
      </div>

      {/* Phone: always in reach of the thumb, in place of the tab bar. */}
      <div className="editor-actions fixed inset-x-0 bottom-0 z-[45] border-t border-ink/10 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex max-w-lg gap-2 px-3 py-2">
          <button type="button" className="min-h-11 rounded-full border border-ink/15 px-4 text-sm" aria-pressed={preview} onClick={() => { setPreview((value) => !value); setTab("write"); window.scrollTo({ top: 0 }); }}>{preview ? "Edit" : "Preview"}</button>
          {post.status === "live" ? null : <button type="button" className="min-h-11 rounded-full border border-ink/15 px-4 text-sm disabled:opacity-50" disabled={pending} onClick={() => save("save")}>Save</button>}
          <button type="button" className="min-h-11 flex-1 rounded-full bg-ink px-3 text-sm font-medium text-paper disabled:opacity-50" disabled={pending} onClick={main.go}>{pending ? "Saving…" : main.label}</button>
        </div>
      </div>

      {publishing ? (
        <PublishDialog
          site={post.site}
          slug={post.slug}
          checks={publishChecks()}
          review={site?.review}
          scheduleAt={scheduleAt}
          onSchedule={setScheduleAt}
          onClose={() => setPublishing(false)}
          onDone={(mode) => {
            setPublishing(false);
            save(mode);
          }}
        />
      ) : null}

      <div role="tablist" aria-label="Parts of the post" className="sticky top-[var(--desk-bar)] z-20 -mx-4 mb-4 grid grid-cols-4 border-b border-ink/10 bg-[#f6f4ef] px-2 sm:-mx-5 lg:top-14 xl:hidden">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => show(id)} className={`min-h-11 border-b-2 text-sm ${tab === id ? "border-ink font-medium" : "border-transparent text-ink/60"}`}>
            {label}
          </button>
        ))}
      </div>

      {backup ? (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">
          <span className="w-full sm:w-auto sm:flex-1">This device has writing you did not save, from {new Date(backup.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}.</span>
          <button
            type="button"
            className="min-h-10 rounded-full bg-ink px-4 text-paper"
            onClick={() => {
              // Whether the post is live, and which post it is, comes from the server and not from the copy.
              setPost((current) => ({ ...backup.post, id: current.id, site: current.site, status: current.status, publishAt: current.publishAt, updatedAt: current.updatedAt }));
              slugTouched.current = Boolean(backup.post.slug);
              setDirty(true);
              setBackup(null);
            }}
          >
            Bring it back
          </button>
          <button type="button" className="min-h-10 rounded-full border border-amber-900/30 px-4" onClick={() => { dropBackup(initial); setBackup(null); }}>Discard</button>
        </div>
      ) : null}
      {message?.tone === "error" ? <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800" role="alert">{message.text}</p> : null}
      {message?.tone === "ok" && !pending && message.text.startsWith("Draft") ? <p className="mb-4 rounded-lg bg-moss/10 px-4 py-2 text-sm text-moss">{message.text}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className={`min-w-0 ${tab === "write" ? "" : "hidden xl:block"}`} dir={rtl ? "rtl" : undefined}>
          {preview ? (
            <article className="mx-auto max-w-3xl rounded-2xl border border-ink/10 bg-white p-5 sm:p-10">
              {post.coverUrl ? <img src={post.coverUrl} alt="" className="mb-8 w-full rounded-xl" /> : null}
              <h1 className="font-serif text-3xl sm:text-5xl">{post.title || "Untitled"}</h1>
              {post.authorName && !site ? <p className="mt-3 text-sm text-ink/60">By {post.authorName} · {score.readMinutes} min read</p> : null}
              {post.excerpt ? <p className="mt-6 text-lg text-ink/70">{post.excerpt}</p> : null}
              <div className="mt-10"><BlockView blocks={post.blocks} /></div>
            </article>
          ) : (
            <div className="mx-auto max-w-3xl">
              {aiReady && !post.id && !post.title && !blocksToText(post.blocks).trim() ? (
                <button type="button" onClick={() => show("ai")} className="mb-3 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-ink/10 bg-lime/30 px-4 py-2 text-left text-sm">
                  <span><span className="font-medium">Start with an AI draft.</span> Describe the post, then edit what it writes.</span>
                  <span aria-hidden="true">→</span>
                </button>
              ) : null}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                {post.coverUrl ? (
                  <div className="relative">
                    <img src={post.coverUrl} alt="" className="max-h-72 w-full rounded-xl object-cover" />
                    <button type="button" className="absolute right-2 top-2 min-h-9 rounded-full bg-white/95 px-3 text-xs" onClick={() => update({ coverUrl: "" })}>Remove cover</button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-ink/20 px-4 py-6 text-sm text-ink/60 hover:bg-ink/[0.02]">
                    {aiBusy === "upload" ? "Uploading…" : "+ Add a cover image"}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => upload(event.target.files?.[0], (url) => update({ coverUrl: url }))} />
                  </label>
                )}
                <AutoArea
                  value={post.title}
                  onChange={(event) => update({ title: event.target.value.replace(/\n/g, " ") })}
                  placeholder="Title"
                  rows={1}
                  className="mt-4 font-serif text-3xl leading-tight sm:text-4xl"
                  aria-label="Title"
                />
                <AutoArea
                  value={post.excerpt}
                  onChange={(event) => update({ excerpt: event.target.value })}
                  placeholder={site?.needsSummary ? "Short summary. Shown first, as the quick answer." : "Short summary, shown in lists and when shared"}
                  rows={2}
                  className="mt-2 text-lg text-ink/75"
                  aria-label="Summary"
                />
              </div>

              <ol className="mt-4 space-y-6 [@media(hover:hover)]:space-y-2">
                {post.blocks.map((block, index) => (
                  <li
                    key={block.id}
                    data-block={block.id}
                    draggable={dragId === block.id}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", block.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverIndex(null);
                    }}
                    onDragOver={(event) => {
                      if (!dragId) return;
                      event.preventDefault();
                      setOverIndex(index);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const from = post.blocks.findIndex((item) => item.id === dragId);
                      if (from >= 0) move(from, index);
                      setDragId(null);
                      setOverIndex(null);
                    }}
                    className={`group relative rounded-xl border bg-white p-3 transition ${
                      overIndex === index && dragId && dragId !== block.id ? "border-moss ring-2 ring-moss/20" : "border-ink/10"
                    } ${dragId === block.id ? "opacity-50" : ""}`}
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink/60">
                      <button
                        type="button"
                        aria-label="Drag to reorder"
                        title="Drag to reorder"
                        className="hidden cursor-grab rounded px-1.5 py-0.5 text-base leading-none hover:bg-ink/5 active:cursor-grabbing [@media(hover:hover)]:block"
                        onMouseDown={() => setDragId(block.id)}
                        onMouseUp={() => setDragId(null)}
                      >
                        ⠿
                      </button>
                      <span className="text-ink/60">{BLOCK_TYPES.find((item) => item.type === block.type)?.label}</span>
                      {block.type === "heading" ? (
                        <select className="min-h-9 rounded-lg border border-ink/10 bg-white px-1.5" value={block.level} onChange={(event) => patchBlock(block.id, { level: Number(event.target.value) === 3 ? 3 : 2 })}>
                          <option value={2}>Main</option>
                          <option value={3}>Smaller</option>
                        </select>
                      ) : null}
                      {block.type === "list" ? (
                        <select className="min-h-9 rounded-lg border border-ink/10 bg-white px-1.5" value={block.style} onChange={(event) => patchBlock(block.id, { style: event.target.value === "number" ? "number" : "bullet" })}>
                          <option value="bullet">Bullets</option>
                          <option value="number">Numbered</option>
                        </select>
                      ) : null}
                      <span className="flex-1" />
                      {aiReady && ["paragraph", "list", "quote", "callout", "faq"].includes(block.type) ? (
                        <select
                          className="w-[7.75rem] min-h-9 rounded-lg border border-ink/10 bg-white px-1.5"
                          value=""
                          disabled={aiBusy === block.id}
                          onChange={(event) => {
                            const choice = REWRITES.find(([label]) => label === event.target.value);
                            if (choice) rewrite(block, choice[1]);
                          }}
                          aria-label="AI rewrite"
                        >
                          <option value="">{aiBusy === block.id ? "AI working…" : "✦ AI rewrite"}</option>
                          {REWRITES.map(([label]) => (
                            <option key={label} value={label}>{label}</option>
                          ))}
                        </select>
                      ) : null}
                      <BlockTools
                        first={index === 0}
                        last={index === post.blocks.length - 1}
                        onMove={(by) => move(index, index + by)}
                        onCopy={() => setBlocks((blocks) => [...blocks.slice(0, index + 1), { ...block, id: emptyBlock("divider").id }, ...blocks.slice(index + 1)])}
                        onDelete={() => setBlocks((blocks) => blocks.filter((item) => item.id !== block.id))}
                      />
                    </div>
                    <BlockFields block={block} patch={(patch) => patchBlock(block.id, patch)} upload={upload} busy={aiBusy === "upload"} />
                    {index < post.blocks.length - 1 ? <InsertBelow onClick={() => setInserter(index + 1)} /> : null}
                    {inserter === index + 1 ? <Inserter onPick={(type) => insertBlock(type, index + 1)} onClose={() => setInserter(null)} /> : null}
                  </li>
                ))}
              </ol>
              <AddBlocks onPick={(type) => insertBlock(type, post.blocks.length)} />
            </div>
          )}
        </div>

        <aside className={`space-y-4 xl:sticky xl:top-20 xl:block xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-y-auto ${tab === "write" ? "hidden" : ""}`}>
          <div role="tablist" aria-label="Settings" className="hidden rounded-full border border-ink/10 bg-white p-1 text-sm xl:flex">
            {TABS.slice(1).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={side === id} onClick={() => setTab(id)} className={`flex-1 rounded-full py-1.5 ${side === id ? "bg-ink text-paper" : "text-ink/60"}`}>
                {label}
              </button>
            ))}
          </div>

          {side === "details" ? (
            <section className="rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-center gap-3">
                <SiteBadge site={post.site} />
                <p className="min-w-0 text-sm"><span className="block font-medium">{face.name}</span><span className="block text-xs text-ink/60">{face.host}</span></p>
                {post.id ? null : <Link href="/dashboard/posts/new" className="ml-auto py-2 text-sm text-moss">Change website</Link>}
              </div>
              {site ? (
                <>
                  <label className="mt-4 block text-sm text-ink/70">Language
                    <select className={`${input} mt-1`} value={post.lang} onChange={(event) => update({ lang: event.target.value })}>
                      {site.languages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </label>
                  <label className="mt-3 block text-sm text-ink/70">Topic
                    <select className={`${input} mt-1`} value={post.topic} onChange={(event) => update({ topic: event.target.value })}>
                      <option value="">No topic</option>
                      {site.topics.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </label>
                </>
              ) : (
                <label className="mt-4 block text-sm text-ink/70">Author
                  <select className={`${input} mt-1`} value={post.authorName} onChange={(event) => update({ authorName: event.target.value })}>
                    <option value="">Choose author</option>
                    {Array.from(new Set([...authors, post.authorName].filter(Boolean))).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="mt-3 text-sm text-ink/70">
                <label htmlFor="post-slug">Web address</label>
                <div className="mt-1 flex items-center gap-1">
                  <span className="text-ink/60">/blog/</span>
                  <input
                    id="post-slug"
                    className={input}
                    value={post.slug}
                    onChange={(event) => {
                      slugTouched.current = true;
                      update({ slug: slugify(event.target.value) });
                    }}
                  />
                </div>
                {rtl && !post.slug ? <p className="mt-1 text-xs text-amber-800">Type this in English letters, for example neend-ke-masail.</p> : null}
                {post.status === "live" ? <p className="mt-1 text-xs text-ink/60">Changing this breaks links people already have.</p> : null}
              </div>
              {site ? <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{site.review}</p> : null}
              {post.status === "draft" ? null : (
                <button type="button" className="mt-4 min-h-11 w-full rounded-full border border-ink/20 text-sm hover:bg-ink/5 disabled:opacity-50" disabled={pending} onClick={takeOffline}>
                  {post.status === "live" ? "Take off the website" : "Cancel the schedule"}
                </button>
              )}
            </section>
          ) : null}

          {side === "seo" ? (
            <section className="space-y-4 rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <Ring value={score.seo} label="Search" />
                <Ring value={score.ai} label="AI answers" />
              </div>
              <p className="text-xs text-ink/60">{score.words} words · {score.readMinutes} min read</p>

              <div className="rounded-lg border border-ink/10 p-3">
                <p className="text-xs text-ink/60">Search preview</p>
                <p className="mt-1 truncate text-xs text-ink/60">{publicUrl.replace(/^https?:\/\//, "")} › blog › {post.slug || "…"}</p>
                <p className="mt-0.5 line-clamp-1 text-[17px] text-[#1a0dab]">{post.seoTitle || post.title || "Title"}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-ink/70">{post.seoDescription || post.excerpt || "Description"}</p>
              </div>

              <label className="block text-xs text-ink/60">
                <span className="flex justify-between">SEO title <Counter value={(post.seoTitle || post.title).length} min={30} max={60} /></span>
                <input className={`${input} mt-1`} value={post.seoTitle} placeholder={post.title} onChange={(event) => update({ seoTitle: event.target.value })} />
              </label>
              <label className="block text-xs text-ink/60">
                <span className="flex justify-between">Meta description <Counter value={(post.seoDescription || post.excerpt).length} min={120} max={160} /></span>
                <textarea className={`${input} mt-1`} rows={3} value={post.seoDescription} placeholder={post.excerpt} onChange={(event) => update({ seoDescription: event.target.value })} />
              </label>
              <label className="block text-xs text-ink/60">Focus keyword
                <input className={`${input} mt-1`} value={post.focusKeyword} onChange={(event) => update({ focusKeyword: event.target.value })} />
              </label>
              {(["ai", "seo"] as const).map((group) => (
                <div key={group}>
                  <p className="text-xs uppercase tracking-[0.12em] text-ink/60">{group === "ai" ? "AI answer readiness" : "Search basics"}</p>
                  <ul className="mt-2 space-y-1.5">
                    {score.checks.filter((check) => check.group === group).map((check) => (
                      <li key={check.id} className="text-sm">
                        <details>
                          <summary className="flex cursor-pointer list-none gap-2">
                            <span aria-hidden className={check.ok ? "text-moss" : "text-amber-700"}>{check.ok ? "✓" : "○"}</span>
                            <span className={check.ok ? "text-ink/60" : ""}>{check.label}</span>
                          </summary>
                          <p className="ml-6 mt-1 text-xs text-ink/60">{check.tip}</p>
                        </details>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ) : null}
          {side === "ai" ? (
            <section className="space-y-4 rounded-2xl border border-ink/10 bg-white p-4">
              {!aiReady ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Add KIE_API_KEY to the server environment to switch on the AI writer.</p>
              ) : null}
              <div>
                <h2 className="text-sm font-medium">Draft a post</h2>
                <textarea className={`${input} mt-2`} rows={4} placeholder="What should it cover? Who is it for? What should the reader do next?" value={brief.brief} onChange={(event) => setBrief({ ...brief, brief: event.target.value })} />
                <input className={`${input} mt-2`} placeholder="Focus keyword (optional)" value={brief.keyword} onChange={(event) => setBrief({ ...brief, keyword: event.target.value })} />
                <input className={`${input} mt-2`} placeholder="Reader, e.g. restaurant owners in Lahore" value={brief.audience} onChange={(event) => setBrief({ ...brief, audience: event.target.value })} />
                <select className={`${input} mt-2`} value={brief.length} onChange={(event) => setBrief({ ...brief, length: event.target.value as typeof brief.length })}>
                  <option value="short">Short (~600 words)</option>
                  <option value="standard">Standard (~1,100 words)</option>
                  <option value="long">Long (~1,800 words)</option>
                </select>
                <button type="button" className="mt-2 w-full rounded-full min-h-11 bg-lime text-sm font-medium text-ink disabled:opacity-50" disabled={!aiReady || Boolean(aiBusy)} onClick={draft}>
                  {aiBusy === "draft" ? "Writing… (up to a minute)" : "✦ Write draft"}
                </button>
              </div>
              <div className="border-t border-ink/10 pt-4">
                <h2 className="text-sm font-medium">SEO and AI search review</h2>
                <p className="mt-1 text-xs text-ink/60">Suggests a title, description and FAQs, plus fixes that help ChatGPT, Perplexity and Google AI Overviews cite this post.</p>
                <button type="button" className="mt-2 w-full rounded-full border border-ink/20 py-2 text-sm disabled:opacity-50" disabled={!aiReady || Boolean(aiBusy) || !post.blocks.length} onClick={seoAdvice}>
                  {aiBusy === "seo" ? "Reviewing…" : "✦ Review this post"}
                </button>
                {advice ? (
                  <div className="mt-3 space-y-3 text-sm">
                    {[
                      ["SEO title", advice.seoTitle, () => update({ seoTitle: advice.seoTitle })],
                      ["Meta description", advice.seoDescription, () => update({ seoDescription: advice.seoDescription })],
                      ["Focus keyword", advice.focusKeyword, () => update({ focusKeyword: advice.focusKeyword })],
                      ["Web address", advice.slug, () => { slugTouched.current = true; update({ slug: slugify(advice.slug) }); }]
                    ].map(([label, value, apply]) => (
                      <div key={String(label)} className="rounded-lg border border-ink/10 p-2">
                        <p className="text-xs text-ink/60">{String(label)}</p>
                        <p className="mt-1">{String(value)}</p>
                        <button type="button" className="mt-1 py-1.5 text-sm text-moss" onClick={apply as () => void}>Use this</button>
                      </div>
                    ))}
                    {advice.faqs.length ? (
                      <div className="rounded-lg border border-ink/10 p-2">
                        <p className="text-xs text-ink/60">{advice.faqs.length} FAQs</p>
                        <ul className="mt-1 list-disc pl-4 text-xs">{advice.faqs.map((faq) => <li key={faq.question}>{faq.question}</li>)}</ul>
                        <button
                          type="button"
                          className="mt-1 py-1.5 text-sm text-moss"
                          onClick={() => setBlocks((blocks) => [...blocks, ...advice.faqs.map((faq) => ({ ...(emptyBlock("faq") as Extract<Block, { type: "faq" }>), question: faq.question, answer: faq.answer }))])}
                        >
                          Add to the end of the post
                        </button>
                      </div>
                    ) : null}
                    {advice.tips.length ? (
                      <div>
                        <p className="text-xs text-ink/60">To get cited by AI answers</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">{advice.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
