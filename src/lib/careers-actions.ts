"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { can } from "./access";
import { getUserById, listUsers, logActivity, requireArea } from "./auth";
import { blocksToText, cleanBlocks, safeUrl, slugify } from "./blocks";
import { getApplication, getJobById } from "./careers";
import {
  CV_MAX_BYTES,
  CV_TYPES,
  isAccepting,
  isApplicationStatus,
  isEmploymentType,
  isSalaryPeriod,
  isWorkMode,
  looksLikeCv,
  type JobStatus
} from "./careers-shared";
import { markTold, recordStage, sendStageEmail } from "./applicants";
import { emailConfigured, sendEmail } from "./email";
import { pingIndexNow } from "./indexnow";
import { sha256Hex } from "./session";
import { COMPANY_EMAIL, SITE_URL } from "./site";
import { storeImage } from "./storage";
import { admin } from "./supabase";
import { notify } from "./team";
import { deskTime } from "./time";

const PUBLIC_PATHS = ["/careers", "/sitemap.xml"];

function str(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function field(form: FormData, key: string, max = 300) {
  return String(form.get(key) || "").trim().slice(0, max);
}

function wholeNumber(value: unknown) {
  const n = Math.round(Number(String(value ?? "").replace(/[^\d.]/g, "")));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2_000_000_000) : null;
}

/* ———————————————————————————————— Job posts (dashboard) ———————————————————————————————— */

export type JobSaveResult = { ok: boolean; id?: string; slug?: string; status?: JobStatus; savedAt?: string; error?: string };
type JobMode = "save" | "publish" | "close" | "draft";

export async function saveJob(payload: string): Promise<JobSaveResult> {
  const user = await requireArea("careers", "edit");
  if (payload.length > 400_000) return { ok: false, error: "This job post is too large to save." };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return { ok: false, error: "Could not read the editor data." };
  }

  const id = /^[0-9a-f-]{36}$/i.test(String(raw.id || "")) ? String(raw.id) : "";
  const title = str(raw.title, 160);
  if (!title) return { ok: false, error: "Add a job title first." };
  const slug = slugify(str(raw.slug, 120) || title);
  if (!slug) return { ok: false, error: "The web address needs letters or numbers." };
  if (slug === "apply") return { ok: false, error: "That web address is reserved. Add a word to it." };
  const mode: JobMode = ["publish", "close", "draft"].includes(String(raw.mode)) ? (raw.mode as JobMode) : "save";
  const blocks = cleanBlocks(raw.blocks);
  const salaryMin = wholeNumber(raw.salaryMin);
  const salaryMax = wholeNumber(raw.salaryMax);
  if (salaryMin && salaryMax && salaryMin > salaryMax) return { ok: false, error: "The salary minimum is above the maximum." };
  const closes = raw.closesAt ? Date.parse(String(raw.closesAt)) : NaN;

  const supabase = admin();
  const previous = id ? await getJobById(id) : null;
  if (id && !previous) return { ok: false, error: "That job no longer exists." };

  let status: JobStatus = previous?.status || "draft";
  if (mode === "publish") status = "open";
  if (mode === "close") status = "closed";
  if (mode === "draft") status = "draft";
  if (status === "open") {
    if (!str(raw.summary, 400)) return { ok: false, error: "Add a short summary before publishing. It shows on the careers page and in Google." };
    if (blocks.length < 2) return { ok: false, error: "Add the job details before publishing." };
    if (Number.isFinite(closes) && closes <= Date.now()) return { ok: false, error: "The closing date has passed. Move it forward or clear it." };
  }

  const now = new Date().toISOString();
  const row = {
    title,
    slug,
    department: str(raw.department, 80),
    location: str(raw.location, 120) || "Islamabad, Pakistan",
    work_mode: isWorkMode(raw.workMode) ? raw.workMode : "onsite",
    employment_type: isEmploymentType(raw.employmentType) ? raw.employmentType : "full_time",
    experience: str(raw.experience, 80),
    salary_min: salaryMin,
    salary_max: salaryMax,
    salary_currency: /^[A-Z]{3}$/.test(String(raw.salaryCurrency || "")) ? String(raw.salaryCurrency) : "PKR",
    salary_period: isSalaryPeriod(raw.salaryPeriod) ? raw.salaryPeriod : "month",
    show_salary: Boolean(raw.showSalary),
    summary: str(raw.summary, 400),
    cover_url: safeUrl(raw.coverUrl),
    blocks,
    body: blocksToText(blocks),
    featured: Boolean(raw.featured),
    closes_at: Number.isFinite(closes) ? new Date(closes).toISOString() : null,
    status,
    // First time a job opens it gets a posting date; Google shows it as "posted N days ago".
    published_at: status === "open" ? previous?.publishedAt || now : previous?.publishedAt || null,
    updated_at: now
  };

  const result = id
    ? await supabase.from("jobs").update(row).eq("id", id).select("id").single()
    : await supabase.from("jobs").insert(row).select("id").single();
  if (result.error || !result.data) {
    const code = result.error?.code;
    return {
      ok: false,
      error:
        code === "23505"
          ? "Another job already uses that web address."
          : code === "42P01" || result.error?.message?.includes("jobs")
            ? "Run supabase/careers.sql in Supabase to switch on careers."
            : "Could not save. Try again."
    };
  }

  const label = { save: id ? "Saved a job" : "Created a job", publish: "Published a job", close: "Closed a job", draft: "Moved a job to draft" }[mode];
  await logActivity(user, "careers", label, title);
  [...PUBLIC_PATHS, `/careers/${slug}`, "/dashboard/careers"].forEach((path) => revalidatePath(path));
  const wasLive = previous?.status === "open";
  if (status === "open" || wasLive) {
    const changed = [`/careers/${slug}`, "/careers"];
    if (previous && previous.slug !== slug) changed.push(`/careers/${previous.slug}`);
    await pingIndexNow(changed);
  }
  return { ok: true, id: String(result.data.id), slug, status, savedAt: now };
}

