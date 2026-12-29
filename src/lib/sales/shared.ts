/** Sales rep: the rules. Pure logic with no server access, so every rule can be tested on its own. */

export const PROSPECT_STATUSES = {
  found: "Found",
  working: "Being read",
  review: "Needs approval",
  ready: "Approved",
  contacted: "Written to",
  replied: "Answered",
  interested: "Interested",
  won: "Won",
  later: "Later",
  finished: "No answer",
  declined: "Said no",
  skipped: "Left out",
  bounced: "Address failed",
  failed: "Problem"
} as const;
export type ProspectStatus = keyof typeof PROSPECT_STATUSES;

export type Fact = { id: string; text: string; source: string; kind: "site" | "check" };

export type SalesSettings = {
  website: string;
  company: string;
  offer: string;
  problems: string;
  proof: string;
  answers: string;
  avoid: string;
  /** Groups of likely buyers, suggested when the website was read. */
  audiences: { name: string; audience: string }[];
  tone: string;
  signer_name: string;
  signer_title: string;
  postal_address: string;
  booking_url: string;
  sending_on: boolean;
  sending_from: string;
  stopped_reason: string;
  daily_cap: number;
  research_cap: number;
  answer_mode: "draft" | "auto";
  locked_until: string;
  last_run_at: string | null;
  last_result: string;
  last_error: string;
};

export type Campaign = {
  id: string;
  name: string;
  audience: string;
  places: string;
  offer: string;
  sources: string[];
  map_category: string;
  mode: "review" | "auto";
  status: "active" | "paused" | "done";
  min_score: number;
  max_companies: number;
  followups: number;
  find_count: number;
  empty_finds: number;
  last_find_at: string;
  find_note: string;
  created_at: string;
};

export type Prospect = {
  id: string;
  campaign_id: string;
  domain: string;
  website: string;
  company: string;
  why_found: string;
  country: string;
  city: string;
  timezone: string;
  language: string;
  email: string;
  email_source: string;
  contact_name: string;
  contact_role: string;
  score: number;
  reason: string;
  facts: Fact[];
  angle: string;
  status: ProspectStatus;
  status_note: string;
  tries: number;
  mailbox: string;
  auto_answers: number;
  later_on: string | null;
  lead_id: string | null;
  created_at: string;
  updated_at: string;
};

export type SalesEmail = {
  id: string;
  campaign_id: string;
  prospect_id: string;
  direction: "out" | "in";
  kind: "step" | "answer" | "reply" | "auto_reply" | "bounce";
  step: number;
  subject: string;
  body: string;
  status: "draft" | "ready" | "sending" | "sent" | "failed" | "unknown" | "canceled" | "received";
  warnings: string[];
  send_after: string | null;
  mailbox: string;
  from_email: string;
  message_id: string;
  error: string;
  intent: string;
  summary: string;
  handled: boolean;
  sent_at: string | null;
  created_at: string;
};

export const SOURCES = [
  { id: "web", label: "Web search", hint: "AI searches the web for companies that match" },
  { id: "map", label: "Map listings", hint: "Local businesses from OpenStreetMap" },
  { id: "leads", label: "My Leads list", hint: "Saved leads that have a website and were not contacted" }
] as const;

/* ---------------------------------------------------------------- Addresses */

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.uk", "ymail.com", "hotmail.com", "outlook.com", "live.com", "msn.com",
  "icloud.com", "me.com", "aol.com", "gmx.com", "gmx.net", "proton.me", "protonmail.com", "zoho.com", "mail.com", "yandex.com"
]);
export const isFreeMail = (domain: string) => FREE_MAIL.has(domain.toLowerCase());
export const mailDomain = (email: string) => email.trim().toLowerCase().split("@")[1] || "";

/** Second-level endings such as co.uk, so "shop.example.co.uk" becomes "example.co.uk". */
const DOUBLE_ENDING = /^(co|com|net|org|gov|edu|ac|gob|gen|or|ne|web|biz|info)\.[a-z]{2}$/;
/** Hosts where every customer has their own subdomain: those are separate companies. */
const SHARED_HOSTS = /\.(myshopify\.com|wixsite\.com|wordpress\.com|squarespace\.com|webflow\.io|blogspot\.com|github\.io|vercel\.app|netlify\.app|business\.site|godaddysites\.com|weebly\.com)$/;

