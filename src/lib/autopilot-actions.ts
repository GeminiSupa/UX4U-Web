"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity, requireArea } from "./auth";
import { runGrowthAutopilot, sendOutreachDraft } from "./autopilot";
import { admin } from "./supabase";

function text(form: FormData, name: string, max = 4000) {
  return String(form.get(name) || "").trim().slice(0, max);
}

function on(form: FormData, name: string) {
  return form.get(name) === "on";
}

export async function saveAutomationSettings(form: FormData) {
  const user = await requireArea("autopilot", "edit");
  const frequency = Math.min(30, Math.max(1, Number(form.get("frequency_days")) || 7));
  const leadLimit = [25, 50, 80].includes(Number(form.get("lead_limit"))) ? Number(form.get("lead_limit")) : 25;
  const row = {
    enabled: on(form, "enabled"), blog_enabled: on(form, "blog_enabled"), auto_publish: on(form, "auto_publish"),
    frequency_days: frequency, topics: text(form, "topics", 2000), audience: text(form, "audience", 500),
    author_name: text(form, "author_name", 120), brand_context: text(form, "brand_context", 2000), image_enabled: on(form, "image_enabled"),
    prospecting_enabled: on(form, "prospecting_enabled"), lead_category: text(form, "lead_category", 40),
    lead_city: text(form, "lead_city", 200), lead_limit: leadLimit, outreach_enabled: on(form, "outreach_enabled"),
    outreach_subject: text(form, "outreach_subject", 200), outreach_body: text(form, "outreach_body", 2000),
    physical_address: text(form, "physical_address", 500), updated_at: new Date().toISOString()
  };
  const { error } = await admin().from("automation_settings").update(row).eq("id", 1);
  if (error) redirect("/dashboard/posts/autopilot?error=setup");
  await logActivity(user, "posts", "Updated Growth Autopilot settings");
  revalidatePath("/dashboard/posts/autopilot");
  redirect("/dashboard/posts/autopilot?saved=1");
}

export async function runAutomationNow() {
  const user = await requireArea("autopilot", "edit");
  const result = await runGrowthAutopilot("manual", true);
  await logActivity(user, "posts", "Ran Growth Autopilot", result.ok ? "Complete" : (result.error || result.errors?.join(" | ") || "Failed"));
  revalidatePath("/dashboard/posts/autopilot");
  revalidatePath("/dashboard/posts");
  revalidatePath("/dashboard/leads");
  redirect(`/dashboard/posts/autopilot?run=${result.ok ? "ok" : "error"}`);
}

export async function markLeadConsent(form: FormData) {
  await requireArea("leads", "edit");
  const leadId = text(form, "lead_id", 80);
  const status = text(form, "status", 30);
  if (!["unknown", "opted_in", "do_not_contact"].includes(status)) return;
  await admin().from("leads").update({ consent_status: status }).eq("id", leadId);
  if (status === "do_not_contact") {
    const { data } = await admin().from("leads").select("emails").eq("id", leadId).maybeSingle();
    const email = String(data?.emails || "").split(/[;,\s]+/).find((value) => value.includes("@"));
    if (email) await admin().from("email_suppressions").upsert({ email: email.toLowerCase(), reason: "do_not_contact" });
  }
  revalidatePath("/dashboard/posts/autopilot");
}

export async function sendDraft(form: FormData) {
  const user = await requireArea("leads", "edit");
  const result = await sendOutreachDraft(text(form, "id", 80));
  await logActivity(user, "leads", result.ok ? "Sent approved outreach" : "Outreach send blocked", result.error || "");
  revalidatePath("/dashboard/posts/autopilot");
  redirect(`/dashboard/posts/autopilot?email=${result.ok ? "sent" : "blocked"}`);
}
