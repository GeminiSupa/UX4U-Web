"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { afterLogin, failuresSinceSuccess, isLockedOut, LOCKOUT, loginPath } from "./access";
import {
  BOOTSTRAP_ID,
  endSession,
  getUserById,
  logActivity,
  requireArea,
  setupMode,
  startSession,
  usersReady
} from "./auth";
import { passwordsMatch, sha256Hex } from "./session";
import { admin } from "./supabase";
import { pingIndexNow } from "./indexnow";
import { alertNewInquiry } from "./inbox";
import { spamCheck } from "./spam";
import { storeImage } from "./storage";
import { externalLinks, parseUrls, scrapeWebsite } from "./scrape";
import type { MapPlace } from "./maps";

function text(form: FormData, key: string) {
  return String(form.get(key) || "").trim();
}

/** Keep the rest of a map or site import when one address already belongs to a lead. */
async function insertUniqueLeads(rows: Record<string, unknown>[]) {
  const table = () => admin().from("leads");
  const bulk = await table().insert(rows);
  if (!bulk.error) return { saved: rows.length, error: "" };
  if (bulk.error.code !== "23505") return { saved: 0, error: bulk.error.message };
  let saved = 0;
  for (const row of rows) {
    const { error } = await table().insert(row);
    if (!error) saved += 1;
    else if (error.code !== "23505") return { saved, error: error.message };
  }
  return { saved, error: "" };
}

function checked(form: FormData, key: string) {
  return form.get(key) === "on";
}


function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

async function touch(paths: string[]) {
  paths.forEach((path) => revalidatePath(path));
}

/**
 * Setup sign-in: the shared DASHBOARD_PASSWORD, or (only before users.sql runs, when every
 * row in `admins` is an owner) the old single-admin check.
 */
async function setupPasswordOk(email: string, password: string, usersTableReady: boolean) {
  if (!password) return false;
  if (passwordsMatch(password, process.env.DASHBOARD_PASSWORD || "")) return true;
  if (usersTableReady || !email) return false;
  const { data, error } = await admin().rpc("admin_login", { p_email: email, p_password: password });
  return !error && data === true;
}

async function clientIpHash() {
  const list = await headers();
  const ip = (list.get("x-forwarded-for") || "").split(",")[0].trim() || list.get("x-real-ip") || "unknown";
  return sha256Hex(`${process.env.DASHBOARD_SECRET || ""}:${ip}`);
}

async function lockedOut(email: string, ipHash: string) {
  const since = new Date(Date.now() - LOCKOUT.windowMinutes * 60 * 1000).toISOString();
  const supabase = admin();
  const [byEmail, byIp] = await Promise.all([
    supabase
      .from("login_attempts")
      .select("success")
      .eq("email", email)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(LOCKOUT.perEmail + 1),
    supabase
      .from("login_attempts")
      .select("success")
      .eq("ip_hash", ipHash)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(LOCKOUT.perIp + 1)
  ]);
  return isLockedOut(failuresSinceSuccess(byEmail.data || []), failuresSinceSuccess(byIp.data || []));
}

async function recordAttempt(email: string, ipHash: string, success: boolean) {
  await admin().from("login_attempts").insert({ email, ip_hash: ipHash, success });
}

export async function login(form: FormData) {
  const email = text(form, "email").toLowerCase().slice(0, 200);
  const password = String(form.get("password") || "").slice(0, 200);
  const next = afterLogin(form.get("next"));

  const ready = await usersReady();
  const ipHash = await clientIpHash();
  if (ready && (await lockedOut(email, ipHash))) redirect(loginPath({ next, error: "locked" }));

  if (await setupMode()) {
    const ok = await setupPasswordOk(email, password, ready);
    if (ready) await recordAttempt(email, ipHash, ok);
    if (!ok) redirect(loginPath({ next, error: "1" }));
    await startSession(BOOTSTRAP_ID, 1);
    redirect("/dashboard/users");
  }

  const { data, error } = await admin().rpc("staff_login", { p_email: email, p_password: password });
  const user = !error && data ? await getUserById(String(data)) : null;
  await recordAttempt(email, ipHash, Boolean(user));
  if (!user || !user.active) redirect(loginPath({ next, error: "1" }));

  await admin().from("admins").update({ last_login_at: new Date().toISOString() }).eq("id", user.id);
  await startSession(user.id, user.sessionVersion);
  await logActivity(user, "account", "Signed in");
  redirect(next || "/dashboard");
}

