/** Desk areas and who may see or change them. Pure logic, safe on client and server. */

/** Menu headings, in menu order. */
export const AREA_GROUPS = ["Posts by website", "Customers", "Team work", "UX4U website", "Reports"] as const;

/**
 * Every page in the menu, in menu order. The menu and the access choices are both made from this list,
 * so a page added here shows up in both.
 */
export const AREAS = [
  { id: "posts", group: "Posts by website", label: "Posts", href: "/dashboard/posts", hint: "Edit: write and publish on every website" },
  { id: "autopilot", group: "Posts by website", label: "Growth Autopilot", href: "/dashboard/posts/autopilot", hint: "Edit: change the settings and run it. Sending its emails also needs Edit on Leads" },
  { id: "inquiries", group: "Customers", label: "Inbox", href: "/dashboard/inquiries", hint: "Contact form messages and every email to the studio mailbox" },
  { id: "sales", group: "Customers", label: "Sales rep", href: "/dashboard/sales", hint: "View: campaigns and answers. Edit: approve and send emails" },
  { id: "opportunities", group: "Customers", label: "Opportunities", href: "/dashboard/opportunities", hint: "Public posts by people who want to hire. Edit: search, reply and sort them" },
  { id: "leads", group: "Customers", label: "Leads", href: "/dashboard/leads", hint: "Customers and their details" },
  { id: "directory", group: "Customers", label: "Find businesses", href: "/dashboard/directory", hint: "Map search. Saving what you find needs Edit on Leads" },
  { id: "phone", group: "Customers", label: "Phone link", href: "/dashboard/phone", hint: "View: phones and sent messages. Edit: send texts and WhatsApp" },
  { id: "tasks", group: "Team work", label: "Tasks", href: "/dashboard/tasks", hint: "View: own tasks and timer. Edit: manage everyone" },
  { id: "work_projects", group: "Team work", label: "Work projects", href: "/dashboard/tasks/projects", hint: "Edit: create, change and delete projects. Opening a board needs Tasks" },
  { id: "content", group: "Team work", label: "Content studio", href: "/dashboard/studio", hint: "View: write and send for review. Edit: approve, assign, manage brands" },
  { id: "feed", group: "Team work", label: "Team feed", href: "/dashboard/feed", hint: "View: read, post and like. Edit: also remove what others post" },
  { id: "chat", group: "Team work", label: "Team chat", href: "/dashboard/chat", hint: "Channels for the team" },
  { id: "updates", group: "Team work", label: "Weekly updates", href: "/dashboard/updates", hint: "View: post an own update. Edit: follow everyone's hours and blockers" },
  { id: "timesheets", group: "Team work", label: "Timesheets", href: "/dashboard/work", hint: "View: own hours. Edit: everyone's hours" },
  { id: "projects", group: "UX4U website", label: "Case studies", href: "/dashboard/projects", hint: "Finished work shown on ux4u.site" },
  { id: "offers", group: "UX4U website", label: "Offers", href: "/dashboard/offers", hint: "Packages on the home page" },
  { id: "team", group: "UX4U website", label: "Team page", href: "/dashboard/team", hint: "Public team profiles" },
  { id: "careers", group: "UX4U website", label: "Careers", href: "/dashboard/careers", hint: "Edit: post and change jobs" },
  { id: "applicants", group: "UX4U website", label: "Applicants", href: "/dashboard/careers/applicants", hint: "View: applications and CVs. Edit: move, email and delete applicants" },
  { id: "analytics", group: "Reports", label: "Analytics", href: "/dashboard/analytics", hint: "Visitors, sources and KPIs" },
  { id: "trends", group: "Reports", label: "Trend watch", href: "/dashboard/trends", hint: "Weekly AI and web briefing" }
] as const;

export type Area = (typeof AREAS)[number]["id"];
export type Level = "none" | "view" | "edit";
export type Role = "owner" | "member";
export type Permissions = Partial<Record<Area, Level>>;

export type StaffUser = {
  id: string;
  email: string;
  name: string;
  title: string;
  role: Role;
  permissions: Permissions;
  active: boolean;
  sessionVersion: number;
  lastLoginAt: string | null;
  invitePending: boolean;
  /** Signed in with DASHBOARD_PASSWORD before users.sql was run. */
  bootstrap?: boolean;
};

const LEVELS: Level[] = ["none", "view", "edit"];
const AREA_IDS = new Set<string>(AREAS.map((area) => area.id));

/**
 * Pages that used to be part of another area. Until an owner saves a choice for them, they follow that
 * area, so nobody gained or lost a page when they got their own line. `editOnly`: View there gave nothing here.
 */
const FOLLOWS: Partial<Record<Area, { areas: Area[]; editOnly?: boolean }>> = {
  autopilot: { areas: ["posts"] },
  sales: { areas: ["leads"] },
  opportunities: { areas: ["leads"] },
  phone: { areas: ["leads", "inquiries"], editOnly: true },
  work_projects: { areas: ["tasks"] },
  feed: { areas: ["tasks"] },
  updates: { areas: ["tasks"] },
  timesheets: { areas: ["tasks"] },
  applicants: { areas: ["careers"] }
};

export function isArea(value: string): value is Area {
  return AREA_IDS.has(value);
}

