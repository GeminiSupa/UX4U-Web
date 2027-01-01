import "server-only";

import { askAiJson, aiConfigured } from "./ai";
import { blocksToText, cleanBlocks, slugify, type Block } from "./blocks";
import { deliverEmail } from "./email";
import { searchMap } from "./maps";
import { scrapeWebsite } from "./scrape";
import { storeRemoteImage } from "./storage";
import { admin } from "./supabase";
import { createHmac } from "node:crypto";

export type AutomationSettings = {
  id: number;
  enabled: boolean;
  blog_enabled: boolean;
  auto_publish: boolean;
  frequency_days: number;
  topics: string;
  audience: string;
  author_name: string;
  brand_context: string;
  image_enabled: boolean;
  prospecting_enabled: boolean;
  lead_category: string;
  lead_city: string;
  lead_limit: number;
  outreach_enabled: boolean;
  outreach_subject: string;
  outreach_body: string;
  physical_address: string;
  last_run_at: string | null;
  locked_until: string;
  updated_at: string;
};

export type AutomationRun = {
  id: string;
  trigger: string;
  status: string;
  summary: Record<string, unknown>;
  error: string;
  started_at: string;
  finished_at: string | null;
};

export type OutreachDraft = {
  id: string;
  lead_id: string;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  error: string;
  created_at: string;
  sent_at: string | null;
  leads?: { business_name?: string; consent_status?: string } | null;
};

export function unsubscribeToken(email: string) {
  const secret = process.env.DASHBOARD_SECRET || process.env.CRON_SECRET;
  if (!secret) return "";
  return createHmac("sha256", secret).update(email.trim().toLowerCase()).digest("hex");
}

export function unsubscribeUrl(email: string) {
  const base = process.env.APP_URL || "https://www.ux4u.site";
  const token = unsubscribeToken(email);
  return token ? `${base.replace(/\/$/, "")}/api/outreach/unsubscribe?email=${encodeURIComponent(email)}&token=${token}` : "";
}