export async function logout() {
  await endSession();
  redirect("/dashboard/login");
}

export async function saveTeam(form: FormData) {
  const user = await requireArea("team", "edit");
  const id = text(form, "id");
  let photo_url = text(form, "photo_url");
  try {
    const uploaded = await storeImage(form.get("photo"), "team");
    if (uploaded) photo_url = uploaded;
  } catch {
    redirect("/dashboard/team?error=1");
  }
  const row: Record<string, string | number | boolean> = {
    name: text(form, "name"),
    role: text(form, "role"),
    bio: text(form, "bio"),
    sort_order: Number(text(form, "sort_order") || "0"),
    published: checked(form, "published")
  };
  if (photo_url) row.photo_url = photo_url;
  if (!row.name || !row.role) redirect("/dashboard/team?error=1");
  const supabase = admin();
  const result = id
    ? await supabase.from("team_members").update(row).eq("id", id)
    : await supabase.from("team_members").insert(row);
  if (result.error) redirect("/dashboard/team?error=1");
  await logActivity(user, "team", id ? "Updated a team member" : "Added a team member", String(row.name));
  await touch(["/", "/dashboard/team"]);
  redirect("/dashboard/team");
}

export async function deleteTeam(form: FormData) {
  const user = await requireArea("team", "edit");
  const { error } = await admin().from("team_members").delete().eq("id", text(form, "id"));
  if (error) redirect("/dashboard/team?error=1");
  await logActivity(user, "team", "Removed a team member");
  await touch(["/", "/dashboard/team"]);
  redirect("/dashboard/team");
}

export async function saveProject(form: FormData) {
  const user = await requireArea("projects", "edit");
  const id = text(form, "id");
  let image_url = text(form, "image_url");
  try {
    const uploaded = await storeImage(form.get("image"), "work");
    if (uploaded) image_url = uploaded;
  } catch {
    redirect("/dashboard/projects?error=1");
  }
  const row = {
    name: text(form, "name"),
    url: text(form, "url"),
    summary: text(form, "summary"),
    features: text(form, "features"),
    services: text(form, "services"),
    image_url,
    sort_order: Number(text(form, "sort_order") || "0"),
    published: checked(form, "published")
  };
  if (!row.name || !row.url) redirect("/dashboard/projects?error=1");
  const supabase = admin();
  // A seed-only project (id "seed-…") has no database row yet: saving it stores one.
  const stored = id && !id.startsWith("seed-");
  const result = stored
    ? await supabase.from("projects").update(row).eq("id", id)
    : await supabase.from("projects").insert(row);
  if (result.error) redirect("/dashboard/projects?error=1");
  await logActivity(user, "projects", stored ? "Updated a project" : "Added a project", row.name);
  await touch(["/", "/work", "/dashboard/projects"]);
  redirect("/dashboard/projects");
}

export async function deleteProject(form: FormData) {
  const user = await requireArea("projects", "edit");
  const { error } = await admin().from("projects").delete().eq("id", text(form, "id"));
  if (error) redirect("/dashboard/projects?error=1");
  await logActivity(user, "projects", "Removed a project");
  await touch(["/", "/work", "/dashboard/projects"]);
  redirect("/dashboard/projects");
}

export async function saveOffer(form: FormData) {
  const user = await requireArea("offers", "edit");
  const id = text(form, "id");
  const row = {
    name: text(form, "name"),
    summary: text(form, "summary"),
    points: text(form, "points"),
    sort_order: Number(text(form, "sort_order") || "0"),
    published: checked(form, "published")
  };
  if (!row.name) redirect("/dashboard/offers?error=1");
  const supabase = admin();
  const result = id
    ? await supabase.from("offers").update(row).eq("id", id)
    : await supabase.from("offers").insert(row);
  if (result.error) redirect("/dashboard/offers?error=1");
  await logActivity(user, "offers", id ? "Updated an offer" : "Added an offer", row.name);
  await touch(["/", "/dashboard/offers"]);
  redirect("/dashboard/offers");
}

