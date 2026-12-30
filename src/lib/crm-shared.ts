/** Rules that link customers across the desk. No server dependencies, so they can be tested directly. */

export const LEAD_STAGES = [
  { id: "new", label: "New", tone: "bg-ink/5 text-ink/70" },
  { id: "contacted", label: "Contacted", tone: "bg-cyan/15 text-ink" },
  { id: "talking", label: "Talking", tone: "bg-amber-100 text-amber-900" },
  { id: "proposal", label: "Proposal sent", tone: "bg-[#efe7fb] text-ink" },
  { id: "won", label: "Won", tone: "bg-lime text-ink" },
  { id: "lost", label: "Lost", tone: "bg-red-50 text-red-800" }
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number]["id"];

export const isLeadStage = (value: unknown): value is LeadStage => LEAD_STAGES.some((stage) => stage.id === value);

/** "New" and "contacted" come from the old switch, so everything that already sets it keeps working. */
export function leadStage(lead: { contacted?: boolean; outcome?: string | null }): LeadStage {
  return isLeadStage(lead.outcome) ? lead.outcome : lead.contacted ? "contacted" : "new";
}

export function stagePatch(stage: LeadStage) {
  return { contacted: stage !== "new", outcome: stage === "new" || stage === "contacted" ? "" : stage };
}

/** Automatic changes only ever move a lead forward: a person's own choice is never undone. */
export function movesForward(from: LeadStage, to: LeadStage) {
  const order: LeadStage[] = ["new", "contacted", "talking", "proposal", "won"];
  return from !== "lost" && order.indexOf(to) > order.indexOf(from);
}

/** Every address in a free text field such as "a@x.com; b@x.com". */
export function addressesIn(text: string) {
  return [...new Set(text.toLowerCase().split(/[\s;,<>]+/).filter((part) => /^[^@]+@[^@]+\.[^@]+$/.test(part)))];
}

/** The last nine digits, which are the same whether a number starts with 0, 92 or +92. */
export function phoneKeys(text: string) {
  return [...new Set(text.split(/[;,/\n]+/).map((part) => part.replace(/\D/g, "")).filter((digits) => digits.length >= 9).map((digits) => digits.slice(-9)))];
}

export type AboutKind = "inquiry" | "application" | "lead";
export const isAboutKind = (value: unknown): value is AboutKind => value === "inquiry" || value === "application" || value === "lead";
/** The area someone needs to open what a task or message is about. */
export const aboutArea = (kind: AboutKind) => (kind === "inquiry" ? "inquiries" : kind === "application" ? "applicants" : "leads");
export const aboutHref = (kind: AboutKind, id: string) =>
  kind === "inquiry" ? `/dashboard/inquiries?id=${id}` : kind === "application" ? `/dashboard/careers/applicants/${id}` : `/dashboard/leads/${id}`;

/** Stages an applicant expects to hear about. */
export const TELL_STAGES = ["reviewing", "shortlisted", "interview", "offer", "hired", "rejected"];

/** Whether the applicant knows their stage: true, false, or null when that was never recorded. */
export function toldAbout(item: { status: string; toldStatus: string | null }) {
  if (!TELL_STAGES.includes(item.status)) return true;
  if (item.toldStatus === null) return null;
  return item.toldStatus === item.status;
}
