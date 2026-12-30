"use server";

import { revalidatePath } from "next/cache";
import { can, type StaffUser } from "./access";
import { getUserById, logActivity, requireArea, requireUser } from "./auth";
import { recordStage, sendStageEmail } from "./applicants";
import { getApplication, getJobById } from "./careers";
import { isApplicationStatus } from "./careers-shared";
import { toldAbout } from "./crm-shared";
import { contentSite, HOME_SITE } from "./content-sites";
import { shareOnFacebook } from "./facebook";
import { pingIndexNow } from "./indexnow";
import { deleteSitePostEverywhere, getSitePost, sendSitePost } from "./site-posts";
import { admin } from "./supabase";
import { canCloseTask, canModifyTask, isPriority, isStatus, normalizeTask, notify } from "./team";

export type BulkState = { ok: boolean; message: string; at: number } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MOST = 500;
/** Each of these waits for another website or Facebook. */
const MOST_SENT = 30;
/** One after the other through one mailbox, within the minute a request may take. */
const MOST_EMAILED = 15;
const NONE = "Nothing was selected.";
const FAILED = "That could not be saved. Try again.";

const answer = (ok: boolean, message: string): BulkState => ({ ok, message, at: Date.now() });
const text = (form: FormData, key: string, max = 120) => String(form.get(key) || "").trim().slice(0, max);
const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;

function picks(form: FormData) {
  return [...new Set(form.getAll("pick").map(String))].slice(0, MOST);
}
const ids = (form: FormData) => picks(form).filter((id) => UUID.test(id));

/** Ids travel in the web address of the database request, so long lists go in parts. */
async function inParts<T>(all: T[], run: (part: T[]) => PromiseLike<{ data: unknown; error: unknown }>, size = 100) {
  const rows: Record<string, unknown>[] = [];
  let failed = false;
  for (let index = 0; index < all.length; index += size) {
    const { data, error } = await run(all.slice(index, index + size));
    if (error) failed = true;
    else rows.push(...((data || []) as Record<string, unknown>[]));
  }
  return { rows, failed };
}

/** "3 posts deleted. 1 was not: reason" */
function summary(done: number, what: string, problems: string[], one: string): BulkState {
  const parts = done ? [`${count(done, one)} ${what}.`] : [];
  if (problems.length) parts.push(`${count(problems.length, one)} not changed: ${[...new Set(problems)].slice(0, 3).join(" ")}`);
  return answer(!problems.length, parts.join(" ") || "Nothing needed changing.");
}

/* ---------------------------------------------------------------- Posts */

const POST_DONE: Record<string, string> = { publish: "published", draft: "moved to drafts", delete: "deleted", facebook: "shared on Facebook" };

const isLiveNow = (post: { published?: unknown; publish_at?: unknown }) =>
  Boolean(post.published) && (!post.publish_at || Date.parse(String(post.publish_at)) <= Date.now());

async function homePosts(user: StaffUser, what: string, wanted: string[], problems: string[]) {
  const table = () => admin().from("posts");
  const found = await inParts(wanted, (part) => table().select("*").in("id", part));
  if (found.failed) problems.push(FAILED);
  const usable = found.rows.filter((post) => (what === "publish" ? !isLiveNow(post) : what === "draft" ? post.published : true));
  if (!usable.length) return 0;

  if (what === "facebook") {
    let shared = 0;
    for (const post of usable) {
      const reply = isLiveNow(post)
        ? await shareOnFacebook(user, HOME_SITE.id, { id: String(post.id), title: String(post.title), slug: String(post.slug), excerpt: String(post.excerpt || "") })
        : { ok: false as const, error: "Only live posts can be shared." };
      if (reply.ok) shared += 1;
      else problems.push(reply.error);
    }
    return shared;
  }

  const target = usable.map((post) => String(post.id));
  const changed = await inParts(target, (part) =>
    what === "delete"
      ? table().delete().in("id", part).select("slug")
      : table().update({ published: what === "publish", publish_at: null, updated_at: new Date().toISOString() }).in("id", part).select("slug")
  );
  if (changed.failed) problems.push(FAILED);
  const slugs = changed.rows.map((post) => String(post.slug));
  ["/", "/blog", "/sitemap.xml", ...slugs.map((slug) => `/blog/${slug}`)].forEach((path) => revalidatePath(path));
  const wasLive = new Set(usable.filter(isLiveNow).map((post) => String(post.slug)));
  const moved = slugs.filter((slug) => what === "publish" || wasLive.has(slug));
  if (moved.length) await pingIndexNow([...moved.map((slug) => `/blog/${slug}`), "/blog"]);
  return slugs.length;
}