export function companyDomain(website: string) {
  try {
    const host = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    if (!/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(host)) return "";
    if (SHARED_HOSTS.test(host)) return host;
    const parts = host.split(".");
    const keep = DOUBLE_ENDING.test(parts.slice(-2).join(".")) ? 3 : 2;
    return parts.slice(-keep).join(".");
  } catch {
    return "";
  }
}

/** Directories, social networks and marketplaces: never the company's own site. */
const NOT_A_COMPANY = new Set([
  "facebook.com", "instagram.com", "linkedin.com", "twitter.com", "x.com", "youtube.com", "tiktok.com", "pinterest.com", "reddit.com", "wikipedia.org",
  "yelp.com", "yell.com", "tripadvisor.com", "trustpilot.com", "google.com", "bing.com", "apple.com", "amazon.com", "ebay.com", "etsy.com", "booking.com",
  "opentable.com", "clutch.co", "g2.com", "capterra.com", "crunchbase.com", "glassdoor.com", "indeed.com", "yellowpages.com", "bbb.org", "foursquare.com",
  "openstreetmap.org", "medium.com", "github.com", "zomato.com", "ubereats.com", "doordash.com", "foodpanda.pk", "linktr.ee", "wa.me", "bit.ly"
]);
export const isCompanySite = (domain: string) => Boolean(domain) && !NOT_A_COMPANY.has(domain);

const BLOCKED_LOCAL =
  /^(no-?reply|do-?not-?reply|abuse|postmaster|mailer-daemon|webmaster|hostmaster|privacy|gdpr|dpo|legal|careers?|jobs?|hr|recruit(ing|ment)?|cv|press|media|security|unsubscribe|billing|invoices?|accounts?|payroll|complaints?|example|test|user|name|your-?name|your-?email|email|john\.?doe|jane\.?doe)$/;
const GENERAL_LOCAL = ["info", "hello", "contact", "office", "sales", "enquiries", "enquiry", "inquiries", "inquiry", "admin", "mail", "team", "hi", "reception", "bookings", "reservations", "support", "marketing"];

export type FoundEmail = { email: string; page: string };

/**
 * Picks the best published address: the company's own domain first, then a person or the general inbox.
 * Addresses are only ever read from the site. None are guessed.
 */
export function pickEmail(found: FoundEmail[], domain: string, contactName = ""): FoundEmail | null {
  const names = contactName.toLowerCase().split(/\s+/).filter((part) => part.length > 2);
  const scored = found
    .map((item) => {
      const [local, host] = item.email.toLowerCase().split("@");
      if (!local || !host || BLOCKED_LOCAL.test(local)) return null;
      const own = companyDomain(host) === domain;
      // A different company's address, such as the web designer credited in the footer.
      if (!own && !isFreeMail(host)) return null;
      const general = GENERAL_LOCAL.indexOf(local);
      const score = (own ? 100 : 0) + (names.some((name) => local.includes(name)) ? 50 : general >= 0 ? 40 - general : 10);
      return { item, score };
    })
    .filter((row): row is { item: FoundEmail; score: number } => Boolean(row))
    .sort((a, b) => b.score - a.score);
  return scored[0] ? { ...scored[0].item, email: scored[0].item.email.toLowerCase() } : null;
}

/** Sites that ask not to be sent offers are left alone. In Canada and Australia this also decides whether writing is allowed. */
export function refusesOffers(text: string) {
  return /\bno (unsolicited|cold|sales|marketing|commercial)\b[^.]{0,40}\b(e-?mails?|messages?|offers?|calls?|contact|solicitation|enquir\w+|inquir\w+)|\bno (solicitation|soliciting|spam)\b|\bdo not (send|contact)[^.]{0,30}\b(unsolicited|marketing|sales|offers?)|\bunsolicited\b[^.]{0,60}\b(not (accepted|welcome)|will be (deleted|ignored|reported))/i.test(text);
}

/* ---------------------------------------------------------------- Countries */

export type CountryRule = "auto" | "person" | "blocked";

/** Business email also needs permission first here, or the safe reading of the law says so. */
const NEEDS_CONSENT = new Set(["DE", "AT", "CH", "IT", "ES", "PL", "DK", "GR", "CZ", "SK", "LT", "RO", "BG", "CY", "TR", "CN", "RU", "BY", "KR"]);
/** Opt-out countries, where a person need not look at every company first. */
const OPT_OUT = new Set(["US", "PK", "FR", "IE", "EE"]);

