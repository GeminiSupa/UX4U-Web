"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { can, projectHref } from "./access";
import { getUserById, logActivity, requireArea } from "./auth";
import { CV_MAX_BYTES, CV_TYPES, looksLikeCv } from "./careers-shared";
import { getJobById } from "./careers";
import { getLead, leadWithEmail } from "./crm";
import { isLeadStage, leadStage, LEAD_STAGES, stagePatch } from "./crm-shared";
import type { Inquiry } from "./data";
import type { MailFile } from "./mail-rules";
import { readAttachment } from "./mailbox";
import { salesFollowsLead } from "./sales/store";
import { admin } from "./supabase";
import { notify } from "./team";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (form: FormData, key: string, max = 300) => String(form.get(key) || "").trim().slice(0, max);
const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const id = (form: FormData, key = "id") => (UUID.test(text(form, key, 40)) ? text(form, key, 40) : "");

async function inquiryOf(form: FormData): Promise<Inquiry> {
  const { data } = id(form) ? await admin().from("inquiries").select("*").eq("id", id(form)).maybeSingle() : { data: null };
  if (!data) redirect("/dashboard/inquiries?error=save");
  return data as Inquiry;
}

/** Saves the person behind an inquiry as a lead, or links the lead that already has their address. */
export async function inquiryToLead(form: FormData) {
  await requireArea("inquiries", "view");
  const user = await requireArea("leads", "edit");
  const item = await inquiryOf(form);
  const supabase = admin();
  let lead = item.lead_id ? await getLead(item.lead_id) : await leadWithEmail(item.email);
  if (!lead) {
    const { data, error } = await supabase
      .from("leads")
      .insert({
        business_name: item.company || item.name,
        contact_name: item.name,
        emails: item.email,
        phones: item.phone || "",
        category: item.source === "email" ? "" : item.service,
        notes: `${item.source === "email" ? "Email" : "Inquiry"}: ${item.service ? `${item.service}. ` : ""}${item.message}`.slice(0, 1000),
        contacted: Boolean(item.replied_at)
      })
      .select("*")
      .single();
    lead = error?.code === "23505" ? await leadWithEmail(item.email) : data;
    if (lead) await logActivity(user, "leads", "Saved an inquiry as a lead", item.name);
  }
  if (!lead) redirect(`/dashboard/inquiries?id=${item.id}&error=save`);
  // Everything this person wrote belongs to the same lead.
  const link = supabase.from("inquiries").update({ lead_id: lead.id });
  await (item.email ? link.eq("email", item.email) : link.eq("id", item.id));
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/leads/${lead.id}`);
}

/** A CV that came by email: moves the conversation to Applicants, with the attached CV. */
export async function inquiryToApplicant(form: FormData) {
  await requireArea("inquiries", "edit");
  const user = await requireArea("applicants", "edit");
  const item = await inquiryOf(form);
  const supabase = admin();
  const back = `/dashboard/inquiries?id=${item.id}`;
  const job = await getJobById(text(form, "job", 40));
  const { data: mails } = await supabase.from("email_messages").select("*").eq("kind", "inquiry").eq("ref_id", item.id).eq("direction", "in").order("created_at", { ascending: false }).limit(20);

  let cv: { cv_path: string; cv_name: string; cv_type: string; cv_size: number } | null = null;
  for (const mail of mails || []) {
    const file = ((mail.files || []) as MailFile[]).find((one) => /\.(pdf|docx?)$/i.test(one.name) && one.size <= CV_MAX_BYTES);
    if (!file) continue;
    const bytes = await readAttachment(String(mail.message_id), file.part).catch(() => null);
    const ext = file.name.toLowerCase().match(/\.(pdf|docx?)$/)![1];
    if (!bytes || bytes.length > CV_MAX_BYTES || !looksLikeCv(bytes, ext)) continue;
    const type = Object.keys(CV_TYPES).find((key) => CV_TYPES[key] === ext)!;
    const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
    const upload = await supabase.storage.from("cvs").upload(path, new Uint8Array(bytes), { contentType: type, upsert: false });
    if (upload.error) redirect(`${back}&error=cv`);
    cv = { cv_path: path, cv_name: file.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 120), cv_type: type, cv_size: bytes.length };
    break;
  }

  const { data: made, error } = await supabase
    .from("job_applications")
    .insert({ job_id: job?.id || null, job_title: job?.title || "General application", name: item.name, email: item.email, phone: item.phone || "", cover_note: item.message, source: "Email", created_at: item.created_at, ...cv })
    .select("id")
    .single();
  if (error || !made) {
    if (cv) await supabase.storage.from("cvs").remove([cv.cv_path]);
    redirect(`${back}&error=save`);
  }
  // The emails first: if this fails the inquiry stays and nothing is lost.
  const moved = await supabase.from("email_messages").update({ kind: "application", ref_id: made.id }).eq("kind", "inquiry").eq("ref_id", item.id);
  if (moved.error) redirect(`${back}&error=save`);
  await supabase.from("tasks").update({ about_kind: "application", about_id: made.id }).eq("about_kind", "inquiry").eq("about_id", item.id);
  await supabase.from("inquiries").delete().eq("id", item.id);
  await logActivity(user, "careers", "Moved an email to applicants", item.name);
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/careers/applicants/${made.id}?saved=${cv ? "moved" : "nocv"}`);
}

