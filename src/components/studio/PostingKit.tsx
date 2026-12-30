"use client";

import { useState } from "react";
import { PLATFORMS, postText, type Brand, type Piece, type Platform } from "@/lib/studio/shared";

/** Everything needed to post an approved piece by hand: the text, where to post it, and a place for the links. */
export function PostingKit({ item, brand, canPost, busy, act }: {
  item: Piece;
  brand?: Brand;
  canPost: boolean;
  busy: boolean;
  act: (input: Record<string, unknown>, done?: string) => Promise<boolean>;
}) {
  const [links, setLinks] = useState<Partial<Record<Platform, string>>>(item.posted);
  const [copied, setCopied] = useState("");
  const text = postText(item);
  const chosen = PLATFORMS.filter((platform) => item.platforms.includes(platform.id) || item.posted[platform.id]);
  const live = item.stage === "posted";

  async function copy(what: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      window.prompt("Copy this text:", value);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-lg">{live ? "Posted" : "Ready to post"}</h2>
        {item.visuals_url ? <a href={item.visuals_url} target="_blank" rel="noreferrer noopener" className="text-sm text-moss underline">Open the finished video or design</a> : <p className="text-xs text-ink/65">Add the finished video as a Google Drive link under Files.</p>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!text} onClick={() => copy("caption", text)} className="rounded-full bg-ink px-4 py-2 text-sm text-paper disabled:opacity-40">{copied === "caption" ? "✓ Copied" : "Copy caption and hashtags"}</button>
        {item.script ? <button type="button" onClick={() => copy("script", item.script)} className="rounded-full border border-ink/20 px-4 py-2 text-sm">{copied === "script" ? "✓ Copied" : item.kind === "blog" ? "Copy the article" : "Copy the words"}</button> : null}
      </div>
      {chosen.length ? (
        <ul className="mt-3 space-y-2">
          {chosen.map((platform) => {
            const over = text.length - platform.limit;
            const account = brand?.accounts[platform.id];
            return (
              <li key={platform.id} className="grid items-center gap-x-3 gap-y-1 rounded-xl bg-ink/[0.03] px-3 py-2 text-sm sm:grid-cols-[130px_auto_minmax(0,1fr)]">
                <span>
                  {account ? <a href={account} target="_blank" rel="noreferrer noopener" className="font-medium underline decoration-ink/30">{platform.label}</a> : <span className="font-medium">{platform.label}</span>}
                  <span className={`block text-xs ${over > 0 ? "font-medium text-red-800" : "text-ink/60"}`}>{over > 0 ? `${over} letters too long` : `${text.length} of ${platform.limit}`}</span>
                </span>
                <a href={platform.upload} target="_blank" rel="noreferrer noopener" className="justify-self-start rounded-full border border-ink/20 bg-white px-3 py-1.5 text-xs">Open {platform.label} ↗</a>
                {canPost ? (
                  <input type="url" inputMode="url" aria-label={`Link of the ${platform.label} post`} placeholder="Link of the live post" value={links[platform.id] || ""} onChange={(event) => setLinks({ ...links, [platform.id]: event.target.value })} className="w-full min-w-0 rounded-lg border border-ink/15 bg-white px-3 py-1.5 text-sm" />
                ) : item.posted[platform.id] ? <a href={item.posted[platform.id]} target="_blank" rel="noreferrer noopener" className="truncate text-moss underline">{item.posted[platform.id]}</a> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink/70">Choose where it goes under Details, then the links appear here.</p>
      )}
      {canPost ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => (live ? act({ op: "links", posted: links }, "Links saved.") : act({ op: "stage", from: item.stage, to: "posted", posted: links }, "Marked as posted."))}
          className="mt-3 rounded-full bg-lime px-5 py-2 text-sm font-medium disabled:opacity-50"
        >
          {live ? "Save links" : "Mark as posted"}
        </button>
      ) : null}
    </div>
  );
}