export async function deleteOffer(form: FormData) {
  const user = await requireArea("offers", "edit");
  const { error } = await admin().from("offers").delete().eq("id", text(form, "id"));
  if (error) redirect("/dashboard/offers?error=1");
  await logActivity(user, "offers", "Removed an offer");
  await touch(["/", "/dashboard/offers"]);
  redirect("/dashboard/offers");
}

export async function savePost(form: FormData) {
  const user = await requireArea("posts", "edit");
  const id = text(form, "id");
  const title = text(form, "title");
  const row = {
    title,
    slug: slugify(text(form, "slug") || title),
    excerpt: text(form, "excerpt"),
    body: text(form, "body"),
    published: checked(form, "published")
  };
  if (!row.title || !row.slug) redirect("/dashboard/posts?error=1");
  const supabase = admin();
  const result = id
    ? await supabase.from("posts").update(row).eq("id", id)
    : await supabase.from("posts").insert(row);
  if (result.error) redirect("/dashboard/posts?error=1");
  await logActivity(user, "posts", id ? "Updated a post" : "Added a post", row.title);
  await touch(["/", "/blog", `/blog/${row.slug}`, "/dashboard/posts"]);
  if (row.published) await pingIndexNow([`/blog/${row.slug}`, "/blog"]);
  redirect("/dashboard/posts");
}

export async function deletePost(form: FormData) {
  const user = await requireArea("posts", "edit");
  const { data: gone } = await admin().from("posts").select("slug, published").eq("id", text(form, "id")).maybeSingle();
  const { error } = await admin().from("posts").delete().eq("id", text(form, "id"));
  if (error) redirect("/dashboard/posts?error=1");
  await logActivity(user, "posts", "Removed a post", String(gone?.slug || ""));
  await touch(["/", "/blog", "/dashboard/posts"]);
  if (gone?.published && gone.slug) await pingIndexNow([`/blog/${gone.slug}`, "/blog"]);
  redirect("/dashboard/posts");
}

function safeNextPath(raw: string) {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) return "/contact?sent=1";
  return raw;
}

const INQUIRIES_PER_HOUR = 5;

/** Why this message belongs in the Spam tab, or "" when it looks genuine. */
async function spamReason(form: FormData, row: { name: string; email: string; company: string; message: string }, ipHash: string) {
  const elapsed = Number(form.get("elapsed") || NaN);
  const check = spamCheck({ ...row, trap: text(form, "fax_number"), elapsed: Number.isFinite(elapsed) ? elapsed : null });
  if (check.spam) return check.reason;
  const inquiries = () => admin().from("inquiries").select("id", { count: "exact", head: true });
  const hourAgo = new Date(Date.now() - 3600000).toISOString();
  const [blocked, flood] = await Promise.all([
    row.email ? inquiries().eq("email", row.email).eq("spam", true) : null,
    inquiries().eq("ip_hash", ipHash).gte("created_at", hourAgo)
  ]);
  if (blocked?.count) return "sender marked as spam before";
  if ((flood.count || 0) >= INQUIRIES_PER_HOUR) return "too many messages in an hour";
  return "";
}