async function sitePost(user: StaffUser, what: string, id: string): Promise<{ ok: true; changed: boolean } | { ok: false; error: string }> {
  const post = await getSitePost(id);
  const site = contentSite(post?.site);
  if (!post || !site) return { ok: false, error: "That post no longer exists." };
  if (what === "publish" && isLiveNow(post) && !post.sync_error) return { ok: true, changed: false };
  if (what === "draft" && !post.published && !post.sync_error) return { ok: true, changed: false };
  if (what === "facebook" && !isLiveNow(post)) return { ok: false, error: "Only live posts can be shared." };
  const reply =
    what === "delete" ? await deleteSitePostEverywhere(site, post)
    : what === "facebook" ? await shareOnFacebook(user, site.id, post)
    : await sendSitePost(site, post, { published: what === "publish", publish_at: null });
  return reply.ok ? { ok: true, changed: true } : reply;
}

/** Picks look like "mindease:<id>", because the posts of other websites live in their own table. */
export async function bulkPosts(_previous: BulkState, form: FormData): Promise<BulkState> {
  const user = await requireArea("posts", "edit");
  const what = text(form, "do");
  if (!Object.hasOwn(POST_DONE, what)) return answer(false, NONE);
  const chosen = picks(form).map((pick) => pick.split(":")).filter(([, id]) => UUID.test(id || ""));
  if (!chosen.length) return answer(false, NONE);
  const home = chosen.filter(([site]) => site === HOME_SITE.id).map(([, id]) => id);
  const away = chosen.filter(([site]) => contentSite(site)).map(([, id]) => id);
  if (what === "facebook" && chosen.length > 5) return answer(false, "Share up to 5 posts at a time, so the Page is not flooded.");
  if (away.length > MOST_SENT) return answer(false, `Choose up to ${MOST_SENT} posts of other websites at a time.`);

  const problems: string[] = [];
  let done = home.length ? await homePosts(user, what, home, problems) : 0;
  for (let index = 0; index < away.length; index += 5) {
    const replies = await Promise.all(away.slice(index, index + 5).map((id) => sitePost(user, what, id)));
    for (const reply of replies) {
      if (!reply.ok) problems.push(reply.error);
      else if (reply.changed) done += 1;
    }
  }
  if (done) await logActivity(user, "posts", `${count(done, "post")} ${POST_DONE[what]}`);
  revalidatePath("/dashboard/posts");
  return summary(done, POST_DONE[what], problems, "post");
}

/* ---------------------------------------------------------------- Inquiries */

export async function bulkInquiries(_previous: BulkState, form: FormData): Promise<BulkState> {
  const user = await requireArea("inquiries", "edit");
  const what = text(form, "do");
  const chosen = ids(form);
  if (!chosen.length) return answer(false, NONE);
  const table = () => admin().from("inquiries");
  const now = new Date().toISOString();

  if (what === "delete") {
    const gone = await inParts(chosen, (part) => table().delete().in("id", part).select("id"));
    await inParts(gone.rows.map((row) => String(row.id)), (part) => admin().from("email_messages").delete().eq("kind", "inquiry").in("ref_id", part));
    await logActivity(user, "inquiries", `Deleted ${count(gone.rows.length, "conversation")}`);
    revalidatePath("/dashboard", "layout");
    return gone.failed ? answer(false, FAILED) : answer(true, `${count(gone.rows.length, "conversation")} deleted.`);
  }

  const changes: Record<string, { patch: Record<string, unknown>; done: string }> = {
    done: { patch: { done: true, read_at: now }, done: "marked done" },
    reopen: { patch: { done: false }, done: "reopened" },
    read: { patch: { read_at: now }, done: "marked read" },
    unread: { patch: { read_at: null }, done: "marked unread" },
    spam: { patch: { spam: true, spam_reason: "marked by the team" }, done: "moved to spam" },
    clean: { patch: { spam: false, spam_reason: "" }, done: "moved out of spam" }
  };
  const change = Object.hasOwn(changes, what) ? changes[what] : null;
  if (!change) return answer(false, NONE);
  const saved = await inParts(chosen, (part) => table().update(change.patch).in("id", part).select("email"));
  let failed = saved.failed;
  // Like the single button: a sender's other messages move with them.
  if (what === "spam" || what === "clean") {
    const senders = [...new Set(saved.rows.map((row) => String(row.email || "")).filter(Boolean))];
    failed = (await inParts(senders, (part) => table().update(change.patch).in("email", part).select("id"), 40)).failed || failed;
  }
  await logActivity(user, "inquiries", `${count(saved.rows.length, "conversation")} ${change.done}`);
  revalidatePath("/dashboard", "layout");
  return failed ? answer(false, FAILED) : answer(true, `${count(saved.rows.length, "conversation")} ${change.done}.`);
}