export async function uploadJobImage(form: FormData): Promise<{ url?: string; error?: string }> {
  await requireArea("careers", "edit");
  try {
    const url = await storeImage(form.get("file"), "careers");
    return url ? { url } : { error: "Choose an image file." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Upload failed. Run supabase/storage.sql if this is the first upload." };
  }
}

export async function deleteJob(form: FormData) {
  const user = await requireArea("careers", "edit");
  const job = await getJobById(field(form, "id", 40));
  if (!job) redirect("/dashboard/careers?error=1");
  // Applications stay (job_id becomes null, job_title keeps the name).
  const { error } = await admin().from("jobs").delete().eq("id", job.id);
  if (error) redirect("/dashboard/careers?error=1");
  await logActivity(user, "careers", "Deleted a job", job.title);
  [...PUBLIC_PATHS, `/careers/${job.slug}`, "/dashboard/careers"].forEach((path) => revalidatePath(path));
  if (job.status === "open") await pingIndexNow([`/careers/${job.slug}`, "/careers"]);
  redirect("/dashboard/careers?deleted=1");
}

/* ———————————————————————————————— Applications (public form) ———————————————————————————————— */

export type ApplyState = { ok: boolean; error?: string; fields?: Partial<Record<string, string>>; name?: string; email?: string } | null;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LIMIT_PER_HOUR = 5;

async function ipHash() {
  const list = await headers();
  const ip = (list.get("x-forwarded-for") || "").split(",")[0].trim() || list.get("x-real-ip") || "unknown";
  return sha256Hex(`careers:${process.env.DASHBOARD_SECRET || ""}:${ip}`);
}

function cleanLink(value: string) {
  if (!value) return "";
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    return url.hostname.includes(".") ? url.toString().slice(0, 300) : "";
  } catch {
    return "";
  }
}

