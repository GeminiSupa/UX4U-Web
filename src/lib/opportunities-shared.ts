/** Opportunities: names, addresses and timing. Pure logic, no server access. */

export const SOURCES = [
  { id: "reddit", label: "Reddit", searched: true },
  { id: "linkedin", label: "LinkedIn", searched: true },
  { id: "bluesky", label: "Bluesky", searched: true },
  { id: "facebook", label: "Facebook", searched: false },
  { id: "x", label: "X", searched: false },
  { id: "other", label: "Other", searched: false }
] as const;
export type Source = (typeof SOURCES)[number]["id"];
export const SEARCHED = SOURCES.filter((source) => source.searched);

export const OPPORTUNITY_STATUSES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "won", label: "Won" },
  { id: "dismissed", label: "Dismissed" }
] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number]["id"];

export function isOpportunityStatus(value: unknown): value is OpportunityStatus {
  return OPPORTUNITY_STATUSES.some((status) => status.id === value);
}

export const sourceLabel = (id: string) => SOURCES.find((source) => source.id === id)?.label || "Other";

export const DEFAULT_SERVICES =
  "websites and online shops, web apps, mobile apps, AI agents and chatbots, computer vision, business automation, SEO, Meta ads";
export const DEFAULT_PHRASES = [
  "looking for a web developer",
  "looking for a developer",
  "need a web designer",
  "need a website",
  "need an app developer",
  "recommend a web developer",
  "need a chatbot",
  "looking for an SEO",
  "need help with automation",
  "our developer disappeared"
].join("\n");
export const DEFAULT_AVOID = "unpaid or equity-only work, full-time employee jobs, students' homework";

/** Posts older than this are left out: the person has usually hired someone by then. */
export const MAX_AGE_DAYS = 45;

export type PostRef = { source: Source; key: string; url: string; /** False for a profile, a group page and so on. */ post: boolean };

const TRACKING = /^(utm_|fbclid$|gclid$|igsh|ref$|ref_src$|rcm$|trk|mibextid$|share_id$|rdid$|si$)/i;

/** Recognises one post however its link was copied, so it is saved only once. */
export function postRef(value: string): PostRef | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  const under = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  const path = url.pathname;

  if (under("reddit.com")) {
    const found = path.match(/^\/(?:(r|user)\/([^/]+)\/)?comments\/([a-z0-9]+)/i);
    if (found) {
      const place = found[2] ? `${found[1].toLowerCase()}/${found[2]}/` : "";
      return { source: "reddit", key: `reddit:${found[3].toLowerCase()}`, url: `https://www.reddit.com/${place}comments/${found[3]}/`, post: true };
    }
  }
  if (under("linkedin.com")) {
    const id = path.match(/(?:activity|ugcPost|share)[-:](\d{10,})/i)?.[1] || decodeURIComponentSafe(path).match(/(?:activity|ugcPost|share)[-:](\d{10,})/i)?.[1];
    if (id) return { source: "linkedin", key: `linkedin:${id}`, url: `https://www.linkedin.com${path}`, post: true };
  }
  if (under("bsky.app")) {
    const found = path.match(/^\/profile\/([^/]+)\/post\/([^/]+)/);
    if (found) return { source: "bluesky", key: `bluesky:${found[2]}`, url: `https://bsky.app/profile/${found[1]}/post/${found[2]}`, post: true };
  }
  if (under("x.com") || under("twitter.com")) {
    const found = path.match(/^\/([^/]+)\/status\/(\d+)/);
    if (found) return { source: "x", key: `x:${found[2]}`, url: `https://x.com/${found[1]}/status/${found[2]}`, post: true };
  }

  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  url.hash = "";
  const source: Source = under("reddit.com") || host === "redd.it" ? "reddit"
    : under("linkedin.com") || host === "lnkd.in" ? "linkedin"
    : under("bsky.app") ? "bluesky"
    : under("facebook.com") || host === "fb.watch" || host === "fb.com" ? "facebook"
    : under("x.com") || under("twitter.com") ? "x"
    : "other";
  return { source, key: url.toString().replace(/\/$/, "").slice(0, 1000), url: url.toString().slice(0, 2000), post: source === "facebook" || source === "other" };
}

function decodeURIComponentSafe(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Phones often put the link inside the shared words. */
export function splitShared(parts: (string | undefined)[]) {
  const all = parts.map((part) => (part || "").trim()).filter(Boolean).join("\n");
  const url = all.match(/https?:\/\/[^\s<>"']+/i)?.[0] || "";
  const words = [...new Set(all.replaceAll(url || "\0", " ").split("\n").map((line) => line.trim()).filter(Boolean))].join("\n");
  return { url, words };
}

/** Accepts only a real calendar day that is not in the future. */
export function postedDay(value: unknown, now = Date.now()) {
  const day = String(value || "").match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (!day) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day || time > now + 86400000) return null;
  return day;
}

export function tooOld(day: string | null, now = Date.now()) {
  return Boolean(day) && now - Date.parse(`${day}T00:00:00Z`) > MAX_AGE_DAYS * 86400000;
}

/**
 * The schedule calls four times a day, and Vercel may start each call up to an hour late.
 * These gaps are short enough for every wanted call and long enough to skip the others.
 */
export function minGapHours(checksPerDay: number) {
  return checksPerDay === 4 ? 4 : checksPerDay === 2 ? 10 : checksPerDay === 1 ? 20 : Infinity;
}