export async function sendInquiry(form: FormData) {
  const next = safeNextPath(text(form, "next") || "/contact?sent=1");
  const fail = next.includes("?") ? `${next.split("?")[0]}?error=1` : "/contact?error=1";
  const row = {
    name: text(form, "name").slice(0, 120),
    email: text(form, "email").toLowerCase().slice(0, 200),
    phone: text(form, "phone").slice(0, 30),
    company: text(form, "company").slice(0, 160),
    service: (text(form, "service") || "Concept to launch").slice(0, 120),
    message: text(form, "message").slice(0, 5000)
  };
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email);
  const phoneOk = row.phone.replace(/\D/g, "").length >= 7;
  if (
    row.name.length < 2 ||
    row.message.length < 2 ||
    (!row.email && !row.phone) ||
    (row.email && !emailOk) ||
    (row.phone && !phoneOk)
  ) {
    redirect(fail);
  }
  const supabase = admin();
  const ipHash = await clientIpHash();
  const reason = await spamReason(form, row, ipHash).catch(() => "");
  let { error } = await supabase.from("inquiries").insert({ ...row, ip_hash: ipHash, spam: Boolean(reason), spam_reason: reason });
  // The sender sees the usual thank-you, so spammers learn nothing. Nobody on the team is alerted.
  const held = Boolean(reason) && !error;
  // Until supabase/inbox.sql has been run again there are no spam columns.
  if (error) ({ error } = await supabase.from("inquiries").insert(row));
  // Keeps submissions working until an existing database runs the phone-column migration.
  if (error) {
    const { phone, ...legacyRow } = row;
    const legacyMessage = phone ? `${legacyRow.message}\n\nPhone / WhatsApp: ${phone}` : legacyRow.message;
    ({ error } = await supabase.from("inquiries").insert({ ...legacyRow, message: legacyMessage }));
  }
  if (error) redirect(fail);
  if (!held) alertNewInquiry(row);
  redirect(next.includes("sent=") ? next : next.includes("?") ? `${next}&sent=1` : `${next}?sent=1`);
}

export async function deleteInquiry(form: FormData) {
  const user = await requireArea("inquiries", "edit");
  const id = text(form, "id");
  const { data } = await admin().from("inquiries").select("name").eq("id", id).maybeSingle();
  const { error } = await admin().from("inquiries").delete().eq("id", id);
  if (error) redirect("/dashboard/inquiries?error=delete");
  await admin().from("email_messages").delete().eq("kind", "inquiry").eq("ref_id", id);
  await logActivity(user, "inquiries", "Deleted an inquiry", String(data?.name || ""));
  await touch(["/dashboard/inquiries"]);
  redirect("/dashboard/inquiries?deleted=1");
}

/** Empties the Spam tab. */
export async function deleteSpam() {
  const user = await requireArea("inquiries", "edit");
  const { data, error } = await admin().from("inquiries").delete().eq("spam", true).select("id");
  if (error) redirect("/dashboard/inquiries?error=delete");
  const ids = (data || []).map((row) => String(row.id));
  for (let index = 0; index < ids.length; index += 100) {
    await admin().from("email_messages").delete().eq("kind", "inquiry").in("ref_id", ids.slice(index, index + 100));
  }
  await logActivity(user, "inquiries", "Emptied spam", `${ids.length} messages`);
  await touch(["/dashboard/inquiries"]);
  redirect("/dashboard/inquiries?deleted=1");
}

export async function collectLeads(form: FormData) {
  const user = await requireArea("leads", "edit");
  const direct = parseUrls(text(form, "urls")).slice(0, 4);
  const directory = text(form, "directory");
  let urls = direct;
  if (directory) {
    try {
      const linked = await externalLinks(directory, 4);
      urls = Array.from(new Set([...direct, ...linked])).slice(0, 4);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not read the directory";
      redirect(`/dashboard/leads?error=${encodeURIComponent(message)}`);
    }
  }
  if (!urls.length) redirect("/dashboard/leads?error=Add%20at%20least%20one%20website");

  const city = text(form, "city");
  const category = text(form, "category");
  const rows = [];
  for (const url of urls) {
    const lead = await scrapeWebsite(url, 3);
    rows.push({ ...lead, city, category });
  }
  const result = await insertUniqueLeads(rows);
  if (result.error) redirect(`/dashboard/leads?error=${encodeURIComponent(result.error)}`);
  if (!result.saved) redirect("/dashboard/leads?error=Those%20addresses%20are%20already%20in%20Leads");
  await logActivity(user, "leads", "Collected leads from websites", `${result.saved} rows`);
  redirect(`/dashboard/leads?saved=${result.saved}`);
}

/** Map listings already in Leads, so saving the same search twice does not duplicate rows. */
async function savedSources(urls: string[]) {
  const known = new Set<string>();
  for (let index = 0; index < urls.length; index += 40) {
    const { data } = await admin().from("leads").select("source_url").in("source_url", urls.slice(index, index + 40));
    (data || []).forEach((row) => known.add(String(row.source_url)));
  }
  return known;
}