/** Every other country, and an unknown one, needs a person to approve each email. */
export function ruleFor(countries: string[]): CountryRule {
  const known = [...new Set(countries.map((code) => code.trim().toUpperCase()).filter((code) => /^[A-Z]{2}$/.test(code)))];
  if (known.some((code) => NEEDS_CONSENT.has(code))) return "blocked";
  return known.length && known.every((code) => OPT_OUT.has(code)) ? "auto" : "person";
}

const TLD_COUNTRY: Record<string, string> = { uk: "GB", eu: "" };
/** Endings that are country codes on paper but are sold to everyone. */
const GENERIC_CC = new Set(["io", "ai", "co", "me", "tv", "cc", "ws", "fm", "gg", "sh", "to", "ly", "so", "la", "vc", "ac", "am", "im", "is"]);

export function domainCountry(domain: string) {
  const ending = domain.split(".").pop() || "";
  if (ending.length !== 2 || GENERIC_CC.has(ending)) return "";
  return TLD_COUNTRY[ending] ?? ending.toUpperCase();
}

export function countryName(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

/* ---------------------------------------------------------------- Timing */

const COUNTRY_ZONE: Record<string, string> = {
  US: "America/New_York", CA: "America/Toronto", GB: "Europe/London", IE: "Europe/Dublin", FR: "Europe/Paris", NL: "Europe/Amsterdam", BE: "Europe/Brussels",
  SE: "Europe/Stockholm", NO: "Europe/Oslo", FI: "Europe/Helsinki", EE: "Europe/Tallinn", PT: "Europe/Lisbon", AE: "Asia/Dubai", SA: "Asia/Riyadh", QA: "Asia/Qatar",
  KW: "Asia/Kuwait", BH: "Asia/Bahrain", OM: "Asia/Muscat", PK: "Asia/Karachi", IN: "Asia/Kolkata", SG: "Asia/Singapore", MY: "Asia/Kuala_Lumpur",
  AU: "Australia/Sydney", NZ: "Pacific/Auckland", ZA: "Africa/Johannesburg", KE: "Africa/Nairobi", NG: "Africa/Lagos", EG: "Africa/Cairo", JO: "Asia/Amman"
};
/** Friday and Saturday are the weekend. */
const FRIDAY_WEEKEND = new Set(["SA", "KW", "QA", "BH", "OM", "EG", "JO"]);
/** Hardly anyone reads offers on these days. */
const QUIET_DAYS = new Set(["12-24", "12-25", "12-26", "12-31", "1-1"]);
const OPEN_HOUR = 9;
const CLOSE_HOUR = 16;

export function validZone(zone: string, country = "") {
  try {
    if (zone && zone.includes("/")) {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      return zone;
    }
  } catch {
    // Fall through to the country.
  }
  return COUNTRY_ZONE[country] || "UTC";
}

function localParts(at: Date, zone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", month: "numeric", day: "numeric", hour: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return { day: get("weekday"), date: `${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

/** True during office hours on a working day where the company is. */
export function inOfficeHours(at: Date, zone: string, country = "") {
  const { day, date, hour } = localParts(at, zone);
  if (QUIET_DAYS.has(date)) return false;
  const weekend = FRIDAY_WEEKEND.has(country) ? ["Fri", "Sat"] : ["Sat", "Sun"];
  return !weekend.includes(day) && hour >= OPEN_HOUR && hour < CLOSE_HOUR;
}

/** The first moment from `from` on that falls in the company's office hours. */
export function nextOfficeTime(from: Date, zone: string, country = "") {
  let at = new Date(from);
  for (let step = 0; step < 24 * 4 * 8; step += 1) {
    if (inOfficeHours(at, zone, country)) return at;
    // Quarter hours, because some time zones are offset by 30 or 45 minutes.
    at = new Date((Math.floor(at.getTime() / 900000) + 1) * 900000);
  }
  return at;
}

/** Days to wait before follow-up 1, 2 and 3. */
export const FOLLOWUP_DAYS = [3, 5, 8];

/** A new mailbox starts small and grows, so mail providers learn to trust it. */
export function allowedToday(cap: number, firstSentAt: string | null, now = Date.now()) {
  const days = firstSentAt ? Math.max(0, Math.floor((now - Date.parse(firstSentAt)) / 86400000)) : 0;
  return Math.min(cap, 5 + days * 2);
}

/** Many failed addresses harm the sender's name quickly, so sending stops by itself. */
export function tooManyBounces(sent: number, bounced: number) {
  return bounced >= 3 && bounced / Math.max(sent, 1) > 0.05;
}

/* ---------------------------------------------------------------- What gets answered */

export const ANGLES = {
  noticed: { label: "Something we noticed", brief: "Open with one checked fact about their website or business that points to a problem we solve, and say what it may cost them. No drama." },
  similar: { label: "Similar work", brief: "If one item of our proof was made for the same trade as theirs, or solves the very same task, open with it and connect it to them with one checked fact. If not, which is common, leave our proof out and open with the fact: a restaurant app means nothing to a landlord." },
  idea: { label: "A concrete idea", brief: "Give one specific idea they could use even without us, based on a checked fact. Offer to show how it would look." },
  question: { label: "One short question", brief: "Very short. One checked fact and one easy question about how they handle that today. Under 60 words." }
} as const;
export type Angle = keyof typeof ANGLES;
export type AngleStat = { angle: string; sent: number; replied: number; good: number };

/** Gamma(shape >= 1) by Marsaglia and Tsang, enough for Beta sampling with whole counts. */
function gamma(shape: number, random: () => number): number {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const u1 = Math.max(random(), 1e-12);
    const x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * random());
    const v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(Math.max(random(), 1e-12)) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

/** Uses the opening that wins interest most often, while still trying the others now and then. */
export function chooseAngle(stats: AngleStat[], random: () => number = Math.random): Angle {
  let best: { angle: Angle; draw: number } | null = null;
  for (const angle of Object.keys(ANGLES) as Angle[]) {
    const row = stats.find((item) => item.angle === angle);
    const good = row?.good || 0;
    const a = gamma(1 + good, random);
    const b = gamma(1 + Math.max(0, (row?.sent || 0) - good), random);
    const draw = a / (a + b);
    if (!best || draw > best.draw) best = { angle, draw };
  }
  return best!.angle;
}

/* ---------------------------------------------------------------- Checking what was written */

const HYPE = /\b(guarantee[ds]?|100% free|act now|limited time|risk[- ]free|best price|click here|buy now|urgent|once in a lifetime|double your|skyrocket|game[- ]chang\w+|revolutioni[sz]e|unlock|supercharge)\b/i;
const FAKE_HISTORY = /\b(as (we )?discussed|following up on our (call|conversation|meeting|chat)|great (talking|speaking|meeting)|per our (call|conversation)|thanks for your (interest|time on))\b/i;
const GAP = /\[[^\]\n]{1,60}\]|\{\{?[^}\n]{1,60}\}?\}|<(name|company|first ?name)>/i;
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;

