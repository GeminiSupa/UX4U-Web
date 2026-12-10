"use client";

import { useRef, useState } from "react";
import { BLOCK_TYPES, type Block, type BlockType } from "@/lib/blocks";

/** Block editing pieces shared by the journal editor and the job editor. */

const input = "w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-moss focus:ring-2 focus:ring-moss/15";

export function Inserter({ onPick, onClose }: { onPick: (type: BlockType) => void; onClose: () => void }) {
  return (
    <div className="relative z-20 mt-4 rounded-xl border border-ink/10 bg-white p-3 shadow-lg">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.12em] text-ink/45">Add block</p>
        <button type="button" className="text-xs text-ink/50" onClick={onClose}>Close</button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {BLOCK_TYPES.map((item) => (
          <button key={item.type} type="button" onClick={() => onPick(item.type)} className="rounded-lg border border-ink/10 px-3 py-2 text-left hover:border-moss hover:bg-moss/5">
            <span className="block text-sm font-medium">{item.label}</span>
            <span className="block text-xs text-ink/50">{item.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function RichArea({ value, onChange, placeholder, className }: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState("");

  function wrap(before: string, after: string, fallback: string) {
    const area = ref.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    onChange(value.slice(0, start) + before + selected + after + value.slice(end));
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  return (
    <div>
      <div className="mb-1 flex gap-1 text-xs">
        <button type="button" className="rounded px-2 py-0.5 font-bold hover:bg-ink/5" onClick={() => wrap("**", "**", "bold text")} aria-label="Bold">B</button>
        <button type="button" className="rounded px-2 py-0.5 italic hover:bg-ink/5" onClick={() => wrap("*", "*", "italic text")} aria-label="Italic">I</button>
        <button type="button" className="rounded px-2 py-0.5 hover:bg-ink/5" onClick={() => setLinking((open) => !open)}>Link</button>
      </div>
      {linking ? (
        <div className="mb-2 flex gap-2">
          <input autoFocus className={input} placeholder="https://… or /services/seo" value={url} onChange={(event) => setUrl(event.target.value)} />
          <button
            type="button"
            className="rounded-full bg-ink px-3 text-xs text-paper"
            onClick={() => {
              if (url.trim()) wrap("[", `](${url.trim()})`, "link text");
              setLinking(false);
              setUrl("");
            }}
          >
            Add
          </button>
        </div>
      ) : null}
      <textarea
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={2}
        className={`w-full resize-none bg-transparent outline-none [field-sizing:content] ${className || ""}`}
      />
    </div>
  );
}

export function BlockFields({
  block,
  patch,
  upload,
  busy
}: {
  block: Block;
  patch: (patch: Partial<Block>) => void;
  upload: (file: File | undefined, done: (url: string) => void) => void;
  busy: boolean;
}) {
  switch (block.type) {
    case "heading":
      return (
        <input
          value={block.text}
          onChange={(event) => patch({ text: event.target.value })}
          placeholder={block.level === 2 ? "Section heading (questions work well)" : "Sub-heading"}
          className={`w-full bg-transparent font-serif outline-none ${block.level === 2 ? "text-3xl" : "text-2xl"}`}
        />
      );
    case "paragraph":
      return <RichArea value={block.text} onChange={(text) => patch({ text })} placeholder="Write…" className="text-base leading-relaxed" />;
    case "callout":
      return <RichArea value={block.text} onChange={(text) => patch({ text })} placeholder="Key point the reader must not miss" className="rounded-lg bg-moss/5 px-3 py-2" />;
    case "quote":
      return (
        <div className="space-y-2">
          <RichArea value={block.text} onChange={(text) => patch({ text })} placeholder="Quote" className="font-serif text-2xl" />
          <input className={input} value={block.cite} onChange={(event) => patch({ cite: event.target.value })} placeholder="Who said it (name, role)" />
        </div>
      );
    case "list":
      return (
        <div className="space-y-1">
          {block.items.map((item, index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="w-5 text-right text-sm text-ink/40">{block.style === "number" ? `${index + 1}.` : "•"}</span>
              <input
                className="flex-1 bg-transparent py-1 outline-none"
                value={item}
                placeholder="List item"
                onChange={(event) => patch({ items: block.items.map((value, i) => (i === index ? event.target.value : value)) })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    patch({ items: [...block.items.slice(0, index + 1), "", ...block.items.slice(index + 1)] });
                  }
                  if (event.key === "Backspace" && !item && block.items.length > 1) {
                    event.preventDefault();
                    patch({ items: block.items.filter((_, i) => i !== index) });
                  }
                }}
              />
            </div>
          ))}
          <button type="button" className="ml-7 text-xs text-moss" onClick={() => patch({ items: [...block.items, ""] })}>+ item</button>
        </div>
      );
    case "image":
      return (
        <div className="space-y-2">
          {block.url ? (
            <img src={block.url} alt={block.alt} className="max-h-80 w-full rounded-lg object-contain" />
          ) : (
            <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-ink/20 py-8 text-sm text-ink/55 hover:bg-ink/[0.02]">
              {busy ? "Uploading…" : "Click to upload an image (max 5 MB)"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => upload(event.target.files?.[0], (url) => patch({ url }))} />
            </label>
          )}
          <input className={input} value={block.url} onChange={(event) => patch({ url: event.target.value })} placeholder="…or paste an image URL" />
          <input className={input} value={block.alt} onChange={(event) => patch({ alt: event.target.value })} placeholder="Alt text: describe the image for screen readers and search" />
          <input className={input} value={block.caption} onChange={(event) => patch({ caption: event.target.value })} placeholder="Caption (optional)" />
        </div>
      );
    case "faq":
      return (
        <div className="space-y-2">
          <input className={`${input} font-medium`} value={block.question} onChange={(event) => patch({ question: event.target.value })} placeholder="Question, as someone would ask it" />
          <RichArea value={block.answer} onChange={(answer) => patch({ answer })} placeholder="Answer in 2 to 4 sentences, starting with the direct answer" />
        </div>
      );
    case "button":
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <input className={input} value={block.label} onChange={(event) => patch({ label: event.target.value })} placeholder="Button text, e.g. Book a call" />
          <input className={input} value={block.url} onChange={(event) => patch({ url: event.target.value })} placeholder="/contact or https://…" />
        </div>
      );
    case "video":
      return <input className={input} value={block.url} onChange={(event) => patch({ url: event.target.value })} placeholder="YouTube or Vimeo link" />;
    case "divider":
      return <hr className="my-2 border-ink/15" />;
    default:
      return null;
  }
}

/** A simple ordered block editor: edit, insert, move, duplicate and delete blocks. */
export function BlockListEditor({
  blocks,
  onChange,
  upload,
  uploading,
  newBlock
}: {
  blocks: Block[];
  onChange: (next: Block[]) => void;
  upload: (file: File | undefined, done: (url: string) => void) => void;
  uploading: boolean;
  newBlock: (type: BlockType) => Block;
}) {
  const [inserter, setInserter] = useState<number | null>(null);
  const patch = (id: string, change: Partial<Block>) =>
    onChange(blocks.map((block) => (block.id === id ? ({ ...block, ...change } as Block) : block)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= blocks.length) return;
    const next = [...blocks];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const insert = (type: BlockType, at: number) => {
    onChange([...blocks.slice(0, at), newBlock(type), ...blocks.slice(at)]);
    setInserter(null);
  };

  return (
    <div>
      <ol className="space-y-2">
        {blocks.map((block, index) => (
          <li key={block.id} className="group relative rounded-xl border border-ink/10 bg-white p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink/50">
              <span className="uppercase tracking-[0.12em]">{BLOCK_TYPES.find((item) => item.type === block.type)?.label}</span>
              {block.type === "heading" ? (
                <select className="rounded border border-ink/10 px-1 py-0.5" value={block.level} onChange={(event) => patch(block.id, { level: Number(event.target.value) === 3 ? 3 : 2 })}>
                  <option value={2}>H2</option>
                  <option value={3}>H3</option>
                </select>
              ) : null}
              {block.type === "list" ? (
                <select className="rounded border border-ink/10 px-1 py-0.5" value={block.style} onChange={(event) => patch(block.id, { style: event.target.value === "number" ? "number" : "bullet" })}>
                  <option value="bullet">Bullets</option>
                  <option value="number">Numbered</option>
                </select>
              ) : null}
              <span className="flex-1" />
              <button type="button" className="rounded px-1.5 hover:bg-ink/5" aria-label="Move up" onClick={() => move(index, index - 1)}>↑</button>
              <button type="button" className="rounded px-1.5 hover:bg-ink/5" aria-label="Move down" onClick={() => move(index, index + 1)}>↓</button>
              <button
                type="button"
                className="rounded px-1.5 hover:bg-ink/5"
                aria-label="Duplicate"
                onClick={() => onChange([...blocks.slice(0, index + 1), { ...block, id: newBlock("divider").id } as Block, ...blocks.slice(index + 1)])}
              >
                ⧉
              </button>
              <button type="button" className="rounded px-1.5 text-red-800 hover:bg-red-50" aria-label="Delete block" onClick={() => onChange(blocks.filter((item) => item.id !== block.id))}>✕</button>
            </div>
            <BlockFields block={block} patch={(change) => patch(block.id, change)} upload={upload} busy={uploading} />
            <div className="absolute -bottom-3 left-1/2 z-10 hidden -translate-x-1/2 group-hover:block">
              <button type="button" className="rounded-full border border-ink/15 bg-white px-2 text-xs shadow-sm" onClick={() => setInserter(index + 1)} aria-label="Insert block below">+</button>
            </div>
            {inserter === index + 1 ? <Inserter onPick={(type) => insert(type, index + 1)} onClose={() => setInserter(null)} /> : null}
          </li>
        ))}
      </ol>
      <div className="mt-4">
        {inserter === -1 ? (
          <Inserter onPick={(type) => insert(type, blocks.length)} onClose={() => setInserter(null)} />
        ) : (
          <button type="button" className="w-full rounded-xl border border-dashed border-ink/20 py-3 text-sm text-ink/60 hover:bg-white" onClick={() => setInserter(-1)}>
            + Add block (text, heading, list, image, video, button…)
          </button>
        )}
      </div>
    </div>
  );
}
