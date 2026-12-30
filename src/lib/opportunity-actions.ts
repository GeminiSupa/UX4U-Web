"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity, requireArea } from "./auth";
import { advanceLead } from "./crm";
import { addSeenPost, draftReply, findOpportunities, type Opportunity } from "./opportunities";
import { isOpportunityStatus, SEARCHED, sourceLabel, splitShared } from "./opportunities-shared";
import { admin } from "./supabase";

const PAGE = "/dashboard/opportunities";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OpportunityState = { ok: boolean; message: string } | null;

const text = (form: FormData, name: string, max = 2000) => String(form.get(name) || "").replace(/\r\n/g, "\n").trim().slice(0, max);
const refresh = () => revalidatePath("/dashboard", "layout");

export async function checkNow(_previous: OpportunityState, _form: FormData): Promise<OpportunityState> {
  const user = await requireArea("opportunities", "edit");
  const result = await findOpportunities(false);
  refresh();
  if (result.state === "skipped") return { ok: false, message: "A check ran less than 2 minutes ago. Wait a moment, then try again." };
  if (result.state === "off") return { ok: false, message: "Run supabase/opportunities.sql in Supabase first." };
  if (result.state === "failed") return { ok: false, message: result.error || "The check failed. Try again." };
  await logActivity(user, "leads", "Checked for new opportunities", `${result.added} found`);
  const found = result.added ? `${result.added} new ${result.added === 1 ? "opportunity" : "opportunities"}.` : "Nothing new this time.";
  return { ok: true, message: result.error ? `${found} One place did not answer: ${result.error}` : found };
}

export async function addPost(_previous: OpportunityState, form: FormData): Promise<OpportunityState> {
  const user = await requireArea("opportunities", "edit");
  const shared = splitShared([text(form, "link", 2000), text(form, "words", 5000)]);
  if (shared.words.length < 20) {
    return { ok: false, message: "Paste the words of the post too, at least a sentence. The link alone cannot be read." };
  }
  let saved: { id: string; existed: boolean };
  try {
    saved = await addSeenPost(shared.url, text(form, "words", 5000), user.name || "Owner");
  } catch (error) {
    return { ok: false, message: error instanceof Error && error.message === "setup" ? "Run supabase/opportunities.sql in Supabase first." : "The post could not be saved. Try again." };
  }
  if (!saved.existed) await logActivity(user, "leads", "Added an opportunity");
  refresh();
  // A fresh address, so shared words do not stay in the form or the address bar.
  redirect(`${PAGE}?id=${saved.id}&added=${saved.existed ? "before" : "1"}`);
}

export async function writeReply(_previous: OpportunityState, form: FormData): Promise<OpportunityState> {
  await requireArea("opportunities", "edit");
  const id = text(form, "id", 60);
  if (!UUID.test(id)) return { ok: false, message: "That post no longer exists." };
  try {
    await draftReply(id);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The reply could not be written. Try again." };
  }
  revalidatePath(PAGE);
  return { ok: true, message: "" };
}

export async function setOpportunityStatus(form: FormData) {
  const user = await requireArea("opportunities", "edit");
  const id = text(form, "id", 60);
  const status = text(form, "status", 20);
  if (!UUID.test(id) || !isOpportunityStatus(status)) return;
  const { data, error } = await admin()
    .from("opportunities")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("title, lead_id")
    .maybeSingle();
  if (error) redirect(`${PAGE}?error=save`);
  if (data) await logActivity(user, "leads", `Marked an opportunity ${status}`, String(data.title));
  if (status === "won" || status === "contacted") await advanceLead(data?.lead_id, status);
  refresh();
}

export async function opportunityToLead(form: FormData) {
  await requireArea("opportunities", "edit");
  const user = await requireArea("leads", "edit");
  const id = text(form, "id", 60);
  if (!UUID.test(id)) return;
  const supabase = admin();
  const { data } = await supabase.from("opportunities").select("*").eq("id", id).maybeSingle();
  const post = data as Opportunity | null;
  if (!post) redirect(`${PAGE}?error=save`);
  if (post.lead_id) return;
  const { data: lead, error } = await supabase
    .from("leads")
    .insert({
      business_name: post.author || post.title,
      contact_name: post.author,
      city: post.location,
      category: post.service,
      source_url: post.url,
      contacted: post.status === "contacted",
      notes: `${sourceLabel(post.source)} post: ${post.need}${post.budget ? ` Budget: ${post.budget}.` : ""}`
    })
    .select("id")
    .single();
  if (error || !lead) redirect(`${PAGE}?error=save`);
  await supabase.from("opportunities").update({ lead_id: lead.id }).eq("id", id);
  await logActivity(user, "leads", "Saved an opportunity to leads", post.title);
  revalidatePath("/dashboard/leads");
  revalidatePath(PAGE);
}

export async function saveOpportunitySettings(_previous: OpportunityState, form: FormData): Promise<OpportunityState> {
  const user = await requireArea("opportunities", "edit");
  const checks = Number(form.get("checks_per_day"));
  const alert = Number(form.get("alert_score"));
  const { data, error } = await admin()
    .from("opportunity_settings")
    .update({
      checks_per_day: [0, 1, 2, 4].includes(checks) ? checks : 2,
      sources: SEARCHED.map((source) => source.id).filter((id) => form.get(`source_${id}`) === "on"),
      services: text(form, "services", 1000),
      phrases: text(form, "phrases", 1500),
      avoid: text(form, "avoid", 500),
      alert_score: Number.isFinite(alert) ? Math.min(100, Math.max(40, Math.round(alert))) : 70
    })
    .eq("id", 1)
    .select("id");
  if (error || !data?.length) return { ok: false, message: "The settings could not be saved. Try again." };
  await logActivity(user, "leads", "Changed the opportunity search");
  revalidatePath(PAGE);
  return { ok: true, message: "Saved." };
}