export async function applyForJob(_previous: ApplyState, form: FormData): Promise<ApplyState> {
  // Bots fill every field and submit instantly; people do neither.
  const startedAt = Number(form.get("started") || 0);
  if (field(form, "website")) return { ok: true, name: "", email: "" };
  if (startedAt && Date.now() - startedAt < 3000) return { ok: false, error: "That was quick. Please check the form and send again." };

  const jobId = field(form, "job", 40);
  const input = {
    name: field(form, "name", 120),
    email: field(form, "email", 200).toLowerCase(),
    phone: field(form, "phone", 30),
    city: field(form, "city", 80),
    linkedin: field(form, "linkedin", 300),
    portfolio: field(form, "portfolio", 300),
    experience: field(form, "experience", 40),
    currentTitle: field(form, "current_title", 120),
    expectedSalary: field(form, "expected_salary", 80),
    notice: field(form, "notice", 80),
    note: field(form, "note", 4000),
    source: field(form, "source", 80)
  };

  const fields: Record<string, string> = {};
  if (input.name.length < 2) fields.name = "Add your full name.";
  if (!EMAIL.test(input.email)) fields.email = "Add an email we can reply to.";
  if (input.phone.replace(/\D/g, "").length < 7) fields.phone = "Add a phone or WhatsApp number.";
  const linkedin = cleanLink(input.linkedin);
  const portfolio = cleanLink(input.portfolio);
  if (input.linkedin && !linkedin) fields.linkedin = "That link does not look right.";
  if (input.portfolio && !portfolio) fields.portfolio = "That link does not look right.";
  if (form.get("consent") !== "on") fields.consent = "Please agree so we can keep your CV for this hiring round.";

  const file = form.get("cv");
  const ext = file instanceof File ? CV_TYPES[file.type] || (file.name.toLowerCase().match(/\.(pdf|docx?)$/)?.[1] ?? "") : "";
  if (!(file instanceof File) || file.size === 0) fields.cv = "Attach your CV.";
  else if (!ext) fields.cv = "Use a PDF or Word file.";
  else if (file.size > CV_MAX_BYTES) fields.cv = "Keep the CV under 4 MB.";

  if (Object.keys(fields).length) return { ok: false, error: "Please fix the highlighted fields.", fields };
  const cv = file as File;

  try {
    let job: Awaited<ReturnType<typeof getJobById>> = null;
    if (jobId) {
      job = await getJobById(jobId).catch(() => null);
      if (!job || !isAccepting(job)) return { ok: false, error: "This role is no longer taking applications. You can still send a general application." };
    }

    const supabase = admin();
    const hash = await ipHash();
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await supabase
      .from("job_applications")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", hash)
      .gte("created_at", hourAgo);
    if (countError) return { ok: false, error: `Applications are not open yet. Please email your CV to ${COMPANY_EMAIL}.` };
    if ((count || 0) >= LIMIT_PER_HOUR) return { ok: false, error: "Too many applications from this connection. Try again in an hour." };

    // One application per person per role every 30 days.
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    let duplicate = supabase.from("job_applications").select("id", { count: "exact", head: true }).eq("email", input.email).gte("created_at", monthAgo);
    duplicate = job ? duplicate.eq("job_id", job.id) : duplicate.is("job_id", null);
    const { count: already } = await duplicate;
    if ((already || 0) > 0) return { ok: false, error: "You have already applied for this recently. We will be in touch, so there is no need to send it again." };

    const bytes = new Uint8Array(await cv.arrayBuffer());
    const kind = ext === "pdf" ? "pdf" : ext === "docx" ? "docx" : "doc";
    if (!looksLikeCv(bytes, kind)) return { ok: false, error: "Please fix the highlighted fields.", fields: { cv: "That file could not be read as a PDF or Word document." } };
    const contentType = Object.keys(CV_TYPES).find((type) => CV_TYPES[type] === kind) || "application/pdf";
    const month = new Date().toISOString().slice(0, 7);
    const path = `${month}/${crypto.randomUUID()}.${kind}`;
    const upload = await supabase.storage.from("cvs").upload(path, bytes, { contentType, upsert: false });
    if (upload.error) return { ok: false, error: `Your CV could not be uploaded. Please try again, or email it to ${COMPANY_EMAIL}.` };

    const originalName = cv.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 120) || `cv.${kind}`;
    const { data: inserted, error } = await supabase
      .from("job_applications")
      .insert({
        job_id: job?.id || null,
        job_title: job?.title || "General application",
        name: input.name,
        email: input.email,
        phone: input.phone,
        city: input.city,
        linkedin_url: linkedin,
        portfolio_url: portfolio,
        experience_years: input.experience,
        current_title: input.currentTitle,
        expected_salary: input.expectedSalary,
        notice_period: input.notice,
        cover_note: input.note,
        cv_path: path,
        cv_name: originalName,
        cv_type: contentType,
        cv_size: cv.size,
        source: input.source,
        ip_hash: hash
      })
      .select("id")
      .single();
    if (error || !inserted) {
      await supabase.storage.from("cvs").remove([path]).catch(() => null);
      return { ok: false, error: `Something went wrong saving your application. Please try again, or email ${COMPANY_EMAIL}.` };
    }

    const roleName = job?.title || "a role at UX4U";
    const link = `/dashboard/careers/applicants/${inserted.id}`;
    try {
      const staff = await listUsers();
      const reviewers = staff.filter((person) => person.active && can(person, "applicants", "view"));
      await Promise.all(
        reviewers.map((person) =>
          notify(person.id, {
            kind: "application",
            body: `${input.name} applied for ${job?.title || "a general role"}.`,
            link,
            email: person.email && emailConfigured() ? { to: person.email, subject: `New application: ${input.name} for ${job?.title || "general"}` } : undefined
          })
        )
      );
      if (!reviewers.length && emailConfigured()) {
        await sendEmail({ to: COMPANY_EMAIL, subject: `New application: ${input.name}`, text: `${input.name} applied for ${roleName}.\n\n${SITE_URL}${link}` });
      }
      if (emailConfigured()) {
        await sendStageEmail({ id: String(inserted.id), name: input.name, email: input.email, jobTitle: job?.title || "", status: "new" }, null);
      }
    } catch {
      // Alerts are best effort; the application is saved.
    }
    revalidatePath("/dashboard/careers");
    return { ok: true, name: input.name, email: input.email };
  } catch {
    // Database or storage unreachable: never show a crash page to an applicant.
    return { ok: false, error: `We could not save your application just now. Please try again in a few minutes, or email your CV to ${COMPANY_EMAIL}.` };
  }
}

