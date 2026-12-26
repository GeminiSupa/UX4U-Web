"use client";

import { useRef, useState } from "react";
import { AutoArea } from "@/components/AutoArea";
import { BLOCK_TYPES, type Block, type BlockType } from "@/lib/blocks";

/** Block editing pieces shared by the journal editor and the job editor. */

const input = "w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-moss focus:ring-2 focus:ring-moss/15";

export function Inserter({ onPick, onClose }: { onPick: (type: BlockType) => void; onClose: () => void }) {
  return (
    <div className="relative z-20 mt-4 rounded-xl border border-ink/10 bg-white p-3 shadow-lg">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Add a block</p>
        <button type="button" className="min-h-9 px-2 text-sm text-ink/60" onClick={onClose}>Close</button>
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

/** Move, copy and delete. Large enough for a thumb. */
export function BlockTools({ first, last, onMove, onCopy, onDelete }: { first: boolean; last: boolean; onMove: (by: -1 | 1) => void; onCopy: () => void; onDelete: () => void }) {
  const tool = "grid h-10 w-9 place-items-center rounded-lg text-sm hover:bg-ink/5 disabled:opacity-25 [@media(hover:hover)]:h-7 [@media(hover:hover)]:w-7";
  return (
    <span className="flex">
      <button type="button" className={tool} aria-label="Move up" title="Move up" disabled={first} onClick={() => onMove(-1)}>↑</button>
      <button type="button" className={tool} aria-label="Move down" title="Move down" disabled={last} onClick={() => onMove(1)}>↓</button>
      <button type="button" className={tool} aria-label="Duplicate" title="Duplicate" onClick={onCopy}>⧉</button>
      <button type="button" className={`${tool} text-red-800 hover:bg-red-50`} aria-label="Delete block" title="Delete" onClick={onDelete}>✕</button>
    </span>
  );
}

/** The + between two blocks. Always there on a touch screen, on hover with a mouse. */
export function InsertBelow({ onClick }: { onClick: () => void }) {
  return (
    <div className="absolute -bottom-[1.6rem] left-1/2 z-10 -translate-x-1/2 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:-bottom-4 [@media(hover:hover)]:opacity-0">
      <button type="button" className="grid h-7 w-14 place-items-center rounded-full border border-ink/15 bg-white text-sm text-ink/70 shadow-sm hover:bg-ink hover:text-paper" onClick={onClick} aria-label="Add a block here">+</button>
    </div>
  );
}

/** The usual blocks are one press away at the end of the post. */
export function AddBlocks({ onPick }: { onPick: (type: BlockType) => void }) {
  const [all, setAll] = useState(false);
  const pick = (type: BlockType) => {
    setAll(false);
    onPick(type);
  };
  if (all) return <Inserter onPick={pick} onClose={() => setAll(false)} />;
  return (
    <div className="mt-4 rounded-xl border border-dashed border-ink/20 p-3">
      <p className="mb-2 text-sm text-ink/60">Add to the end</p>
      <div className="flex flex-wrap gap-2">
        {BLOCK_TYPES.filter((item) => ["paragraph", "heading", "list", "image", "faq"].includes(item.type)).map((item) => (
          <button key={item.type} type="button" onClick={() => pick(item.type)} className="min-h-10 rounded-full border border-ink/15 bg-white px-4 text-sm hover:border-moss">{item.label}</button>
        ))}
        <button type="button" onClick={() => setAll(true)} className="min-h-10 rounded-full px-3 text-sm text-moss">More…</button>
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
      <div className="-ml-2 mb-1 flex gap-1 text-sm">
        <button type="button" className="h-9 min-w-9 rounded-lg px-2 font-bold hover:bg-ink/5" onClick={() => wrap("**", "**", "bold text")} aria-label="Bold">B</button>
        <button type="button" className="h-9 min-w-9 rounded-lg px-2 italic hover:bg-ink/5" onClick={() => wrap("*", "*", "italic text")} aria-label="Italic">I</button>
        <button type="button" className="h-9 rounded-lg px-2 hover:bg-ink/5" onClick={() => setLinking((open) => !open)}>Link</button>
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
      <AutoArea
        boxRef={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={2}
        className={className}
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
        <AutoArea
          value={block.text}
          onChange={(event) => patch({ text: event.target.value.replace(/\n/g, " ") })}
          placeholder={block.level === 2 ? "Heading (questions work well)" : "Smaller heading"}
          rows={1}
          aria-label="Heading"
          className={`font-serif leading-tight ${block.level === 2 ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"}`}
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
                className="min-w-0 flex-1 bg-transparent py-2 outline-none"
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
          <button type="button" className="ml-7 min-h-9 text-sm text-moss" onClick={() => patch({ items: [...block.items, ""] })}>+ Add item</button>
        </div>
      );
    case "image":
      return (
        <div className="space-y-2">
          {block.url ? (
            <img src={block.url} alt={block.alt} className="max-h-80 w-full rounded-lg object-contain" />
          ) : (
            <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-ink/20 py-8 text-sm text-ink/55 hover:bg-ink/[0.02]">
              {busy ? "Uploading…" : "Upload an image (up to 5 MB)"}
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
      <ol className="space-y-6 [@media(hover:hover)]:space-y-2">
        {blocks.map((block, index) => (
          <li key={block.id} className="group relative rounded-xl border border-ink/10 bg-white p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink/50">
              <span className="text-ink/60">{BLOCK_TYPES.find((item) => item.type === block.type)?.label}</span>
              {block.type === "heading" ? (
                <select className="min-h-9 rounded-lg border border-ink/10 bg-white px-1.5" value={block.level} onChange={(event) => patch(block.id, { level: Number(event.target.value) === 3 ? 3 : 2 })}>
                  <option value={2}>Main</option>
                  <option value={3}>Smaller</option>
                </select>
              ) : null}
              {block.type === "list" ? (
                <select className="min-h-9 rounded-lg border border-ink/10 bg-white px-1.5" value={block.style} onChange={(event) => patch(block.id, { style: event.target.value === "number" ? "number" : "bullet" })}>
                  <option value="bullet">Bullets</option>
                  <option value="number">Numbered</option>
                </select>
              ) : null}
              <span className="flex-1" />
              <BlockTools
                first={index === 0}
                last={index === blocks.length - 1}
                onMove={(by) => move(index, index + by)}
                onCopy={() => onChange([...blocks.slice(0, index + 1), { ...block, id: newBlock("divider").id } as Block, ...blocks.slice(index + 1)])}
                onDelete={() => onChange(blocks.filter((item) => item.id !== block.id))}
              />
            </div>
            <BlockFields block={block} patch={(change) => patch(block.id, change)} upload={upload} busy={uploading} />
            {index < blocks.length - 1 ? <InsertBelow onClick={() => setInserter(index + 1)} /> : null}
            {inserter === index + 1 ? <Inserter onPick={(type) => insert(type, index + 1)} onClose={() => setInserter(null)} /> : null}
          </li>
        ))}
      </ol>
      <AddBlocks onPick={(type) => insert(type, blocks.length)} />
    </div>
  );
}
