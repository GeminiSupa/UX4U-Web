import "server-only";
import { randomUUID } from "node:crypto";
import { can, type StaffUser } from "./access";
import { listUsers } from "./auth";
import { applicationStatus, employmentLabel, workModeLabel, type ApplicationStatus, type Job } from "./careers-shared";
import { deliverEmail, isEmailAddress } from "./email";
import { HR_FROM_NAME, hrEmailHtml, hrEmailText, unfilledGap } from "./email-brand";
import { hrTemplates } from "./hr-templates";
import { admin } from "./supabase";
import { notify } from "./team";

export const roleOf = (job: Job | null) => (job ? { employment: employmentLabel(job.employmentType), mode: workModeLabel(job.workMode), location: job.location } : null);

type Applicant = { id: string; name: string; email: string; jobTitle: string; status: ApplicationStatus; interviewAt?: string | null; interviewWhere?: string; interviewerName?: string };

/** Remembers which stage the applicant has been emailed about. */
export async function markTold(id: string, status: string) {
  // Nothing to remember it in until supabase/crm.sql has been run; the email itself is still kept.
  await admin().from("job_applications").update({ told_status: status }).eq("id", id);
}

/** Sends the ready-made email of the applicant's stage and keeps it in the conversation. */
export async function sendStageEmail(person: Applicant, by: StaffUser | null, job: Job | null = null): Promise<{ ok: boolean; error: string }> {
  const template = hrTemplates(person, roleOf(job), person).find((item) => item.stage === person.status);
  if (!template) return { ok: false, error: "There is no email for this stage." };
  const gap = unfilledGap(`${template.subject}\n${template.body}`);
  if (gap) return { ok: false, error: `Open the applicant to fill in ${gap}.` };
  if (!isEmailAddress(person.email)) return { ok: false, error: "No valid email address." };
  const id = randomUUID();
  const supabase = admin();
  const kept = await supabase.from("email_messages").insert({
    id,
    kind: "application",
    ref_id: person.id,
    to_email: person.email,
    subject: template.subject,
    body: hrEmailText(template.body),
    sent_by: by && !by.bootstrap ? by.id : null,
    sent_by_name: by ? by.name || by.email : "Sent automatically"
  });
  const result = await deliverEmail({ to: person.email, subject: template.subject, text: hrEmailText(template.body), html: hrEmailHtml(template.body), fromName: HR_FROM_NAME, idempotencyKey: `stage/${id}` });
  if (!kept.error) await supabase.from("email_messages").update(result.ok ? { status: "sent", provider_id: result.id } : { status: "failed", error: result.error }).eq("id", id);
  if (result.ok) await markTold(person.id, person.status);
  return result.ok ? { ok: true, error: "" } : { ok: false, error: result.error };
}

/** Writes down who moved the applicants and tells the rest of the hiring team. */
export async function recordStage(user: StaffUser, moved: { id: string; name: string; from: string }[], to: ApplicationStatus) {
  const changed = moved.filter((person) => person.from !== to);
  if (!changed.length) return;
  const supabase = admin();
  // Both need supabase/crm.sql and are left out without it.
  await supabase.from("application_events").insert(changed.map((person) => ({ application_id: person.id, from_status: person.from, to_status: to, by_name: user.name || user.email })));
  // Older rows have no record of what the applicant knows. From this change on there is one.
  await supabase.from("job_applications").update({ told_status: "" }).in("id", changed.map((person) => person.id)).is("told_status", null);
  const team = (await listUsers()).filter((person) => person.active && person.id !== user.id && can(person, "applicants", "view"));
  const stage = applicationStatus(to).label;
  const one = changed.length === 1;
  const body = `${user.name || "Someone"} moved ${one ? changed[0].name : `${changed.length} applicants`} to ${stage}.`;
  await Promise.all(team.map((person) => notify(person.id, { kind: "stage", body, link: one ? `/dashboard/careers/applicants/${changed[0].id}` : `/dashboard/careers/applicants?status=${to}` })));
}