export async function saveMapLeads(form: FormData) {
  const user = await requireArea("leads", "edit");
  const picked = new Set(form.getAll("pick").map((value) => String(value)));
  const readSites = form.get("readSites") === "on";
  const next = text(form, "next");
  const dest = next.startsWith("/dashboard/") && !next.includes("//") ? next : "/dashboard/leads";
  const fail = (message: string): never => redirect(`${dest}${dest.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
  const places: MapPlace[] = [];
  for (const raw of form.getAll("place")) {
    try {
      const place = JSON.parse(String(raw)) as MapPlace;
      if (picked.has(place.id)) places.push(place);
    } catch {
      continue;
    }
  }
  if (!places.length) fail("Choose at least one listing");
  const known = await savedSources(places.map((place) => place.source_url).filter(Boolean));
  const rows = [];
  let reads = 0;
  for (const place of places) {
    if (place.source_url && known.has(place.source_url)) continue;
    let emails = place.emails;
    let phones = place.phones;
    let whatsapp = "";
    let contact_name = "";
    let notes = place.address ? `OpenStreetMap. ${place.address}` : "OpenStreetMap listing";
    if (readSites && place.website && reads < 4) {
      reads += 1;
      const scraped = await scrapeWebsite(place.website, 2);
      if (scraped.emails) emails = scraped.emails;
      if (scraped.phones) phones = [phones, scraped.phones].filter(Boolean).join("; ");
      whatsapp = scraped.whatsapp;
      contact_name = scraped.contact_name;
      if (scraped.notes) notes = `${notes}. ${scraped.notes}`;
    }
    rows.push({
      business_name: place.business_name,
      website: place.website,
      emails,
      phones,
      whatsapp,
      contact_name,
      city: place.city,
      category: place.category,
      source_url: place.source_url,
      notes
    });
  }
  if (!rows.length) fail("Those listings are already in Leads");
  const result = await insertUniqueLeads(rows);
  if (result.error) fail(result.error);
  if (!result.saved) fail("Those addresses are already in Leads");
  await logActivity(user, "leads", "Saved map listings to leads", `${result.saved} rows`);
  redirect(`${dest}${dest.includes("?") ? "&" : "?"}saved=${result.saved}`);
}

export type LeadSaved = { ok: boolean; message: string };

/** Saves one row of the Leads list. Answers instead of redirecting, so the person keeps what they typed and their filters. */
export async function updateLead(form: FormData): Promise<LeadSaved> {
  const user = await requireArea("leads", "edit");
  const pos = text(form, "current_pos");
  const details = {
    business_name: text(form, "business_name"),
    city: text(form, "city"),
    website: text(form, "website"),
    emails: text(form, "emails"),
    phones: text(form, "phones"),
    contact_name: text(form, "contact_name")
  };
  const save = (patch: Record<string, string>) => admin().from("leads").update(patch).eq("id", text(form, "id")).select("id");
  let { data, error } = await save({ ...details, current_pos: pos });
  // Until supabase/outreach.sql has been run there is no current_pos column. Everything else can still be saved.
  const noPos = Boolean(error && ["42703", "PGRST204"].includes(error.code) && error.message.includes("current_pos"));
  if (noPos) ({ data, error } = await save(details));
  if (error) {
    console.error("Lead not saved", error.code, error.message);
    return { ok: false, message: error.code === "23505" ? "Not saved. That email address belongs to another lead." : "Not saved. Try again." };
  }
  if (!data?.length) return { ok: false, message: "Not saved. That lead no longer exists." };
  await logActivity(user, "leads", "Updated a lead", details.business_name);
  revalidatePath("/dashboard/leads");
  return noPos && pos
    ? { ok: false, message: "Saved, except Current POS. An owner needs to run supabase/outreach.sql once." }
    : { ok: true, message: "Saved." };
}

export async function deleteLead(form: FormData) {
  const user = await requireArea("leads", "edit");
  const { error } = await admin().from("leads").delete().eq("id", text(form, "id"));
  if (error) redirect("/dashboard/leads?error=Could%20not%20remove%20that%20lead");
  await logActivity(user, "leads", "Removed a lead");
  revalidatePath("/dashboard/leads");
}