export async function getAutomationDashboard() {
  const supabase = admin();
  const [settings, runs, drafts] = await Promise.all([
    supabase.from("automation_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("automation_runs").select("*").order("started_at", { ascending: false }).limit(12),
    supabase.from("outreach_drafts").select("*, leads(business_name, consent_status)").order("created_at", { ascending: false }).limit(30)
  ]);
  return {
    ready: !settings.error,
    settings: (settings.data || null) as AutomationSettings | null,
    runs: (runs.data || []) as AutomationRun[],
    drafts: (drafts.data || []) as OutreachDraft[]
  };
}

type AiBlock = {
  type: "heading" | "paragraph" | "list" | "callout" | "faq" | "button";
  text: string;
  level: 2 | 3;
  style: "bullet" | "number";
  items: string[];
  question: string;
  answer: string;
  label: string;
  url: string;
};

type GeneratedPost = {
  title: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
  slug: string;
  focusKeyword: string;
  imagePrompt: string;
  imageAlt: string;
  blocks: AiBlock[];
};

const blockSchema = {
  type: "object",
  additionalProperties: false,
  required: ["type", "text", "level", "style", "items", "question", "answer", "label", "url"],
  properties: {
    type: { type: "string", enum: ["heading", "paragraph", "list", "callout", "faq", "button"] },
    text: { type: "string" }, level: { type: "integer", enum: [2, 3] },
    style: { type: "string", enum: ["bullet", "number"] }, items: { type: "array", items: { type: "string" } },
    question: { type: "string" }, answer: { type: "string" }, label: { type: "string" }, url: { type: "string" }
  }
};

function postBlocks(items: AiBlock[]) {
  return cleanBlocks(items.map((item) => {
    if (item.type === "heading") return { type: "heading", level: item.level, text: item.text };
    if (item.type === "list") return { type: "list", style: item.style, items: item.items };
    if (item.type === "faq") return { type: "faq", question: item.question, answer: item.answer };
    if (item.type === "button") return { type: "button", label: item.label, url: item.url };
    return { type: item.type, text: item.text };
  })) as Block[];
}

async function createArticle(settings: AutomationSettings) {
  const { data: previous } = await admin().from("posts").select("title, focus_keyword").order("created_at", { ascending: false }).limit(20);
  const result = await askAiJson<GeneratedPost>({
    webSearch: true,
    maxOutputTokens: 9000,
    schemaName: "autopilot_article",
    instructions: `You are the senior editor for UX4U, a software, design, SEO and automation studio in Islamabad. Research a timely, useful topic from the supplied editorial lanes. Write a genuinely helpful people-first article, not generic SEO filler. Use current primary sources, never invent facts, and include 2-5 inline Markdown citations to the source URLs. Open with a direct answer. Use question-shaped H2s, concrete examples, one numbered process, one bullet list, a key-takeaway callout, 3-5 FAQs, and a final /contact button. Use plain confident English, no hype. SEO title must be 30-60 characters and description 120-160 characters. The cover art prompt must request a clean editorial image with no text, logos, UI screenshots or watermarks.`,
    input: `Editorial lanes: ${settings.topics.slice(0, 2000)}\nAudience: ${settings.audience.slice(0, 500)}\nBrand notes: ${settings.brand_context.slice(0, 2000)}\nAvoid repeating these recent posts:\n${(previous || []).map((p) => `- ${p.title} (${p.focus_keyword || ""})`).join("\n")}`,
    schema: {
      type: "object", additionalProperties: false,
      required: ["title", "excerpt", "seoTitle", "seoDescription", "slug", "focusKeyword", "imagePrompt", "imageAlt", "blocks"],
      properties: {
        title: { type: "string" }, excerpt: { type: "string" }, seoTitle: { type: "string" }, seoDescription: { type: "string" },
        slug: { type: "string" }, focusKeyword: { type: "string" }, imagePrompt: { type: "string" }, imageAlt: { type: "string" },
        blocks: { type: "array", items: blockSchema }
      }
    }
  });
  const blocks = postBlocks(result.blocks);
  let coverUrl = "";
  if (settings.image_enabled) {
    try { coverUrl = await generateCover(result.imagePrompt); } catch { /* Article still succeeds without art. */ }
  }
  const slug = `${slugify(result.slug || result.title)}-${new Date().toISOString().slice(0, 10)}`.slice(0, 80).replace(/-$/, "");
  const now = new Date().toISOString();
  const { data, error } = await admin().from("posts").insert({
    title: result.title.slice(0, 200), slug, excerpt: result.excerpt.slice(0, 600), body: blocksToText(blocks), blocks,
    cover_url: coverUrl, seo_title: result.seoTitle.slice(0, 120), seo_description: result.seoDescription.slice(0, 320),
    focus_keyword: result.focusKeyword.slice(0, 120), author_name: settings.author_name.slice(0, 120),
    published: settings.auto_publish, publish_at: settings.auto_publish ? now : null, updated_at: now
  }).select("id, slug, title").single();
  if (error || !data) throw new Error(error?.message || "Could not save the generated article");
  return { id: data.id, slug: data.slug, title: data.title, published: settings.auto_publish, image: Boolean(coverUrl) };
}

async function generateCover(prompt: string) {
  const key = process.env.KIE_API_KEY;
  if (!key) return "";
  const created = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "nano-banana-3", input: { prompt: prompt.slice(0, 4000), image_input: [], aspect_ratio: "16:9", resolution: "1K", background: "opaque", output_format: "webp" } }),
    signal: AbortSignal.timeout(20000)
  });
  const made = await created.json() as { code?: number; msg?: string; data?: { taskId?: string } };
  const taskId = made.data?.taskId;
  if (!created.ok || made.code !== 200 || !taskId) throw new Error(made.msg || "Image generation did not start");
  const deadline = Date.now() + 70000;
  let wait = 2500;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    wait = Math.min(wait + 1000, 7000);
    const response = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12000), cache: "no-store" });
    const payload = await response.json() as { data?: { state?: string; resultJson?: string; failMsg?: string } };
    if (payload.data?.state === "fail") throw new Error(payload.data.failMsg || "Image generation failed");
    if (payload.data?.state === "success") {
      const result = JSON.parse(payload.data.resultJson || "{}") as { resultUrls?: string[] };
      if (!result.resultUrls?.[0]) throw new Error("Image generation returned no image");
      return storeRemoteImage(result.resultUrls[0], "journal/ai");
    }
  }
  throw new Error("Image generation timed out");
}

