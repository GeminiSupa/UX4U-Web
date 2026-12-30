/** Content studio rules with no server dependencies: safe on client and server, and tested directly. */

export const STAGES = [
  { id: "idea", label: "Ideas", one: "Idea", hint: "Rough ideas and empty slots", tint: "#fdf3d3", dot: "#d9a514" },
  { id: "writing", label: "Writing", one: "Writing", hint: "Hook, outline, storyboard", tint: "#e4effb", dot: "#2f7fd0" },
  { id: "review", label: "Review", one: "In review", hint: "Waiting for a yes", tint: "#efe7fb", dot: "#7a52c7" },
  { id: "ready", label: "Ready", one: "Ready to make", hint: "Approved. Make it and post it", tint: "#e2f3e8", dot: "#0f7a56" },
  { id: "posted", label: "Posted", one: "Posted", hint: "Live", tint: "#ecefee", dot: "#56646e" }
] as const;
export type Stage = (typeof STAGES)[number]["id"];

export const KINDS = [
  { id: "reel", label: "Reel", tint: "#fde8e2", dot: "#cf4f2e" },
  { id: "carousel", label: "Carousel", tint: "#efe7fb", dot: "#7a52c7" },
  { id: "post", label: "Post", tint: "#e4effb", dot: "#2f7fd0" },
  { id: "blog", label: "Blog", tint: "#e2f3e8", dot: "#0f7a56" }
] as const;
export type Kind = (typeof KINDS)[number]["id"];

export const PLATFORMS = [
  { id: "instagram", label: "Instagram", limit: 2200, upload: "https://www.instagram.com/" },
  { id: "tiktok", label: "TikTok", limit: 2200, upload: "https://www.tiktok.com/tiktokstudio/upload" },
  { id: "youtube", label: "YouTube", limit: 5000, upload: "https://studio.youtube.com/" },
  { id: "facebook", label: "Facebook", limit: 63206, upload: "https://www.facebook.com/" },
  { id: "linkedin", label: "LinkedIn", limit: 3000, upload: "https://www.linkedin.com/feed/" }
] as const;
export type Platform = (typeof PLATFORMS)[number]["id"];

export type Brand = {
  id: string;
  name: string;
  color: string;
  accounts: Partial<Record<Platform, string>>;
  drive_url: string;
  voice: string;
  archived: boolean;
  position: number;
};

export type Piece = {
  id: string;
  brand_id: string;
  kind: Kind;
  stage: Stage;
  title: string;
  idea: string;
  hook: string;
  outline: string;
  script: string;
  caption: string;
  hashtags: string;
  reference_url: string;
  visuals_url: string;
  platforms: Platform[];
  posted: Partial<Record<Platform, string>>;
  due_on: string | null;
  assignee_id: string | null;
  assignee_name: string;
  created_by: string | null;
  created_by_name: string;
  returned: boolean;
  submitted_at: string | null;
  approved_at: string | null;
  approved_by_name: string;
  posted_at: string | null;
  position: number;
  updated_by_name: string;
  created_at: string;
  updated_at: string;
};

export type Scene = { id: string; at: string; words: string; visual: string; position: number };
export type Note = { id: string; spot: string; user_id: string | null; user_name: string; body: string; done_at: string | null; done_by_name: string; created_at: string };
export type PieceFile = { id: string; name: string; type: string; size: number; user_id: string | null; user_name: string; created_at: string };
export type PieceEvent = { id: number; user_name: string; kind: string; detail: string; created_at: string };
export type Here = { id: string; name: string; at: string };
export type PieceState = { item: Piece; scenes: Scene[]; notes: Note[]; files: PieceFile[]; events: PieceEvent[]; here: Here[] };

/** What a board card, a day in the week and a tracker row need. */
export type PieceCard = Pick<
  Piece,
  "id" | "brand_id" | "kind" | "stage" | "title" | "hook" | "due_on" | "assignee_id" | "assignee_name" | "returned" | "submitted_at" | "approved_at" | "posted_at" | "position" | "updated_at"
> & { openNotes: number };

export const isStage = (value: unknown): value is Stage => STAGES.some((stage) => stage.id === value);
export const isKind = (value: unknown): value is Kind => KINDS.some((kind) => kind.id === value);
export const isPlatform = (value: unknown): value is Platform => PLATFORMS.some((platform) => platform.id === value);
export const stageOf = (id: string) => STAGES.find((stage) => stage.id === id) || STAGES[0];
export const kindOf = (id: string) => KINDS.find((kind) => kind.id === id) || KINDS[0];