/** Moves a lead to another stage and keeps the places it came from in step. */
export async function setLeadStage(form: FormData) {
  const user = await requireArea("leads", "edit");
  const lead = await getLead(id(form));
  const stage = text(form, "stage", 20);
  if (!lead || !isLeadStage(stage)) redirect("/dashboard/leads?error=That%20lead%20no%20longer%20exists");
  const back = `/dashboard/leads/${lead.id}`;
  if (leadStage(lead) === stage) redirect(back);
  const over = stage === "won" || stage === "lost";
  const { error } = await admin().from("leads").update({ ...stagePatch(stage), ...(over ? { follow_up_on: null } : {}) }).eq("id", lead.id);
  if (error) redirect(`${back}?error=save`);
  if (stage !== "new" && stage !== "contacted") {
    await salesFollowsLead(lead.id, stage === "won" ? "won" : stage === "lost" ? "declined" : "interested").catch(() => undefined);
    const post = stage === "won" ? "won" : stage === "lost" ? "dismissed" : "contacted";
    await admin().from("opportunities").update({ status: post, updated_at: new Date().toISOString() }).eq("lead_id", lead.id);
  }
  await logActivity(user, "leads", `Moved a lead to ${LEAD_STAGES.find((item) => item.id === stage)!.label.toLowerCase()}`, lead.business_name || lead.contact_name);
  revalidatePath("/dashboard", "layout");
  redirect(`${back}?saved=stage`);
}

/** The details, notes, owner and next date on a lead's own page. */
export async function saveLeadDetails(form: FormData) {
  const user = await requireArea("leads", "edit");
  const lead = await getLead(id(form));
  if (!lead) redirect("/dashboard/leads?error=That%20lead%20no%20longer%20exists");
  const back = `/dashboard/leads/${lead.id}`;
  const owner = id(form, "owner_id") ? await getUserById(id(form, "owner_id")) : null;
  const given = owner?.active && can(owner, "leads", "view") ? owner : null;
  const patch: Record<string, unknown> = {
    business_name: text(form, "business_name"),
    contact_name: text(form, "contact_name"),
    emails: text(form, "emails", 1000),
    phones: text(form, "phones", 1000),
    website: text(form, "website"),
    city: text(form, "city"),
    category: text(form, "category"),
    notes: text(form, "notes", 8000)
  };
  // Only in the form once supabase/crm.sql has been run.
  if (form.has("follow_up_on")) Object.assign(patch, {
    follow_up_on: day(text(form, "follow_up_on", 10)),
    owner_id: given?.id || null,
    owner_name: given?.name || ""
  });
  const { error } = await admin().from("leads").update(patch).eq("id", lead.id);
  if (error) redirect(`${back}?error=${error.code === "23505" ? "email" : "save"}`);
  if (given && given.id !== lead.owner_id && given.id !== user.id) {
    await notify(given.id, { kind: "lead", body: `You now look after the lead ${patch.business_name || patch.contact_name}.`, link: back });
  }
  await logActivity(user, "leads", "Updated a lead", String(patch.business_name || patch.contact_name));
  revalidatePath("/dashboard", "layout");
  redirect(`${back}?saved=1`);
}

/** The customer said yes: opens a work project that stays linked to the lead. */
export async function startProject(form: FormData) {
  await requireArea("leads", "view");
  const user = await requireArea("work_projects", "edit");
  const lead = await getLead(id(form));
  if (!lead) redirect("/dashboard/leads?error=That%20lead%20no%20longer%20exists");
  const client = lead.business_name || lead.contact_name || "Customer";
  const { data, error } = await admin()
    .from("work_projects")
    .insert({ name: (text(form, "name", 120) || client).slice(0, 120), client: client.slice(0, 120), description: lead.notes.slice(0, 3000), customer_id: lead.id, status: "planning", lead_id: user.bootstrap ? null : user.id, lead_name: user.bootstrap ? "" : user.name, created_by_name: user.name })
    .select("id")
    .single();
  if (error || !data) redirect(`/dashboard/leads/${lead.id}?error=project`);
  await logActivity(user, "tasks", "Started a project from a lead", client);
  revalidatePath("/dashboard/tasks", "layout");
  redirect(projectHref(user, String(data.id)));
}
