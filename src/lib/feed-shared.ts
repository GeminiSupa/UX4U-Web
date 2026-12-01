/** Team feed helpers that are safe on client and server. */

export const POST_KINDS = [
  { id: "text", label: "Text" },
  { id: "image", label: "Photo" },
  { id: "link", label: "Link" },
  { id: "shipped", label: "Shipped" }
] as const;
export type PostKind = (typeof POST_KINDS)[number]["id"];

export function isPostKind(value: unknown): value is PostKind {
  return POST_KINDS.some((kind) => kind.id === value);
}

const TAG = /(^|\s)#([a-z0-9][a-z0-9_-]{0,31})/gi;

/** One tag: lowercase letters, numbers, - and _, up to 32 characters. */
export function cleanTag(value: string) {
  const tag = value.trim().replace(/^#/, "").toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(tag) ? tag : "";
}

/** Tags typed in the tag box ("design, launch") plus #hashtags written in the post, max 10. */
export function tagsFrom(body: string, field = "") {
  const tags = new Set<string>();
  for (const part of field.split(/[\s,]+/)) {
    const tag = cleanTag(part);
    if (tag) tags.add(tag);
  }
  for (const match of body.matchAll(TAG)) tags.add(match[2].toLowerCase());
  return [...tags].slice(0, 10);
}

export type Piece = { type: "text" | "tag" | "mention" | "url"; value: string };

/** Splits post text into plain text, #tags, @mentions and links so the page can render them safely. */
export function piecesOf(body: string): Piece[] {
  const pieces: Piece[] = [];
  const pattern = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|(#[a-z0-9][a-z0-9_-]{0,31})|(@[a-z0-9][a-z0-9._-]{0,40})/gi;
  let last = 0;
  for (const match of body.matchAll(pattern)) {
    const index = match.index ?? 0;
    const before = index === 0 ? "" : body[index - 1];
    // A # or @ in the middle of a word (email, anchor) is just text.
    if ((match[2] || match[3]) && before && !/\s|\(/.test(before)) continue;
    if (index > last) pieces.push({ type: "text", value: body.slice(last, index) });
    pieces.push({ type: match[1] ? "url" : match[2] ? "tag" : "mention", value: match[0] });
    last = index + match[0].length;
  }
  if (last < body.length) pieces.push({ type: "text", value: body.slice(last) });
  return pieces;
}

export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });
}