/* ———————————————————————————————— Applications (dashboard) ———————————————————————————————— */

export async function updateApplication(form: FormData) {
  const user = await requireArea("applicants", "edit");
  const id = field(form, "id", 40);
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/dashboard/careers/applicants");
  const back = `/dashboard/careers/applicants/${id}`;
  const patch: Record<string, string | number> = { updated_at: new Date().toISOString() };
  const status = field(form, "status", 20);
  if (status) {
    if (!isApplicationStatus(status)) redirect(`${back}?error=1`);
    patch.status = status;
  }
  if (form.has("rating")) patch.rating = Math.max(0, Math.min(5, Math.round(Number(form.get("rating")) || 0)));
  if (form.has("notes")) patch.notes = String(form.get("notes") || "").slice(0, 8000);
  const before = await getApplication(id);
  if (!before) redirect("/dashboard/careers/applicants");
  const { data, error } = await admin().from("job_applications").update(patch).eq("id", id).select("name").single();
  if (error) redirect(`${back}?error=1`);
  if (status && isApplicationStatus(status)) await recordStage(user, [{ id, name: before.name, from: before.status }], status);
  const what = status ? `Moved an applicant to ${status}` : form.has("notes") ? "Updated applicant notes" : "Rated an applicant";
  await logActivity(user, "careers", what, String(data?.name || ""));
  revalidatePath("/dashboard/careers");
  revalidatePath(back);
  redirect(`${back}?saved=${status ? "stage" : "1"}`);
}