const numbers = (text: string) => (text.replace(LINK, " ").match(/\d[\d,.]*\d|\d/g) || []).map((value) => value.replace(/[,.](?=\d{3}\b)/g, "").replace(/[.,]+$/, ""));

/**
 * Finds what a careful person would stop: invented numbers, links nobody approved, unfilled gaps, a fake
 * earlier contact. `known` is everything the writer was allowed to use.
 */
export function problemsIn(mail: { subject: string; body: string }, options: { known: string; links: string[]; maxWords: number; minWords?: number; first?: boolean; sender?: string }) {
  const found: string[] = [];
  const all = `${mail.subject}\n${mail.body}`;
  const words = mail.body.split(/\s+/).filter(Boolean).length;
  if (words < (options.minWords ?? 12)) found.push("Too short to make sense.");
  if (words > options.maxWords) found.push(`Too long: ${words} words, the limit is ${options.maxWords}.`);
  if (GAP.test(all)) found.push(`Has an unfilled gap: ${all.match(GAP)![0]}`);
  const known = new Set(numbers(options.known));
  const invented = [...new Set(numbers(all))].filter((value) => !known.has(value) && !["1", "2", "3"].includes(value));
  if (invented.length) found.push(`Has a number that is not in the facts: ${invented.slice(0, 4).join(", ")}`);
  const allowed = options.links.filter(Boolean).map((link) => link.replace(/\/+$/, "").toLowerCase());
  const links = (all.match(LINK) || []).map((link) => link.replace(/[.,;:!?]+$/, "").replace(/\/+$/, ""));
  const strange = links.filter((link) => !allowed.includes(link.toLowerCase()));
  if (strange.length) found.push(`Has a link that was not approved: ${strange[0]}`);
  // "Lab Studio (Private) Limited" is still named by "Lab Studio".
  const sender = (options.sender || "").split(/\s*[,(]|\s+(?:ltd|limited|llc|inc|gmbh|pvt)\b/i)[0].trim();
  if (options.first && sender && !mail.body.toLowerCase().includes(sender.toLowerCase())) found.push(`Does not say that ${sender} is writing.`);
  if (options.first && links.length > 1) found.push("Has more than one link.");
  const hype = all.match(HYPE);
  if (hype) found.push(`Sounds like an advert: "${hype[0]}"`);
  const fake = all.match(FAKE_HISTORY);
  if (fake) found.push(`Pretends there was earlier contact: "${fake[0]}"`);
  if (options.first && /^\s*(re|fw|fwd)\s*:/i.test(mail.subject)) found.push("The subject pretends to be an answer.");
  if (mail.subject.length > 70) found.push("The subject is longer than 70 characters.");
  if (/[A-Z]{5,}/.test(mail.subject.replace(/[^A-Za-z ]/g, "")) || /!/.test(mail.subject)) found.push("The subject shouts.");
  return found;
}

/** Keeps only quotes that really are on the page, so a fact about a company cannot be made up. */
export function quoteIsReal(quote: string, page: string) {
  const flat = (value: string) => value.toLowerCase().normalize("NFKC").replace(/[\s\p{P}\p{S}]+/gu, " ").trim();
  const wanted = flat(quote);
  return wanted.length >= 8 && flat(page).includes(wanted);
}

/* ---------------------------------------------------------------- The end of each email */

const SIGN_OFF = /^(((kind|best|warm|many)\s+)?(regards|wishes|thanks)|best|thanks( again)?|thank you|cheers|sincerely|yours( sincerely| truly)?|(bien )?cordialement|(un )?saludos?|atenciosamente|cumprimentos|(met vriendelijke )?groet(en)?|مع التحية|تحياتي)\s*[,.،]?$/i;

/** The signature is added when sending, so a "Regards, Omer" the AI wrote anyway would stand there twice. */
export function withoutSignOff(body: string, signer = "") {
  const lines = body.trimEnd().split("\n");
  const name = signer.trim().toLowerCase();
  const names = name ? [name, name.split(/\s+/)[0]] : [];
  while (lines.length > 1) {
    const last = lines.at(-1)!.trim();
    if (last && !SIGN_OFF.test(last) && !names.includes(last.toLowerCase().replace(/[,.]$/, ""))) break;
    lines.pop();
  }
  return lines.join("\n");
}

const FOOTER: Record<string, { why: string; stop: string }> = {
  en: { why: "I found this address on {page}.", stop: "Not for you? Reply \"stop\" or use this link, and I will not write again:" },
  fr: { why: "J'ai trouvé cette adresse sur {page}.", stop: "Pas intéressé ? Répondez « stop » ou utilisez ce lien, et je ne vous écrirai plus :" },
  es: { why: "Encontré esta dirección en {page}.", stop: "¿No le interesa? Responda «stop» o use este enlace y no volveré a escribirle:" },
  pt: { why: "Encontrei este endereço em {page}.", stop: "Não tem interesse? Responda \"stop\" ou use este link e não escreverei novamente:" },
  nl: { why: "Ik vond dit adres op {page}.", stop: "Geen interesse? Antwoord \"stop\" of gebruik deze link, dan schrijf ik niet meer:" },
  ar: { why: "وجدت هذا العنوان على {page}.", stop: "غير مهتم؟ أجب بكلمة \"stop\" أو استخدم هذا الرابط ولن أراسلك مرة أخرى:" }
};
export const WRITTEN_LANGUAGES = Object.keys(FOOTER);

export function signature(settings: Pick<SalesSettings, "signer_name" | "signer_title" | "company">) {
  return [settings.signer_name, [settings.signer_title, settings.company].filter(Boolean).join(", ")].filter(Boolean).join("\n");
}

/** Who we are, where the address came from, and the way out. On every email of a sequence. */
export function withFooter(
  body: string,
  settings: Pick<SalesSettings, "signer_name" | "signer_title" | "company" | "postal_address">,
  prospect: { language: string; email_source: string; website: string },
  unsubscribe: string
) {
  const words = FOOTER[prospect.language] || FOOTER.en;
  const page = (prospect.email_source || prospect.website).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return `${body.trim()}\n\n${signature(settings)}\n\n--\n${[settings.company, settings.postal_address].filter(Boolean).join(", ")}\n${words.why.replace("{page}", page)}\n${words.stop}\n${unsubscribe}`;
}

/* ---------------------------------------------------------------- Reading answers */

export const INTENTS = {
  interested: "Interested",
  meeting: "Wants to talk",
  question: "Has a question",
  later: "Not now",
  not_interested: "Not interested",
  wrong_person: "Wrong person",
  stop: "Asked us to stop",
  other: "Unclear"
} as const;
export type Intent = keyof typeof INTENTS;

/** Money, contracts and complaints always go to a person, whatever the AI thinks. */
export const needsPerson = (text: string) =>
  /[$€£¥₨]|\b(usd|eur|gbp|aed|sar|pkr|pric(?:e|es|ed|ing)|costs?|quot(?:e|es|ation)|budgets?|fees?|rates?|charges?|discounts?|refunds?|invoices?|contracts?|agreements?|nda|terms|lawyers?|legal|gdpr|privacy|complain\w*|sue|lawsuit|guarantee\w*|deadlines?|passwords?|bank)\b/i.test(text);

/** What the person typed, without the email quoted around it. */
export const ownWords = (text: string) => text.split("\n").filter((line) => !/^\s*>/.test(line) && !/wrote:\s*$/.test(line)).join("\n").trim();

/** Plain requests to stop are obeyed at once, without asking the AI. `text` is the answer without the quoted email. */
export function asksToStop(text: string) {
  const flat = (value: string) => value.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  const first = flat(ownWords(text).split("\n")[0] || "");
  // The whole first line is the request. "Stop by our office" is an invitation, not a refusal.
  if (/^["'«„]?(please )?(stop|unsubscribe( me)?|remove( me)?|opt[- ]?out|no more( e-?mails?)?|arr[êe]ter|baja|parar|stopp)["'».,!]*( please| thanks| thank you)?["'».!]*$/.test(first)) return true;
  return /\b(unsubscribe (me|us)|remove (me|us|my|our|this)\b[^.]{0,40}\b(list|e-?mail|address|database|mailing)|take (me|us) off|stop (e-?mailing|writing|contacting|sending|messaging)|(do not|don't|never) (e-?mail|contact|write to|message) (me|us)|this is spam|report(ed|ing)? (this |you )?(as|for) spam|ne (me |nous )?(contactez|écrivez) plus|no me (escriba|contacte))/.test(flat(ownWords(text)));
}

export function looksAutomatic(headers: string, subject: string) {
  return (
    /^auto-submitted:\s*auto-/im.test(headers) || /^x-autoreply:|^x-autorespond:/im.test(headers) || /^precedence:\s*(auto_reply|bulk|junk)/im.test(headers) ||
    /^(automatic reply|auto(matic)?[- ]?(reply|response)|out of (the )?office|r[ée]ponse automatique|respuesta autom[áa]tica|resposta autom[áa]tica|automatisch antwoord|abwesenheit)/i.test(subject.trim())
  );
}

export const isMailSystem = (address: string) => /^(mailer-daemon|postmaster|mail-daemon|maildaemon)@/i.test(address);

/** Reads a delivery report. Only a lasting failure (5.x.x) counts: a delay may still be delivered. */
export function readBounce(source: string) {
  const status = source.match(/^status:\s*([245])\.\d{1,3}\.\d{1,3}/im)?.[1] || "";
  const action = source.match(/^action:\s*(\w+)/im)?.[1]?.toLowerCase() || "";
  const recipient = source.match(/^(?:final-recipient:\s*rfc822;|original-recipient:\s*rfc822;|x-failed-recipients:)\s*<?([^\s<>;,]+@[^\s<>;,]+)>?/im)?.[1]?.toLowerCase() || "";
  const ids = [...new Set(source.match(/<[^<>\s@]+@[^<>\s]+>/g) || [])].slice(0, 40);
  const lasting = status ? status === "5" : action ? action === "failed" : /\b5[05]\d[ -]\d?\.?\d?|user unknown|no such user|does not exist|address rejected/i.test(source);
  return { lasting, recipient, ids };
}
