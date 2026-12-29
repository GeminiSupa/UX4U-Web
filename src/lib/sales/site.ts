import "server-only";
import { lookup, resolveMx } from "node:dns/promises";
import { isIP } from "node:net";
import { htmlToText } from "../mail-text";
import { companyDomain, type FoundEmail } from "./shared";

/**
 * Reads a company's own public pages: the words, the published addresses and a few facts that can be measured.
 * Follows robots.txt, reads at most a handful of pages, and never opens an address on a private network.
 */

const AGENT = "UX4USalesDesk/1.0 (+https://www.ux4u.site)";
const MAX_BYTES = 1_500_000;
const PAGE_TIMEOUT = 9000;
const EMAIL = /[a-zA-Z0-9][a-zA-Z0-9._%+-]{0,63}@(?:[a-zA-Z0-9-]{1,63}\.){1,4}[a-zA-Z]{2,24}/g;
const FILE_ENDING = /\.(png|jpe?g|gif|svg|webp|avif|css|js|mjs|ico|woff2?)$/i;

export type SitePage = { url: string; text: string };
export type SiteRead = {
  website: string;
  title: string;
  description: string;
  pages: SitePage[];
  emails: FoundEmail[];
  /** Measured by this server, true at the time of reading. */
  checks: string[];
};

export class SiteError extends Error {}

const localTests = () => process.env.NODE_ENV !== "production" && process.env.SALES_LAB === "1";

function privateAddress(ip: string) {
  if (ip.includes(":")) {
    const low = ip.toLowerCase();
    const mapped = low.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
    if (mapped) return privateAddress(mapped);
    return low === "::" || low === "::1" || /^(f[cd]|fe[89ab]|ff|::ffff:|64:ff9b)/.test(low);
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
}

/** Links come from strangers' pages and from AI answers, so each one is checked before it is opened. */
async function checkAddress(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SiteError("Not a web address.");
  if (localTests()) return;
  if (url.port && !["80", "443"].includes(url.port)) throw new SiteError("Not a normal web address.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) throw new SiteError("Not a company website.");
  const found = await lookup(host, { all: true }).catch(() => []);
  if (!found.length) throw new SiteError("The website address does not exist.");
  if (found.some((item) => privateAddress(item.address))) throw new SiteError("Not a public website.");
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
  }
  if (size >= MAX_BYTES) await reader.cancel().catch(() => undefined);
  return Buffer.concat(parts).toString("utf8");
}

async function open(address: string, accept: string) {
  let url = new URL(address);
  for (let hop = 0; hop < 5; hop += 1) {
    await checkAddress(url);
    const started = Date.now();
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(PAGE_TIMEOUT),
      headers: { "User-Agent": AGENT, Accept: accept, "Accept-Language": "en;q=0.9,*;q=0.5" },
      cache: "no-store"
    }).catch(() => {
      throw new SiteError("The website did not answer.");
    });
    const next = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
    if (!next) return { response, url: url.toString(), wait: Date.now() - started };
    await response.body?.cancel().catch(() => undefined);
    url = new URL(next, url);
  }
  throw new SiteError("The website keeps redirecting.");
}

type Robots = (path: string) => boolean;