export function isLevel(value: unknown): value is Level {
  return typeof value === "string" && (LEVELS as string[]).includes(value);
}

export function levelOf(user: Pick<StaffUser, "role" | "permissions"> | null, area: Area): Level {
  if (!user) return "none";
  if (user.role === "owner") return "edit";
  const level = user.permissions[area];
  if (isLevel(level)) return level;
  const follows = FOLLOWS[area];
  if (!follows) return "none";
  const levels = follows.areas.map((other) => levelOf(user, other));
  if (levels.includes("edit")) return "edit";
  return !follows.editOnly && levels.includes("view") ? "view" : "none";
}

export function can(user: Pick<StaffUser, "role" | "permissions"> | null, area: Area, need: "view" | "edit") {
  const level = levelOf(user, area);
  return need === "view" ? level !== "none" : level === "edit";
}

/** Task view access is personal unless the person manages Tasks. */
export function canViewTask(user: Pick<StaffUser, "id" | "role" | "permissions"> | null, task: { assignee_id: string | null; created_by: string | null }) {
  if (!user || !can(user, "tasks", "view")) return false;
  return can(user, "tasks", "edit") || task.assignee_id === user.id || task.created_by === user.id;
}

export function isOwner(user: Pick<StaffUser, "role"> | null) {
  return user?.role === "owner";
}

/** Keeps only known areas with known levels. "none" is kept only where leaving it out would mean "same as another area". */
export function cleanPermissions(raw: unknown): Permissions {
  const result: Permissions = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isArea(key) && isLevel(value) && (value !== "none" || FOLLOWS[key])) result[key] = value;
  }
  return result;
}

/** Reads `perm_<area>` fields from a submitted form. */
export function permissionsFromEntries(entries: Iterable<[string, unknown]>): Permissions {
  const raw: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (key.startsWith("perm_")) raw[key.slice(5)] = String(value);
  }
  return cleanPermissions(raw);
}

/** Short text that changes whenever a person's role or access does. Open tabs compare it to keep their menu current. */
export function accessKey(user: Pick<StaffUser, "role" | "permissions">) {
  return [user.role, ...AREAS.map((area) => `${area.id}:${levelOf(user, area.id)}`)].join(" ");
}

export function visibleAreas(user: Pick<StaffUser, "role" | "permissions"> | null) {
  return AREAS.filter((area) => can(user, area.id, "view"));
}

/** A project's board is on the Tasks page. Without Tasks, the project list is as far as someone gets. */
export function projectHref(user: Pick<StaffUser, "role" | "permissions">, id: string) {
  return can(user, "tasks", "view") ? `/dashboard/tasks?project=${id}` : "/dashboard/tasks/projects";
}

/** Directory saves rows into Leads, so saving needs edit rights on Leads. */
export function canSaveDirectoryRows(user: Pick<StaffUser, "role" | "permissions"> | null) {
  return can(user, "directory", "view") && can(user, "leads", "edit");
}

/** The Home Cam pages sit outside the dashboard, so signing in returns to them. Anything else is ignored. */
export function afterLogin(next: unknown) {
  return typeof next === "string" && /^\/(cam|view)(\?room=[A-Z0-9]{1,20})?$/.test(next) ? next : "";
}

export function loginPath({ next = "", error = "" }: { next?: string; error?: string }) {
  const query = new URLSearchParams({ ...(error ? { error } : {}), ...(afterLogin(next) ? { next } : {}) }).toString();
  return `/dashboard/login${query ? `?${query}` : ""}`;
}

/** Sign-in lockout: too many failures inside the window blocks further tries. */
export const LOCKOUT = { windowMinutes: 15, perEmail: 5, perIp: 20 } as const;

/** Failures since the most recent success; attempts must be newest first. */
export function failuresSinceSuccess(attempts: { success: boolean }[]) {
  let count = 0;
  for (const attempt of attempts) {
    if (attempt.success) break;
    count += 1;
  }
  return count;
}

export function isLockedOut(emailFailures: number, ipFailures: number) {
  return emailFailures >= LOCKOUT.perEmail || ipFailures >= LOCKOUT.perIp;
}

export const PASSWORD_MIN = 10;

export const MESSAGES = {
  short: `Use at least ${PASSWORD_MIN} characters.`,
  long: "That password is too long.",
  mismatch: "The two passwords do not match.",
  badLink: "This link is not valid.",
  expired: "This link has expired or was already used. Ask an owner for a new one.",
  saveFailed: "Could not save the password. Try again.",
  signInFailed: "Could not sign you in.",
  wrongCurrent: "Your current password did not match."
} as const;

const KNOWN_MESSAGES = new Set<string>(Object.values(MESSAGES));

/** Only echo messages this app wrote, so a crafted URL cannot put its own text on the page. */
export function knownMessage(value: string | undefined) {
  return value && KNOWN_MESSAGES.has(value) ? value : value ? "Something went wrong. Try again." : "";
}

export function passwordProblem(password: string, confirm?: string) {
  if (password.length < PASSWORD_MIN) return MESSAGES.short;
  if (password.length > 200) return MESSAGES.long;
  if (confirm !== undefined && password !== confirm) return MESSAGES.mismatch;
  return "";
}
