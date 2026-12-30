/** Careers: labels, formatting and validation shared by the public pages, the editor and the server. */
import { emptyBlock, type Block } from "./blocks";

export const WORK_MODES = [
  { id: "onsite", label: "On-site" },
  { id: "hybrid", label: "Hybrid" },
  { id: "remote", label: "Remote" }
] as const;

export const EMPLOYMENT_TYPES = [
  { id: "full_time", label: "Full-time", schema: "FULL_TIME" },
  { id: "part_time", label: "Part-time", schema: "PART_TIME" },
  { id: "contract", label: "Contract", schema: "CONTRACTOR" },
  { id: "internship", label: "Internship", schema: "INTERN" },
  { id: "temporary", label: "Temporary", schema: "TEMPORARY" }
] as const;

export const SALARY_PERIODS = [
  { id: "month", label: "per month", schema: "MONTH" },
  { id: "year", label: "per year", schema: "YEAR" },
  { id: "hour", label: "per hour", schema: "HOUR" }
] as const;

export const JOB_STATUSES = [
  { id: "draft", label: "Draft" },
  { id: "open", label: "Open" },
  { id: "closed", label: "Closed" }
] as const;

/** Hiring pipeline, in order. */
export const APPLICATION_STATUSES = [
  { id: "new", label: "New", tone: "bg-cyan/15 text-ink" },
  { id: "reviewing", label: "Reviewing", tone: "bg-ink/5 text-ink/80" },
  { id: "shortlisted", label: "Shortlisted", tone: "bg-violet/15 text-ink" },
  { id: "interview", label: "Interview", tone: "bg-amber-100 text-amber-900" },
  { id: "offer", label: "Offer", tone: "bg-lime/50 text-ink" },
  { id: "hired", label: "Hired", tone: "bg-moss/15 text-moss" },
  { id: "rejected", label: "Not a fit", tone: "bg-red-50 text-red-800" }
] as const;

export const DEPARTMENTS = ["Engineering", "AI & Vision", "Design", "Marketing", "Sales", "Operations"] as const;

export type WorkMode = (typeof WORK_MODES)[number]["id"];
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number]["id"];
export type SalaryPeriod = (typeof SALARY_PERIODS)[number]["id"];
export type JobStatus = (typeof JOB_STATUSES)[number]["id"];
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]["id"];

export type Job = {
  id: string;
  title: string;
  slug: string;
  department: string;
  location: string;
  workMode: WorkMode;
  employmentType: EmploymentType;
  experience: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryPeriod: SalaryPeriod;
  showSalary: boolean;
  summary: string;
  coverUrl: string;
  blocks: Block[];
  status: JobStatus;
  featured: boolean;
  closesAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Application = {
  id: string;
  jobId: string | null;
  jobTitle: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  linkedinUrl: string;
  portfolioUrl: string;
  experienceYears: string;
  currentTitle: string;
  expectedSalary: string;
  noticePeriod: string;
  coverNote: string;
  cvPath: string;
  cvName: string;
  cvType: string;
  cvSize: number;
  status: ApplicationStatus;
  rating: number;
  notes: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  /** The stage they were last emailed about. Null when that was never recorded (older rows, or no supabase/crm.sql). */
  toldStatus: string | null;
  interviewAt: string | null;
  interviewWhere: string;
  interviewerId: string | null;
  interviewerName: string;
};

export type ApplicationEvent = { id: string; from_status: string; to_status: string; by_name: string; created_at: string };

export const CV_MAX_BYTES = 4 * 1024 * 1024;
export const CV_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx"
};
/** Checks the first bytes so a renamed file cannot pass as a CV. */
export function looksLikeCv(bytes: Uint8Array, ext: string) {
  const starts = (...sig: number[]) => sig.every((byte, index) => bytes[index] === byte);
  if (ext === "pdf") return starts(0x25, 0x50, 0x44, 0x46); // %PDF
  if (ext === "docx") return starts(0x50, 0x4b, 0x03, 0x04); // zip
  if (ext === "doc") return starts(0xd0, 0xcf, 0x11, 0xe0); // OLE
  return false;
}

export const CV_ACCEPT = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function isWorkMode(value: unknown): value is WorkMode {
  return WORK_MODES.some((mode) => mode.id === value);
}
export function isEmploymentType(value: unknown): value is EmploymentType {
  return EMPLOYMENT_TYPES.some((type) => type.id === value);
}
export function isSalaryPeriod(value: unknown): value is SalaryPeriod {
  return SALARY_PERIODS.some((period) => period.id === value);
}
export function isJobStatus(value: unknown): value is JobStatus {
  return JOB_STATUSES.some((status) => status.id === value);
}
export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return APPLICATION_STATUSES.some((status) => status.id === value);
}

export const workModeLabel = (id: string) => WORK_MODES.find((mode) => mode.id === id)?.label || "";
export const employmentLabel = (id: string) => EMPLOYMENT_TYPES.find((type) => type.id === id)?.label || "";
export const applicationStatus = (id: string) =>
  APPLICATION_STATUSES.find((status) => status.id === id) || APPLICATION_STATUSES[0];

/** A job accepts applications while it is open and its closing date has not passed. */
export function isAccepting(job: Pick<Job, "status" | "closesAt">, now = Date.now()) {
  return job.status === "open" && (!job.closesAt || Date.parse(job.closesAt) > now);
}

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("en")}`;
  }
}

/** "PKR 150,000 – 220,000 per month", or "" when hidden or not set. */
export function salaryLabel(job: Pick<Job, "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod" | "showSalary">) {
  if (!job.showSalary || (!job.salaryMin && !job.salaryMax)) return "";
  const period = SALARY_PERIODS.find((item) => item.id === job.salaryPeriod)?.label || "";
  const low = job.salaryMin || 0;
  const high = job.salaryMax || 0;
  const range =
    low && high && low !== high
      ? `${money(low, job.salaryCurrency)} – ${money(high, job.salaryCurrency).replace(/^[^\d]+/, "")}`
      : money(low || high, job.salaryCurrency);
  return `${range} ${period}`.trim();
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function dateLabel(iso: string | null | undefined) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" }).format(new Date(iso));
}

/** Starting structure for a new job post: the sections candidates look for. */
export function jobTemplate(): Block[] {
  const heading = (text: string): Block => ({ ...emptyBlock("heading"), text } as Block);
  const list = (items: string[], style: "bullet" | "number" = "bullet"): Block => ({ ...emptyBlock("list"), items, style } as Block);
  const paragraph = (text: string): Block => ({ ...emptyBlock("paragraph"), text } as Block);
  return [
    heading("About the role"),
    paragraph("What this person will own, who they will work with, and why the role exists now."),
    heading("What you will do"),
    list(["Responsibility one", "Responsibility two", "Responsibility three"]),
    heading("What we are looking for"),
    list(["Must-have skill or experience", "Must-have skill or experience"]),
    heading("Nice to have"),
    list(["Bonus skill"]),
    heading("What we offer"),
    list(["Salary and review cycle", "Working hours and leave", "Learning budget, equipment, or other benefits"]),
    heading("How we hire"),
    list(["Short call (20 minutes)", "Practical task or portfolio review", "Final conversation with the founders"], "number")
  ];
}