/* ---------------------------------------------------------------- Leads */

export async function bulkLeads(_previous: BulkState, form: FormData): Promise<BulkState> {
  const user = await requireArea("leads", "edit");
  const what = text(form, "do");
  const chosen = ids(form);
  if (!chosen.length) return answer(false, NONE);
  const table = () => admin().from("leads");
  let patch: Record<string, unknown> | null = null;
  let done = "";
  if (what === "contacted" || what === "open") {
    patch = { contacted: what === "contacted" };
    done = what === "contacted" ? "marked contacted" : "marked not contacted";
  } else if (what === "edit") {
    const filled = ["city", "category", "current_pos"].map((key) => [key, text(form, key)]).filter(([, value]) => value);
    if (!filled.length) return answer(false, "Nothing was filled in, so nothing changed.");
    patch = Object.fromEntries(filled);
    done = "updated";
  } else if (what === "delete") done = "deleted";
  else return answer(false, NONE);

  const saved = await inParts(chosen, (part) => (patch ? table().update(patch).in("id", part).select("id") : table().delete().in("id", part).select("id")));
  await logActivity(user, "leads", `${count(saved.rows.length, "lead")} ${done}`);
  revalidatePath("/dashboard/leads");
  return saved.failed ? answer(false, FAILED) : answer(true, `${count(saved.rows.length, "lead")} ${done}.`);
}

/* ---------------------------------------------------------------- Tasks */

export async function bulkTasks(_previous: BulkState, form: FormData): Promise<BulkState> {
  const user = await requireArea("tasks", "view");
  const manage = can(user, "tasks", "edit");
  const what = text(form, "do");
  const chosen = ids(form);
  if (!chosen.length || !["edit", "done", "delete"].includes(what)) return answer(false, NONE);
  const table = () => admin().from("tasks");
  const found = await inParts(chosen, (part) => table().select("*").in("id", part));
  const tasks = found.rows.map((row) => normalizeTask(row));
  const problems: string[] = found.failed ? [FAILED] : [];

  if (what === "delete") {
    const mine = tasks.filter((task) => manage || task.created_by === user.id);
    tasks.slice(mine.length).forEach(() => problems.push("You can only delete tasks you created."));
    const gone = await inParts(mine.map((task) => task.id), (part) => table().delete().in("id", part).select("id"));
    if (gone.failed) problems.push(FAILED);
    if (gone.rows.length) await logActivity(user, "tasks", `Deleted ${count(gone.rows.length, "task")}`);
    revalidatePath("/dashboard/tasks");
    return summary(gone.rows.length, "deleted", problems, "task");
  }

  // The edit window may hold choices that were cancelled, so they only count for "edit".
  const field = (key: string) => (what === "edit" ? text(form, key) : "");
  const status = what === "done" ? "done" : field("status");
  const priority = field("priority");
  const due = Date.parse(field("due_at"));
  const assignee = manage ? field("assignee_id") : "";
  const person = UUID.test(assignee) ? await getUserById(assignee) : null;
  const shared: Record<string, unknown> = {};
  if (isPriority(priority)) shared.priority = priority;
  if (Number.isFinite(due)) shared.due_at = new Date(due).toISOString();
  if (assignee === "none") Object.assign(shared, { assignee_id: null, assignee_name: "" });
  else if (person?.active) Object.assign(shared, { assignee_id: person.id, assignee_name: person.name });
  if (!isStatus(status) && !Object.keys(shared).length) return answer(false, "Nothing was chosen, so nothing changed.");

  const now = new Date().toISOString();
  let done = 0;
  let given = 0;
  for (const task of tasks) {
    if (!canModifyTask(user, task)) {
      problems.push("You can only change your own tasks.");
      continue;
    }
    const patch: Record<string, unknown> = { ...shared, updated_at: now };
    if (isStatus(status) && status !== task.status) {
      // "Done" means approved, the same rule as on the board.
      if ((status === "done" || task.status === "done") && !canCloseTask(user, task)) {
        problems.push(status === "done" ? "A manager approves tasks. Submit yours for review." : "Only a manager can reopen an approved task.");
        continue;
      }
      patch.status = status;
      patch.completed_at = status === "done" ? now : null;
      // Left out when the workspace columns do not exist yet.
      if (status === "review" && !task.submitted_at && "submitted_at" in (found.rows.find((row) => row.id === task.id) || {})) patch.submitted_at = now;
    }
    const { error } = await table().update(patch).eq("id", task.id);
    if (error) problems.push(FAILED);
    else {
      done += 1;
      if (person && patch.assignee_id === person.id && task.assignee_id !== person.id) given += 1;
    }
  }
  // One message for the whole batch, not one for each task.
  if (person && given && person.id !== user.id) {
    const body = `You were assigned ${count(given, "task")}.`;
    await notify(person.id, { kind: "assigned", body, link: "/dashboard/tasks?who=me", email: { to: person.email, subject: body } });
  }
  if (done) await logActivity(user, "tasks", `Updated ${count(done, "task")}`);
  revalidatePath("/dashboard/tasks");
  return summary(done, status === "done" ? "marked done" : "updated", problems, "task");
}