function firstEmail(value: string) {
  return value.split(/[;,\s]+/).map((v) => v.trim().toLowerCase()).find((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) || "";
}

async function discoverProspects(settings: AutomationSettings) {
  const found = await searchMap({ category: settings.lead_category, city: settings.lead_city, keyword: "", needPhone: false, needWebsite: true, radiusKm: 5, limit: [25, 50, 80].includes(settings.lead_limit) ? settings.lead_limit : 25 });
  const supabase = admin();
  let saved = 0;
  let drafted = 0;
  for (const place of found.places.slice(0, settings.lead_limit)) {
    const duplicate = await supabase.from("leads").select("id").or(`source_url.eq.${place.source_url},website.eq.${place.website}`).limit(1).maybeSingle();
    if (duplicate.data) continue;
    let scraped: Awaited<ReturnType<typeof scrapeWebsite>> | null = null;
    try { scraped = place.website ? await scrapeWebsite(place.website, 2) : null; } catch { scraped = null; }
    const row = {
      business_name: place.business_name, website: place.website, emails: scraped?.emails || place.emails,
      phones: scraped?.phones || place.phones, whatsapp: scraped?.whatsapp || "", contact_name: scraped?.contact_name || "",
      city: place.city, category: place.category, source_url: place.source_url,
      notes: `Automatically discovered from OpenStreetMap${place.address ? `. ${place.address}` : ""}`
    };
    const inserted = await supabase.from("leads").insert(row).select("id").single();
    if (inserted.error || !inserted.data) continue;
    saved += 1;
    const recipient = firstEmail(row.emails);
    if (settings.outreach_enabled && recipient) {
      const draft = await draftOutreach({ id: inserted.data.id, ...row }, settings);
      if (draft) drafted += 1;
    }
  }
  return { found: found.places.length, saved, drafted, note: found.note };
}

async function draftOutreach(lead: { id: string; business_name: string; website: string; emails: string; city: string; category: string; notes: string }, settings: AutomationSettings) {
  const recipient = firstEmail(lead.emails);
  if (!recipient) return false;
  const suppressed = await admin().from("email_suppressions").select("email").eq("email", recipient).maybeSingle();
  if (suppressed.data) return false;
  const copy = await askAiJson<{ subject: string; body: string }>({
    instructions: `Write a short, honest one-to-one B2B outreach draft. Personalise only from supplied facts; never invent an audit finding, name, result or relationship. State why the company is being contacted. No hype, tracking language or deceptive subject. Keep under 130 words. End with a low-pressure question. Do not add an unsubscribe line or address; the system appends those.`,
    input: `Business: ${lead.business_name}\nWebsite: ${lead.website}\nCity/category: ${lead.city} / ${lead.category}\nPublic notes: ${lead.notes}\nSubject template: ${settings.outreach_subject}\nMessage guidance: ${settings.outreach_body}\nUX4U context: ${settings.brand_context}`,
    schemaName: "outreach_draft", maxOutputTokens: 1200,
    schema: { type: "object", additionalProperties: false, required: ["subject", "body"], properties: { subject: { type: "string" }, body: { type: "string" } } }
  });
  const unsubscribe = unsubscribeUrl(recipient);
  const footer = `\n\nUX4U${settings.physical_address ? `\n${settings.physical_address}` : ""}${unsubscribe ? `\nUnsubscribe: ${unsubscribe}` : ""}\nIf you do not want another message, reply “stop”.`;
  const { error } = await admin().from("outreach_drafts").insert({ lead_id: lead.id, recipient, subject: copy.subject.slice(0, 200), body: `${copy.body.slice(0, 4000)}${footer}` });
  return !error;
}

export async function sendOutreachDraft(id: string) {
  const supabase = admin();
  const { data } = await supabase.from("outreach_drafts").select("*, leads(consent_status)").eq("id", id).maybeSingle();
  if (!data || data.status !== "draft") return { ok: false, error: "Draft not found or already handled." };
  const consent = Array.isArray(data.leads) ? data.leads[0]?.consent_status : data.leads?.consent_status;
  if (consent !== "opted_in") return { ok: false, error: "Sending is locked until this lead is marked explicitly opted in." };
  const { data: settings } = await supabase.from("automation_settings").select("outreach_enabled, physical_address").eq("id", 1).maybeSingle();
  if (!settings?.outreach_enabled) return { ok: false, error: "Outreach sending is disabled in Growth Autopilot settings." };
  if (!String(settings.physical_address || "").trim()) return { ok: false, error: "Add the business postal address before sending outreach." };
  const suppressed = await supabase.from("email_suppressions").select("email").eq("email", String(data.recipient).toLowerCase()).maybeSingle();
  if (suppressed.data) {
    await supabase.from("outreach_drafts").update({ status: "suppressed", error: "Recipient is on the suppression list" }).eq("id", id);
    return { ok: false, error: "Recipient is suppressed." };
  }
  const claimed = await supabase.from("outreach_drafts")
    .update({ status: "sending", error: "" }).eq("id", id).eq("status", "draft").select("id");
  if (claimed.error) return { ok: false, error: "Run supabase/autopilot.sql again before sending." };
  if (!claimed.data?.length) return { ok: false, error: "This draft is already being sent or was handled." };
  const result = await deliverEmail({ to: data.recipient, subject: data.subject, text: data.body, idempotencyKey: `outreach/${id}` });
  const status = result.ok ? "sent" : result.uncertain ? "unknown" : "failed";
  const saved = await supabase.from("outreach_drafts")
    .update({ status, sent_at: result.ok ? new Date().toISOString() : null, error: result.ok ? "" : result.error, provider_id: result.ok ? result.id : "" })
    .eq("id", id).eq("status", "sending");
  if (saved.error) return { ok: false, error: "Delivery state could not be saved. Check the mailbox before trying again." };
  if (result.ok) await supabase.from("leads").update({ contacted: true, last_outreach_at: new Date().toISOString() }).eq("id", data.lead_id);
  return result.ok ? { ok: true } : { ok: false, error: result.uncertain ? "Delivery is uncertain. Check the mailbox before writing again." : result.error };
}

export async function runGrowthAutopilot(trigger: "manual" | "cron", force = false) {
  const supabase = admin();
  const { data: settings, error: settingsError } = await supabase.from("automation_settings").select("*").eq("id", 1).maybeSingle();
  if (settingsError || !settings) return { ok: false, error: "Run supabase/autopilot.sql first." };
  const config = settings as AutomationSettings;
  if (trigger === "cron" && !config.enabled) return { ok: true, skipped: true, reason: "disabled" };
  const dueAt = config.last_run_at ? Date.parse(config.last_run_at) + config.frequency_days * 86400000 : 0;
  if (!force && Date.now() < dueAt) return { ok: true, skipped: true, reason: "not due" };
  if (!aiConfigured() && (config.blog_enabled || config.outreach_enabled)) return { ok: false, error: "Add KIE_API_KEY before running AI automation." };
  const lease = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const claimed = await supabase.from("automation_settings").update({ locked_until: lease })
    .eq("id", 1).lt("locked_until", new Date().toISOString()).select("id");
  if (claimed.error) return { ok: false, error: "Run supabase/autopilot.sql again before running automation." };
  if (!claimed.data?.length) return { ok: true, skipped: true, reason: "A run is already in progress" };
  try {
    const run = await supabase.from("automation_runs").insert({ trigger }).select("id").single();
    if (run.error || !run.data) return { ok: false, error: "Could not start the automation run." };
    const summary: Record<string, unknown> = {};
    const errors: string[] = [];
    if (config.blog_enabled) {
      try { summary.article = await createArticle(config); } catch (error) { errors.push(`Article: ${error instanceof Error ? error.message : "failed"}`); }
    }
    if (config.prospecting_enabled) {
      try { summary.prospects = await discoverProspects(config); } catch (error) { errors.push(`Prospects: ${error instanceof Error ? error.message : "failed"}`); }
    }
    const finished = new Date().toISOString();
    await supabase.from("automation_runs").update({ status: errors.length ? (Object.keys(summary).length ? "partial" : "failed") : "complete", summary, error: errors.join(" | "), finished_at: finished }).eq("id", run.data.id);
    await supabase.from("automation_settings").update({ last_run_at: finished }).eq("id", 1);
    return { ok: errors.length === 0, runId: run.data.id, summary, errors };
  } finally {
    await supabase.from("automation_settings").update({ locked_until: new Date(0).toISOString() }).eq("id", 1).eq("locked_until", lease);
  }
}