export const nameOf = (piece: Pick<Piece, "title" | "kind">) => piece.title.trim() || `Empty ${kindOf(piece.kind).label.toLowerCase()} slot`;

/* ---------------------------------------------------------------- Sections */

export type TextField = "title" | "idea" | "hook" | "outline" | "script" | "caption" | "hashtags" | "reference_url" | "visuals_url";
export type Section = { field: "idea" | "hook" | "outline" | "script" | "caption" | "hashtags"; label: string; help: string; rows: number } | { field: "scenes"; label: string; help: string; rows: 0 };

const IDEA: Section = { field: "idea", label: "The idea", help: "What is it about, who is it for, what should they do after?", rows: 2 };
const OUTLINE: Section = { field: "outline", label: "Outline", help: "The order of the story: start, middle, end", rows: 3 };
const CAPTION: Section = { field: "caption", label: "Caption", help: "The text under the post", rows: 4 };
const TAGS: Section = { field: "hashtags", label: "Hashtags", help: "#mentalhealth #pakistan", rows: 1 };

const SECTIONS: Record<Kind, Section[]> = {
  reel: [
    IDEA,
    { field: "hook", label: "Hook line", help: "The first words. They decide if people keep watching", rows: 1 },
    OUTLINE,
    { field: "scenes", label: "Storyboard", help: "What is said and shown, second by second", rows: 0 },
    CAPTION,
    TAGS
  ],
  carousel: [
    IDEA,
    { field: "hook", label: "Hook line", help: "The words on the first slide", rows: 1 },
    { field: "scenes", label: "Slides", help: "The words and the picture on each slide", rows: 0 },
    CAPTION,
    TAGS
  ],
  post: [
    IDEA,
    { field: "hook", label: "Hook line", help: "The line that makes someone stop scrolling", rows: 1 },
    { field: "script", label: "Words on the picture", help: "Exactly what the design should say", rows: 3 },
    CAPTION,
    TAGS
  ],
  blog: [
    IDEA,
    { field: "hook", label: "Headline", help: "Try two or three and let the reviewer choose", rows: 1 },
    OUTLINE,
    { field: "script", label: "Draft", help: "Write the article here", rows: 12 },
    { field: "caption", label: "Short summary", help: "One or two sentences for search results and social posts", rows: 2 }
  ]
};

/** The sections of a type, plus any other section that already has text, so changing the type never hides work. */
export function sectionsFor(kind: Kind, piece: Partial<Pick<Piece, "outline" | "script" | "hashtags">>, sceneCount: number): Section[] {
  const own = SECTIONS[kind];
  const has = (field: string) => own.some((section) => section.field === field);
  const extra: Section[] = [];
  if (!has("outline") && piece.outline) extra.push(OUTLINE);
  if (!has("script") && piece.script) extra.push({ field: "script", label: "Draft", help: "", rows: 3 });
  if (!has("scenes") && sceneCount) extra.push({ field: "scenes", label: "Storyboard", help: "", rows: 0 });
  if (!has("hashtags") && piece.hashtags) extra.push(TAGS);
  return [...own, ...extra];
}

/** What a reviewer will miss. A reminder before sending, never a block. */
export function missingParts(piece: Piece, scenes: Scene[]) {
  return SECTIONS[piece.kind]
    .filter((section) => section.field !== "idea" && section.field !== "hashtags" && section.field !== "outline")
    .filter((section) => (section.field === "scenes" ? !scenes.some((scene) => scene.words.trim() || scene.visual.trim()) : !piece[section.field].trim()))
    .map((section) => section.label.toLowerCase());
}

/* ---------------------------------------------------------------- Who may do what */

export const LOCKED = "This is approved, so the words are locked. Ask a manager to reopen it.";

/** Why a piece may not go to this stage, or "" when it may. */
export function moveProblem(from: Stage, to: Stage, manage: boolean) {
  if (from === to || manage) return "";
  if (to === "posted" && from === "ready") return "";
  if (from === "ready" || from === "posted") return "Only a manager can reopen approved work.";
  if (to === "ready" || to === "posted") return "Send it for review first. A manager approves it.";
  return "";
}

/* ---------------------------------------------------------------- Dates: the studio works on Pakistan time */

