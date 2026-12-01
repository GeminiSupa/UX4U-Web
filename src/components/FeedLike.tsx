"use client";

import { useState, useTransition } from "react";
import { toggleLike } from "@/lib/feed-actions";

export function FeedLike({ postId, liked, count, likers }: { postId: string; liked: boolean; count: number; likers: string[] }) {
  const [state, setState] = useState({ liked, count });
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const click = () => {
    const next = { liked: !state.liked, count: state.count + (state.liked ? -1 : 1) };
    const before = state;
    setState(next);
    setError("");
    start(async () => {
      const result = await toggleLike(postId).catch(() => ({ ok: false, error: "Could not like that post." }) as { ok: boolean; error?: string; liked?: boolean });
      if (!result.ok) {
        setState(before);
        setError(result.error || "Could not like that post.");
      }
    });
  };
  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        onClick={click}
        disabled={pending}
        aria-pressed={state.liked}
        title={likers.length ? `Liked by ${likers.join(", ")}` : "Like"}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm transition ${
          state.liked ? "text-rose-600" : "text-ink/60 hover:bg-ink/5 hover:text-ink"
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill={state.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden className={state.liked ? "scale-110 transition" : "transition"}>
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
        <span className="tabular-nums">{state.count || ""}</span>
        <span className="sr-only">{state.liked ? "Unlike" : "Like"}</span>
      </button>
      {error ? <span role="status" className="ml-1 text-xs text-red-800">{error}</span> : null}
    </span>
  );
}
