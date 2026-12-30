import "server-only";
import { cleanBlocks, blocksFromBody } from "./blocks";
import {
  isAccepting,
  isApplicationStatus,
  isEmploymentType,
  isJobStatus,
  isSalaryPeriod,
  isWorkMode,
  type Application,
  type ApplicationEvent,
  type ApplicationStatus,
  type Job
} from "./careers-shared";
import { admin } from "./supabase";

export const JOB_COLUMNS =
  "id, title, slug, department, location, work_mode, employment_type, experience, salary_min, salary_max, salary_currency, salary_period, show_salary, summary, cover_url, blocks, body, status, featured, closes_at, published_at, created_at, updated_at";

// Everything, because the columns of supabase/crm.sql may not be there yet.
const APPLICATION_COLUMNS = "*";

const text = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value) || null);

export function mapJob(row: Record<string, unknown>): Job {
  const blocks = cleanBlocks(row.blocks);
  return {
    id: String(row.id),
    title: text(row.title),
    slug: text(row.slug),
    department: text(row.department),
    location: text(row.location),
    workMode: isWorkMode(row.work_mode) ? row.work_mode : "onsite",
    employmentType: isEmploymentType(row.employment_type) ? row.employment_type : "full_time",
    experience: text(row.experience),
    salaryMin: num(row.salary_min),
    salaryMax: num(row.salary_max),
    salaryCurrency: text(row.salary_currency) || "PKR",
    salaryPeriod: isSalaryPeriod(row.salary_period) ? row.salary_period : "month",
    showSalary: Boolean(row.show_salary),
    summary: text(row.summary),
    coverUrl: text(row.cover_url),
    blocks: blocks.length ? blocks : blocksFromBody(text(row.body)),
    status: isJobStatus(row.status) ? row.status : "draft",
    featured: Boolean(row.featured),
    closesAt: row.closes_at ? String(row.closes_at) : null,
    publishedAt: row.published_at ? String(row.published_at) : null,
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at) || text(row.created_at)
  };
}

function mapApplication(row: Record<string, unknown>): Application {
  return {
    id: String(row.id),
    jobId: row.job_id ? String(row.job_id) : null,
    jobTitle: text(row.job_title),
    name: text(row.name),
    email: text(row.email),
    phone: text(row.phone),
    city: text(row.city),
    linkedinUrl: text(row.linkedin_url),
    portfolioUrl: text(row.portfolio_url),
    experienceYears: text(row.experience_years),
    currentTitle: text(row.current_title),
    expectedSalary: text(row.expected_salary),
    noticePeriod: text(row.notice_period),
    coverNote: text(row.cover_note),
    cvPath: text(row.cv_path),
    cvName: text(row.cv_name),
    cvType: text(row.cv_type),
    cvSize: Number(row.cv_size) || 0,
    status: isApplicationStatus(row.status) ? row.status : "new",
    rating: Math.max(0, Math.min(5, Number(row.rating) || 0)),
    notes: text(row.notes),
    source: text(row.source),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at) || text(row.created_at),
    toldStatus: typeof row.told_status === "string" ? row.told_status : null,
    interviewAt: text(row.interview_at) || null,
    interviewWhere: text(row.interview_where),
    interviewerId: text(row.interviewer_id) || null,
    interviewerName: text(row.interviewer_name)
  };
}

/** Which stages this applicant went through, oldest first. */
export async function applicationEvents(id: string): Promise<ApplicationEvent[]> {
  const { data, error } = await admin().from("application_events").select("*").eq("application_id", id).order("created_at", { ascending: true }).limit(100);
  return error ? [] : ((data || []) as ApplicationEvent[]);
}

/** Interviews from today on, soonest first. */
export async function upcomingInterviews(limit = 10): Promise<Application[]> {
  const { data, error } = await admin()
    .from("job_applications")
    .select(APPLICATION_COLUMNS)
    .eq("status", "interview")
    .gte("interview_at", new Date(Date.now() - 2 * 3600000).toISOString())
    .order("interview_at", { ascending: true })
    .limit(limit);
  return error ? [] : (data || []).map(mapApplication);
}

/** True once supabase/careers.sql has been run. */
export async function careersReady() {
  try {
    const { error } = await admin().from("job_applications").select("id").limit(1);
    return !error;
  } catch {
    return false;
  }
}

/** Jobs accepting applications, featured first, newest first. */
export async function getOpenJobs(): Promise<Job[]> {
  try {
    const { data, error } = await admin()
      .from("jobs")
      .select(JOB_COLUMNS)
      .eq("status", "open")
      .order("featured", { ascending: false })
      .order("published_at", { ascending: false, nullsFirst: false });
    if (error || !data) return [];
    return data.map(mapJob).filter((job) => isAccepting(job));
  } catch {
    return [];
  }
}

/** A job for its public page: open or closed (closed pages say so), never drafts. */
export async function getPublicJob(slug: string): Promise<Job | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  try {
    const { data, error } = await admin().from("jobs").select(JOB_COLUMNS).eq("slug", slug).neq("status", "draft").maybeSingle();
    if (error || !data) return null;
    return mapJob(data);
  } catch {
    return null;
  }
}

export async function getJobById(id: string): Promise<Job | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await admin().from("jobs").select(JOB_COLUMNS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return mapJob(data);
}

export async function getAllJobs(): Promise<Job[]> {
  try {
    const { data, error } = await admin().from("jobs").select(JOB_COLUMNS).order("updated_at", { ascending: false });
    if (error || !data) return [];
    return data.map(mapJob);
  } catch {
    return [];
  }
}

export type ApplicationFilter = { jobId?: string; status?: string; q?: string };

export async function getApplications(filter: ApplicationFilter = {}, limit = 500): Promise<Application[]> {
  try {
    let query = admin().from("job_applications").select(APPLICATION_COLUMNS).order("created_at", { ascending: false }).limit(limit);
    if (filter.jobId === "general") query = query.is("job_id", null);
    else if (filter.jobId && /^[0-9a-f-]{36}$/i.test(filter.jobId)) query = query.eq("job_id", filter.jobId);
    if (filter.status && isApplicationStatus(filter.status)) query = query.eq("status", filter.status);
    const q = (filter.q || "").replace(/[%,()*]/g, " ").trim().slice(0, 80);
    if (q) query = query.or(`name.ilike.%${q}%,email.ilike.%${q}%,current_title.ilike.%${q}%,city.ilike.%${q}%`);
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map(mapApplication);
  } catch {
    return [];
  }
}

export async function getApplication(id: string): Promise<Application | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await admin().from("job_applications").select(APPLICATION_COLUMNS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return mapApplication(data);
}

/** Applications per job and per stage, for the dashboard. */
export async function applicationCounts() {
  const byJob: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  let total = 0;
  try {
    const { data } = await admin().from("job_applications").select("job_id, status").limit(5000);
    for (const row of data || []) {
      const job = row.job_id ? String(row.job_id) : "general";
      byJob[job] = (byJob[job] || 0) + 1;
      byStatus[String(row.status)] = (byStatus[String(row.status)] || 0) + 1;
      total += 1;
    }
  } catch {
    // Table not created yet: show zeros.
  }
  return { byJob, byStatus, total };
}

/** A link to the private CV that works for ten minutes. */
export async function cvLink(path: string, download?: string) {
  if (!path) return "";
  const { data, error } = await admin()
    .storage.from("cvs")
    .createSignedUrl(path, 600, download ? { download } : undefined);
  return error || !data ? "" : data.signedUrl;
}

export type { ApplicationStatus };