/* ---------------------------------------------------------------- Applicants */

export async function bulkApplicants(_previous: BulkState, form: FormData): Promise<BulkState> {
  const user = await requireArea("applicants", "edit");
  const what = text(form, "do");
  const chosen = ids(form);
  if (!chosen.length) return answer(false, NONE);
  const supabase = admin();
  const table = () => supabase.from("job_applications");

  if (what === "delete") {
    const gone = await inParts(chosen, (part) => table().delete().in("id", part).select("id, cv_path"));
    // CVs and emails are personal data, so they go too.
    const files = gone.rows.map((row) => String(row.cv_path || "")).filter(Boolean);
    const cvs = files.length ? await supabase.storage.from("cvs").remove(files) : { error: null };
    await inParts(gone.rows.map((row) => String(row.id)), (part) => supabase.from("email_messages").delete().eq("kind", "application").in("ref_id", part));
    await logActivity(user, "careers", `Deleted ${count(gone.rows.length, "application")} and the CVs`);
    revalidatePath("/dashboard/careers", "layout");
    if (gone.failed) return answer(false, FAILED);
    return cvs.error
      ? answer(false, `${count(gone.rows.length, "application")} deleted, but the CV files could not be removed. Delete them in Supabase Storage, folder "cvs".`)
      : answer(true, `${count(gone.rows.length, "application")} deleted with the CVs.`);
  }

  if (what === "tell") {
    if (chosen.length > MOST_EMAILED) return answer(false, `Choose up to ${MOST_EMAILED} applicants at a time.`);
    const problems: string[] = [];
    let sent = 0;
    for (const id of chosen) {
      const item = await getApplication(id);
      if (!item) continue;
      if (toldAbout(item)) {
        problems.push("They already know their stage.");
        continue;
      }
      const result = await sendStageEmail(item, user, item.jobId ? await getJobById(item.jobId) : null);
      if (result.ok) sent += 1;
      else problems.push(result.error);
    }
    if (sent) await logActivity(user, "careers", `Emailed ${count(sent, "applicant")} about their stage`);
    revalidatePath("/dashboard/careers", "layout");
    return summary(sent, "emailed", problems, "applicant");
  }

  const status = what === "rejected" ? "rejected" : text(form, "status");
  if (!isApplicationStatus(status)) return answer(false, "Choose a stage first.");
  const before = await inParts(chosen, (part) => table().select("id, name, status").in("id", part));
  const saved = await inParts(chosen, (part) => table().update({ status, updated_at: new Date().toISOString() }).in("id", part).select("id"));
  const moved = new Set(saved.rows.map((row) => String(row.id)));
  await recordStage(user, before.rows.filter((row) => moved.has(String(row.id))).map((row) => ({ id: String(row.id), name: String(row.name), from: String(row.status) })), status);
  await logActivity(user, "careers", `Moved ${count(saved.rows.length, "applicant")} to ${status}`);
  revalidatePath("/dashboard/careers", "layout");
  return saved.failed ? answer(false, FAILED) : answer(true, `${count(saved.rows.length, "applicant")} moved. They have not been emailed yet: use "Email their stage".`);
}

/* ---------------------------------------------------------------- Notifications */

export async function bulkNotifications(_previous: BulkState, form: FormData): Promise<BulkState> {
  const user = await requireUser();
  const what = text(form, "do");
  const chosen = ids(form);
  if (!chosen.length || user.bootstrap || !["read", "unread", "delete"].includes(what)) return answer(false, NONE);
  const table = () => admin().from("notifications");
  const saved = await inParts(chosen, (part) =>
    what === "delete"
      ? table().delete().eq("user_id", user.id).in("id", part).select("id")
      : table().update({ read_at: what === "read" ? new Date().toISOString() : null }).eq("user_id", user.id).in("id", part).select("id")
  );
  revalidatePath("/dashboard", "layout");
  return saved.failed ? answer(false, FAILED) : answer(true, `${count(saved.rows.length, "notification")} ${what === "delete" ? "deleted" : `marked ${what}`}.`);
}
