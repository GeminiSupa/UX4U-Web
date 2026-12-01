"use client";

import { useEffect, useRef, useState } from "react";
import { createPost } from "@/lib/feed-actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Avatar } from "@/components/FeedAvatar";

const KINDS = [
  { id: "text", label: "Text", icon: "Aa" },
  { id: "image", label: "Photo", icon: "◳" },
  { id: "link", label: "Link", icon: "↗" },
  { id: "shipped", label: "Shipped", icon: "🚀" }
] as const;
type Kind = (typeof KINDS)[number]["id"];

const PROMPTS: Record<Kind, string> = {
  text: "Share an update…",
  image: "Add a caption…",
  link: "Why is this worth a look?",
  shipped: "What did you ship? 🎉"
};

/** Phone photos are often 4–10 MB. Scale to 1600px JPEG in the browser so uploads stay small and fast. GIFs are left alone. */
async function shrink(file: File): Promise<File> {
  if (file.type === "image/gif" || file.size < 900 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function FeedComposer({ name, tasks, tag = "" }: { name: string; tasks: { id: string; title: string }[]; tag?: string }) {
  const [kind, setKind] = useState<Kind>("text");
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const choose = (next: Kind) => {
    setKind(next);
    setOpen(true);
    if (next === "image") setTimeout(() => file.current?.click(), 0);
  };

  return (
    <form action={createPost} className="rounded-2xl border border-ink/10 bg-white p-4" onSubmit={() => setTimeout(() => setPreview(""), 0)}>
      <input type="hidden" name="kind" value={kind} />
      <div className="flex gap-3">
        <Avatar name={name} />
        <div className="min-w-0 flex-1">
          <label htmlFor="feed-body" className="sr-only">New post</label>
          <textarea
            id="feed-body"
            name="body"
            rows={open ? 3 : 1}
            maxLength={4000}
            onFocus={() => setOpen(true)}
            placeholder={PROMPTS[kind]}
            className="min-h-11 w-full resize-y rounded-xl border border-ink/10 bg-paper/40 px-3 py-2.5 text-[15px] focus:bg-white"
          />
        </div>
      </div>

      <div className={open || preview ? "mt-3 grid gap-3 sm:pl-[52px]" : "hidden"}>
        {preview ? (
          <div className="relative overflow-hidden rounded-xl bg-ink/5">
            <img src={preview} alt="Selected photo preview" className="max-h-72 w-full object-cover" />
            <button
              type="button"
              onClick={() => {
                setPreview("");
                if (file.current) file.current.value = "";
              }}
              className="absolute right-2 top-2 rounded-full bg-ink/80 px-3 py-1 text-xs text-paper"
            >
              Remove
            </button>
          </div>
        ) : null}
        {kind === "link" ? (
          <label className="text-sm">
            <span className="sr-only">Link</span>
            <input name="link_url" type="url" inputMode="url" placeholder="https://" className="w-full rounded-xl border border-ink/15 px-3 py-2.5 text-sm" />
          </label>
        ) : null}
        {kind === "shipped" && tasks.length ? (
          <label className="text-sm">
            <span className="text-ink/60">Which task? (optional)</span>
            <select name="task_id" defaultValue="" className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm">
              <option value="">No task</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>{task.title}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-sm">
          <span className="sr-only">Tags</span>
          <input name="tags" defaultValue={tag} placeholder="Tags: design, launch, client-win" className="w-full rounded-xl border border-ink/15 px-3 py-2.5 text-sm" />
        </label>
      </div>

      <input
        ref={file}
        type="file"
        name="image"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={async (event) => {
          const input = event.target;
          const picked = input.files?.[0];
          if (!picked) return setPreview("");
          setOpen(true);
          const small = await shrink(picked);
          if (small !== picked) {
            const list = new DataTransfer();
            list.items.add(small);
            input.files = list.files;
          }
          setPreview(URL.createObjectURL(small));
        }}
      />

      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-ink/5 pt-3 sm:pl-[52px]">
        {KINDS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => choose(item.id)}
            aria-pressed={kind === item.id}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm ${
              kind === item.id ? "bg-ink text-paper" : "text-ink/65 hover:bg-ink/5"
            }`}
          >
            <span aria-hidden className="text-xs">{item.icon}</span>
            {item.label}
          </button>
        ))}
        <span className="ml-auto">
          <SubmitButton label="Post" pendingLabel="Posting" />
        </span>
      </div>
      <p className="mt-2 text-xs text-ink/40 sm:pl-[52px]">Use #tags and @name. Everyone with access to Tasks sees the feed.</p>
    </form>
  );
}
