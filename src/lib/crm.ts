import "server-only";
import { can, canViewTask, projectHref, type StaffUser } from "./access";
import { applicationStatus } from "./careers-shared";
import { aboutArea, aboutHref, toldAbout, TELL_STAGES, addressesIn, leadStage, LEAD_STAGES, movesForward, phoneKeys, stagePatch, type AboutKind, type LeadStage } from "./crm-shared";
import type { Lead } from "./data";
import { PROSPECT_STATUSES, type ProspectStatus } from "./sales/shared";
import { admin } from "./supabase";
import { STATUSES } from "./team";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Row = Record<string, unknown>;

/** Rows, or nothing when that part of the desk has not been set up. */
async function rows(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> {
  try {
    const { data, error } = await query;
    return error ? [] : ((data || []) as Row[]);
  } catch {
    return [];
  }
}

/** True once supabase/crm.sql has been run. */
export async function crmReady() {
  try {
    return !(await admin().from("leads").select("outcome").limit(1)).error;
  } catch {
    return false;
  }
}

export async function getLead(id: string): Promise<Lead | null> {
  if (!UUID.test(id)) return null;
  const [row] = await rows(admin().from("leads").select("*").eq("id", id).limit(1));
  return (row as unknown as Lead) || null;
}

/** The lead with this email address, newest first. The column is free text that may hold several. */
export async function leadWithEmail(email: string): Promise<Lead | null> {
  const address = email.trim().toLowerCase();
  if (!address.includes("@")) return null;
  const key = await admin().from("lead_email_keys").select("lead_id").eq("email", address).maybeSingle();
  if (!key.error && key.data?.lead_id) return getLead(String(key.data.lead_id));
  const found = await rows(admin().from("leads").select("*").ilike("emails", `%${address.replace(/[%_\\]/g, "\\$&")}%`).order("created_at", { ascending: false }).limit(20));
  return ((found as unknown as Lead[]).find((lead) => addressesIn(lead.emails).includes(address)) as Lead) || null;
}

/** Moves a lead ahead because of something that happened elsewhere. Never back, and never out of "lost". */
export async function advanceLead(id: string | null | undefined, to: LeadStage) {
  const lead = id ? await getLead(id) : null;
  if (!lead || !movesForward(leadStage(lead), to)) return;
  const { error } = await admin().from("leads").update(stagePatch(to)).eq("id", lead.id);
  // Until supabase/crm.sql has been run there is only the old switch.
  if (error) await admin().from("leads").update({ contacted: true }).eq("id", lead.id);
}

export type Related = { key: string; what: string; title: string; note: string; href: string; at: string };

/** Everything else the desk knows about one person or company, limited to what this user may open. */
export async function relatedTo(
  user: StaffUser,
  who: { kind: AboutKind; id: string; emails: string; phones: string; leadId?: string | null }
): Promise<Related[]> {
  const supabase = admin();
  const emails = addressesIn(who.emails);
  const [seesLeads, seesInbox, seesApplicants, seesTasks, seesSales, seesPosts, seesProjects] = (["leads", "inquiries", "applicants", "tasks", "sales", "opportunities", "work_projects"] as const).map((area) => can(user, area, "view"));
  const leadIds = new Set<string>([who.kind === "lead" ? who.id : "", who.leadId || ""].filter(Boolean));
  if (who.kind === "inquiry") for (const email of emails) leadIds.add((await leadWithEmail(email))?.id || "");
  leadIds.delete("");
  const leads = [...leadIds];
  const none = Promise.resolve([] as Row[]);
  const byEmail = (table: string) => (emails.length ? rows(supabase.from(table).select("*").in("email", emails).limit(20)) : none);
  const byLead = (table: string, column = "lead_id") => (leads.length ? rows(supabase.from(table).select("*").in(column, leads).limit(20)) : none);
  const tasksOf = (kind: AboutKind, ids: string[]) => (ids.length ? rows(supabase.from("tasks").select("*").eq("about_kind", kind).in("about_id", ids).limit(50)) : none);

  const [leadRows, inboxByEmail, inboxByLead, applications, salesByEmail, salesByLead, posts, projects] = await Promise.all([
    seesLeads && leads.length ? rows(supabase.from("leads").select("*").in("id", leads)) : none,
    seesInbox ? byEmail("inquiries") : none,
    seesInbox ? byLead("inquiries") : none,
    seesApplicants ? byEmail("job_applications") : none,
    seesSales ? byEmail("sales_prospects") : none,
    seesSales ? byLead("sales_prospects") : none,
    seesPosts ? byLead("opportunities") : none,
    seesProjects ? byLead("work_projects", "customer_id") : none
  ]);
  const inbox = [...inboxByEmail, ...inboxByLead].filter((row) => !row.spam);
  const inquiryIds = [...new Set([...(who.kind === "inquiry" ? [who.id] : []), ...(who.kind === "lead" ? inbox.map((row) => String(row.id)) : [])])];
  const keys = phoneKeys(who.phones);
  const [own, viaLead, viaInbox, texts] = await Promise.all([
    seesTasks && who.kind === "application" ? tasksOf("application", [who.id]) : none,
    seesTasks ? tasksOf("lead", leads) : none,
    seesTasks ? tasksOf("inquiry", inquiryIds) : none,
    can(user, "phone", "view") && keys.length
      ? Promise.all(keys.slice(0, 4).map((key) => rows(supabase.from("relay_outbox").select("*").like("to_number", `%${key}`).order("created_at", { ascending: false }).limit(5)))).then((lists) => lists.flat())
      : none
  ]);

  const text = (value: unknown) => String(value || "");
  const list: Related[] = [
    ...leadRows.map((row) => ({ key: `lead:${row.id}`, what: "Lead", title: text(row.business_name) || text(row.contact_name) || "Lead", note: LEAD_STAGES.find((stage) => stage.id === leadStage(row as Lead))!.label, href: aboutHref("lead", text(row.id)), at: text(row.created_at) })),
    ...inbox.map((row) => ({ key: `inquiry:${row.id}`, what: row.source === "email" ? "Email" : "Inquiry", title: text(row.service) || text(row.message).slice(0, 80), note: row.done ? "Done" : row.replied_at ? "Answered" : "Waiting", href: aboutHref("inquiry", text(row.id)), at: text(row.last_at || row.created_at) })),
    ...applications.map((row) => ({ key: `application:${row.id}`, what: "Application", title: text(row.job_title), note: applicationStatus(text(row.status)).label, href: aboutHref("application", text(row.id)), at: text(row.created_at) })),
    ...[...salesByEmail, ...salesByLead].map((row) => ({ key: `sales:${row.id}`, what: "Sales rep", title: text(row.company) || text(row.domain), note: PROSPECT_STATUSES[row.status as ProspectStatus] || "", href: ["replied", "interested", "won", "later"].includes(text(row.status)) ? `/dashboard/sales/replies?id=${row.id}` : `/dashboard/sales/${row.campaign_id}`, at: text(row.updated_at) })),
    ...posts.map((row) => ({ key: `post:${row.id}`, what: "Opportunity", title: text(row.title), note: text(row.status), href: `/dashboard/opportunities?status=${row.status}&id=${row.id}`, at: text(row.created_at) })),
    ...projects.map((row) => ({ key: `project:${row.id}`, what: "Project", title: text(row.name), note: text(row.status), href: projectHref(user, text(row.id)), at: text(row.created_at) })),
    ...[...own, ...viaLead, ...viaInbox].filter((row) => canViewTask(user, row as { assignee_id: string | null; created_by: string | null })).map((row) => ({ key: `task:${row.id}`, what: "Task", title: text(row.title), note: [STATUSES.find((status) => status.id === row.status)?.label, text(row.assignee_name)].filter(Boolean).join(", "), href: `/dashboard/tasks/${row.id}`, at: text(row.created_at) })),
    ...texts.map((row) => ({ key: `text:${row.id}`, what: row.channel === "whatsapp" ? "WhatsApp" : "SMS", title: text(row.body).slice(0, 80), note: text(row.status), href: "/dashboard/phone", at: text(row.created_at) }))
  ];
  const seen = new Set([`${who.kind}:${who.id}`]);
  return list
    .filter((item) => !seen.has(item.key) && Boolean(seen.add(item.key)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 40);
}

/** The customer or applicant a task is about, when this user may open that page. */
export async function aboutTask(user: StaffUser, task: { about_kind?: AboutKind | null; about_id?: string | null }) {
  const { about_kind: kind, about_id: id } = task;
  if (!kind || !id) return null;
  if (!can(user, aboutArea(kind), "view")) return null;
  const table = kind === "inquiry" ? "inquiries" : kind === "application" ? "job_applications" : "leads";
  const [row] = await rows(admin().from(table).select("*").eq("id", id).limit(1));
  if (!row) return null;
  return { href: aboutHref(kind, id), label: `${kind === "inquiry" ? "Inbox" : kind === "application" ? "Applicant" : "Lead"}: ${row.name || row.business_name || row.contact_name || "Open"}` };
}

/** What Home shows from hiring and customers: someone's own interviews, leads to follow up, and applicants who wait. */
export async function dayWork(user: StaffUser, today: string) {
  const supabase = admin();
  const movesApplicants = can(user, "applicants", "edit");
  const none = Promise.resolve([] as Row[]);
  const [interviews, leads, fresh, moved] = await Promise.all([
    rows(supabase.from("job_applications").select("id, name, job_title, interview_at, interview_where").eq("interviewer_id", user.id).eq("status", "interview").gte("interview_at", new Date(Date.now() - 3600000).toISOString()).order("interview_at", { ascending: true }).limit(5)),
    can(user, "leads", "edit") ? rows(supabase.from("leads").select("*").lte("follow_up_on", today).or(`owner_id.eq.${user.id},owner_id.is.null`).order("follow_up_on", { ascending: true }).limit(20)) : none,
    movesApplicants ? rows(supabase.from("job_applications").select("id").eq("status", "new").limit(200)) : none,
    movesApplicants ? rows(supabase.from("job_applications").select("status, told_status").in("status", TELL_STAGES).limit(500)) : none
  ]);
  return {
    interviews: interviews.map((row) => ({ id: String(row.id), name: String(row.name), job: String(row.job_title), at: String(row.interview_at), where: String(row.interview_where || "") })),
    leads: leads.filter((row) => !["won", "lost"].includes(String(row.outcome))).map((row) => ({ id: String(row.id), name: String(row.business_name || row.contact_name || "Lead"), on: String(row.follow_up_on) })),
    newApplicants: fresh.length,
    notTold: moved.filter((row) => toldAbout({ status: String(row.status), toldStatus: row.told_status as string | null }) === false).length
  };
}