/** Rules for everyone ("*") or for this reader. The longest matching rule wins, as search engines do it. */
export function parseRobots(text: string): Robots {
  const rules: { allow: boolean; path: string }[] = [];
  let applies = false;
  let inAgents = false;
  for (const raw of text.slice(0, 200_000).split(/\r?\n/)) {
    const [, name = "", value = ""] = raw.replace(/#.*$/, "").trim().match(/^([a-z-]+)\s*:\s*(.*)$/i) || [];
    const key = name.toLowerCase();
    if (key === "user-agent") {
      const mine = value === "*" || value.toLowerCase().startsWith("ux4usalesdesk");
      applies = inAgents ? applies || mine : mine;
      inAgents = true;
    } else if (key) {
      inAgents = false;
      if (applies && value && (key === "disallow" || key === "allow")) rules.push({ allow: key === "allow", path: value });
    }
  }
  const matches = (rule: string, path: string) => {
    const end = rule.endsWith("$");
    const parts = (end ? rule.slice(0, -1) : rule).split("*");
    let at = 0;
    for (const [index, part] of parts.entries()) {
      const found = index === 0 ? (path.startsWith(part) ? 0 : -1) : path.indexOf(part, at);
      if (found < 0) return false;
      at = found + part.length;
    }
    return !end || at === path.length || parts.at(-1) === "";
  };
  return (path) => {
    const best = rules.filter((rule) => matches(rule.path, path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
    return best ? best.allow : true;
  };
}

async function robotsFor(origin: string): Promise<Robots> {
  try {
    const { response } = await open(`${origin}/robots.txt`, "text/plain");
    if (!response.ok || /html/i.test(response.headers.get("content-type") || "")) {
      await response.body?.cancel().catch(() => undefined);
      return () => true;
    }
    return parseRobots(await readLimited(response));
  } catch {
    return () => true;
  }
}

const decode = (value: string) => value.replace(/&amp;/g, "&").replace(/&#0?39;|&#x27;|&apos;/gi, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").trim();
const safeDecode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export function emailsIn(html: string, text: string) {
  const found = new Set<string>();
  for (const match of html.matchAll(/mailto:([^"'?>\s&]{3,200})/gi)) {
    for (const email of safeDecode(match[1]).match(EMAIL) || []) found.add(email.toLowerCase());
  }
  for (const email of text.match(EMAIL) || []) found.add(email.toLowerCase());
  return [...found].filter((email) => !FILE_ENDING.test(email) && !/@(example|sentry|wixpress|domain|email|yourdomain|company)\./.test(email)).slice(0, 30);
}

/** Pages most likely to say what the company does and how to reach it. */
export function usefulLinks(html: string, base: string, limit: number) {
  const scored = new Map<string, number>();
  const home = companyDomain(base);
  for (const match of html.matchAll(/<a\b[^>]{0,2000}?href\s*=\s*["']([^"'#]{1,500})/gi)) {
    let url: URL;
    try {
      url = new URL(decode(match[1]), base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || companyDomain(url.origin) !== home || FILE_ENDING.test(url.pathname) || /\.(pdf|zip|docx?|xlsx?)$/i.test(url.pathname)) continue;
    const path = safeDecode(url.pathname).toLowerCase();
    if (path === "/" || path.length < 2) continue;
    const score = /contact|kontakt|contacto|contato/.test(path) ? 5 : /about|team|who-we|our-story|equipo|propos/.test(path) ? 4 : /service|product|solution|pricing|menu|what-we/.test(path) ? 3 : /impressum|imprint|legal-notice|mentions/.test(path) ? 2 : 0;
    if (!score) continue;
    const key = `${url.origin}${url.pathname}`;
    scored.set(key, Math.max(scored.get(key) || 0, score - path.split("/").length * 0.1));
  }
  return [...scored].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([url]) => url);
}

/** Facts that need no opinion. Each one is worded so it stays true if the reader checks it. */
export function measure(html: string, page: { url: string; wait: number }, text: string, now = new Date()) {
  const checks: string[] = [];
  if (page.url.startsWith("http://")) checks.push("The website opens without a secure (https) connection.");
  if (!/<meta[^>]{0,200}name\s*=\s*["']?viewport/i.test(html)) checks.push("The home page has no mobile viewport setting, so phones show it as a shrunken desktop page.");
  if (page.wait > 3500) checks.push("The home page's server took more than 3 seconds to answer when I opened it.");
  if (!/<meta[^>]{0,300}name\s*=\s*["']?description/i.test(html)) checks.push("The home page has no meta description, so Google picks its own text for the search result.");
  const years = [...text.matchAll(/(?:©|\(c\)|copyright)\s{0,3}(?:20\d\d\s?[-–]\s?)?(20\d\d)/gi)].map((match) => Number(match[1]));
  const last = years.length ? Math.max(...years) : 0;
  if (last && last < now.getFullYear() - 1) checks.push(`The copyright line on the home page still says ${last}.`);
  return checks;
}

export async function readSite(website: string, maxPages = 4): Promise<SiteRead> {
  const start = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
  const robots = await robotsFor(start.origin);
  if (!robots(start.pathname)) throw new SiteError("The website asks not to be read by robots.");
  let home = await open(start.toString(), "text/html").catch((error) => {
    // Some small sites only answer without https.
    if (start.protocol === "https:" && error instanceof SiteError && error.message.includes("did not answer")) return open(start.toString().replace("https:", "http:"), "text/html");
    throw error;
  });
  if (!home.response.ok) throw new SiteError(`The website answered with an error (${home.response.status}).`);
  if (!/html/i.test(home.response.headers.get("content-type") || "text/html")) throw new SiteError("The address is not a web page.");
  const html = await readLimited(home.response);
  const text = htmlToText(html);
  const title = decode(html.match(/<title[^>]{0,200}>([^<]{1,300})/i)?.[1] || "").replace(/\s+/g, " ").slice(0, 200);
  const description = decode(html.match(/<meta[^>]{0,200}name\s*=\s*["']description["'][^>]{0,50}content\s*=\s*["']([^"']{1,600})/i)?.[1] || "").slice(0, 400);
  const emails = new Map<string, string>();
  const keep = (source: string, words: string, page: string) => emailsIn(source, words).forEach((email) => emails.has(email) || emails.set(email, page));
  keep(html, text, home.url);
  const pages: SitePage[] = [{ url: home.url, text: text.slice(0, 9000) }];

  const more = usefulLinks(html, home.url, maxPages - 1).filter((url) => robots(new URL(url).pathname));
  const rest = await Promise.allSettled(
    more.map(async (url) => {
      const { response, url: final } = await open(url, "text/html");
      if (!response.ok || companyDomain(final) !== companyDomain(home.url)) {
        await response.body?.cancel().catch(() => undefined);
        return null;
      }
      const source = await readLimited(response);
      return { url: final, source, text: htmlToText(source) };
    })
  );
  for (const item of rest) {
    if (item.status !== "fulfilled" || !item.value) continue;
    keep(item.value.source, item.value.text, item.value.url);
    pages.push({ url: item.value.url, text: item.value.text.slice(0, 6000) });
  }
  return {
    website: new URL(home.url).origin,
    title,
    description,
    pages,
    emails: [...emails].map(([email, page]) => ({ email, page })),
    checks: measure(html, home, text)
  };
}

const mxKnown = new Map<string, boolean>();

/** True when the address's domain accepts mail. An unanswered question counts as unknown, not as no. */
export async function acceptsMail(email: string): Promise<boolean | null> {
  const domain = email.split("@")[1]?.toLowerCase() || "";
  if (localTests()) return !domain.startsWith("nomail");
  const known = mxKnown.get(domain);
  if (known !== undefined) return known;
  try {
    const records = await resolveMx(domain);
    // A single empty record is how a domain says it takes no mail at all.
    const ok = records.some((record) => record.exchange && record.exchange !== ".");
    mxKnown.set(domain, ok);
    return ok;
  } catch (error) {
    const code = (error as { code?: string }).code || "";
    if (code === "ENOTFOUND" || code === "ENODATA") {
      mxKnown.set(domain, false);
      return false;
    }
    return null;
  }
}