/** For news given by phone or WhatsApp: the applicant counts as told without an email. */
export async function markApplicantTold(form: FormData) {
  const user = await requireArea("applicants", "edit");
  const item = await getApplication(field(form, "id", 40));
  if (!item) redirect("/dashboard/careers/applicants");
  await markTold(item.id, item.status);
  await logActivity(user, "careers", `Told an applicant about ${item.status}`, item.name);
  revalidatePath("/dashboard/careers", "layout");
  redirect(`/dashboard/careers/applicants/${item.id}?saved=1`);
}

/** Date, place and interviewer. They fill the invitation, and the interviewer hears about it. */
export async function saveInterview(form: FormData) {
  const user = await requireArea("applicants", "edit");
  const item = await getApplication(field(form, "id", 40));
  if (!item) redirect("/dashboard/careers/applicants");
  const back = `/dashboard/careers/applicants/${item.id}`;
  const local = field(form, "interview_at", 16);
  // The desk works in Pakistan time, whatever the server or the browser is set to.
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? new Date(`${local}:00+05:00`) : null;
  if (!at || Number.isNaN(at.getTime())) redirect(`${back}?error=interview`);
  const chosen = field(form, "interviewer_id", 40);
  const person = /^[0-9a-f-]{36}$/i.test(chosen) ? await getUserById(chosen) : null;
  const where = field(form, "interview_where", 300);
  const earlier = item.status === "new" || item.status === "reviewing" || item.status === "shortlisted";
  const status = earlier ? "interview" : item.status;
  const changed = !item.interviewAt || Date.parse(item.interviewAt) !== at.getTime() || item.interviewWhere !== where;
  const { error } = await admin()
    .from("job_applications")
    .update({
      interview_at: at.toISOString(),
      interview_where: where,
      interviewer_id: person?.active ? person.id : null,
      interviewer_name: person?.active ? person.name : "",
      status,
      updated_at: new Date().toISOString(),
      // A new time or place is news for the applicant, also when the first invitation already went out.
      ...(changed && status === "interview" ? { told_status: "" } : {})
    })
    .eq("id", item.id);
  if (error) redirect(`${back}?error=interview-setup`);
  await recordStage(user, [{ id: item.id, name: item.name, from: item.status }], status);
  if (person?.active && person.id !== user.id && (changed || person.id !== item.interviewerId)) {
    await notify(person.id, { kind: "interview", body: `You interview ${item.name} on ${deskTime(at.toISOString())}${where ? `, ${where}` : ""}.`, link: can(person, "applicants", "view") ? back : "/dashboard", email: { to: person.email, subject: `Interview: ${item.name}` } });
  }
  await logActivity(user, "careers", "Planned an interview", item.name);
  revalidatePath("/dashboard/careers", "layout");
  redirect(`${back}?saved=stage`);
}

export async function deleteApplication(form: FormData) {
  const user = await requireArea("applicants", "edit");
  const id = field(form, "id", 40);
  const supabase = admin();
  const { data } = await supabase.from("job_applications").select("name, cv_path").eq("id", id).maybeSingle();
  if (!data) redirect("/dashboard/careers/applicants");
  if (data.cv_path) await supabase.storage.from("cvs").remove([String(data.cv_path)]);
  const { error } = await supabase.from("job_applications").delete().eq("id", id);
  if (error) redirect(`/dashboard/careers/applicants/${id}?error=1`);
  // Emails to the applicant are personal data too.
  await supabase.from("email_messages").delete().eq("kind", "application").eq("ref_id", id);
  await logActivity(user, "careers", "Deleted an application and its CV", String(data.name || ""));
  revalidatePath("/dashboard/careers");
  redirect("/dashboard/careers/applicants?deleted=1");
}