export function studioDay(at: Date | string = new Date()) {
  return new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
}

export function addDays(day: string, count: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
}

export function mondayOf(day: string) {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function dayLabel(day: string, options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

/** The writer's part is over once a piece is sent for review. */
export const writerDone = (stage: Stage) => stage !== "idea" && stage !== "writing";

export function dueWords(day: string | null, stage: Stage, today: string) {
  if (!day) return { text: "", tone: "none" as const };
  if (writerDone(stage)) return { text: dayLabel(day, { day: "numeric", month: "short" }), tone: "none" as const };
  if (day < today) return { text: `Late · ${dayLabel(day, { day: "numeric", month: "short" })}`, tone: "late" as const };
  if (day === today) return { text: "Due today", tone: "soon" as const };
  if (day === addDays(today, 1)) return { text: "Due tomorrow", tone: "soon" as const };
  return { text: `Due ${dayLabel(day)}`, tone: "none" as const };
}

/* ---------------------------------------------------------------- Links and sample videos */

export function cleanUrl(value: string) {
  const text = value.trim();
  if (!text) return "";
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

/** "1:05", "65" or "1m5s" in seconds. */
export function seconds(value: string) {
  const text = value.trim().toLowerCase();
  const clock = text.match(/^(?:(\d+):)?(\d{1,3}):(\d{1,2})(?!\d)/);
  if (clock) return Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  const spelled = text.match(/^(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s?(?:ec)?)?/);
  if (spelled && (spelled[1] || spelled[2])) return Number(spelled[1] || 0) * 60 + Number(spelled[2] || 0);
  return null;
}

export const clock = (total: number) => `${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, "0")}`;

export type Player = { src: string; tall: boolean; seek: boolean };

/** How to play a sample video inside the page. Null when the website does not allow it: then it is only a link. */
export function playerFor(link: string): Player | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
    const tall = parts[0] === "shorts";
    const id = host === "youtu.be" ? parts[0] : ["shorts", "embed", "live"].includes(parts[0]) ? parts[1] : url.searchParams.get("v");
    return id && /^[\w-]{6,20}$/.test(id) ? { src: `https://www.youtube-nocookie.com/embed/${id}`, tall, seek: true } : null;
  }
  if (host === "tiktok.com") {
    const id = parts[parts.indexOf("video") + 1];
    return parts.includes("video") && /^\d{8,25}$/.test(id || "") ? { src: `https://www.tiktok.com/player/v1/${id}`, tall: true, seek: false } : null;
  }
  if (host === "instagram.com") {
    const at = parts.findIndex((part) => ["reel", "reels", "p"].includes(part));
    const id = at >= 0 ? parts[at + 1] : "";
    return id && /^[\w-]{5,40}$/.test(id) ? { src: `https://www.instagram.com/${parts[at] === "p" ? "p" : "reel"}/${id}/embed/`, tall: true, seek: false } : null;
  }
  if (host === "drive.google.com") {
    const id = parts[0] === "file" && parts[1] === "d" ? parts[2] : "";
    return id && /^[\w-]{10,120}$/.test(id) ? { src: `https://drive.google.com/file/d/${id}/preview`, tall: false, seek: false } : null;
  }
  return null;
}

/* ---------------------------------------------------------------- Files */

export const FILE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
export const FILE_MAX = 25 * 1024 * 1024;

export function fileProblem(type: string, size: number) {
  if (type.startsWith("video/")) return "Videos are too big to keep here. Put it in Google Drive and paste the link.";
  if (!(type in FILE_TYPES)) return "Use a PDF or a picture (JPG, PNG, WebP, GIF).";
  if (!size) return "That file is empty.";
  if (size > FILE_MAX) return "Files can be up to 25 MB. Put bigger ones in Google Drive and paste the link.";
  return "";
}

export const sizeLabel = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Caption and hashtags as they are pasted into a network. */
export const postText = (piece: Pick<Piece, "caption" | "hashtags">) => [piece.caption.trim(), piece.hashtags.trim()].filter(Boolean).join("\n\n");

/** Sticky note colours. The same person always gets the same one. */
const PAPER = ["#fff1b8", "#ffdcd1", "#d9ecff", "#e6dcfb", "#d8f0dd"];
export function noteColor(who: string) {
  let sum = 0;
  for (const char of who) sum = (sum * 31 + char.charCodeAt(0)) % 9973;
  return PAPER[sum % PAPER.length];
}
