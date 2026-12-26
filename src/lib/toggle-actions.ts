"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Area } from "./access";
import { logActivity, requireArea, requireUser } from "./auth";
import { pingIndexNow } from "./indexnow";
import { admin } from "./supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a one-click switch may show or hide on the public site. */
const VISIBLE: Record<string, { table: string; area: Area; page: string; label: string; name: string; paths: string[] }> = {
  team: { table: "team_members", area: "team", page: "/dashboard/team", label: "a team member", name: "name", paths: ["/"] },
  projects: { table: "projects", area: "projects", page: "/dashboard/projects", label: "a project", name: "name", paths: ["/", "/work"] },
  offers: { table: "offers", area: "offers", page: "/dashboard/offers", label: "an offer", name: "name", paths: ["/"] },
  posts: { table: "posts", area: "posts", page: "/dashboard/posts", label: "a post", name: "title", paths: ["/", "/blog", "/sitemap.xml"] }
};

export async function setPublished(form: FormData) {
  const kind = String(form.get("kind") || "");
  const target = Object.hasOwn(VISIBLE, kind) ? VISIBLE[kind] : null;
  if (!target) return;
  const user = await requireArea(target.area, "edit");
  const id = String(form.get("id") || "");
  const on = form.get("value") === "1";
  const back = kind === "posts" ? `${target.page}?site=ux4u&error=1` : `${target.page}?error=1`;
  if (!UUID.test(id)) redirect(back);
  const patch: Record<string, unknown> = { published: on };
  // Switching a post by hand replaces any schedule it had.
  if (kind === "posts") Object.assign(patch, { publish_at: null, updated_at: new Date().toISOString() });
  const { data, error } = await admin().from(target.table).update(patch).eq("id", id).select("*").maybeSingle();
  if (error || !data) redirect(back);
  await logActivity(user, target.area, `${on ? "Published" : "Hid"} ${target.label}`, String(data[target.name] || ""));
  [...target.paths, target.page].forEach((path) => revalidatePath(path));
  if (kind === "projects") revalidatePath("/work/[slug]", "page");
  if (kind === "posts" && data.slug) {
    revalidatePath(`/blog/${data.slug}`);
    await pingIndexNow([`/blog/${data.slug}`, "/blog"]);
  }
}

export async function setLeadContacted(form: FormData) {
  const user = await requireArea("leads", "edit");
  const id = String(form.get("id") || "");
  const on = form.get("value") === "1";
  if (!UUID.test(id)) return;
  const { data, error } = await admin().from("leads").update({ contacted: on }).eq("id", id).select("business_name").maybeSingle();
  if (error) redirect(`/dashboard/leads?error=${encodeURIComponent("Could not save that. Run supabase/outreach.sql once, then try again.")}`);
  await logActivity(user, "leads", on ? "Marked a lead contacted" : "Marked a lead not contacted", String(data?.business_name || ""));
  revalidatePath("/dashboard/leads");
}

export async function setNotificationRead(form: FormData) {
  const user = await requireUser();
  const id = String(form.get("id") || "");
  if (!UUID.test(id) || user.bootstrap) return;
  await admin()
    .from("notifications")
    .update({ read_at: form.get("value") === "1" ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("user_id", user.id);
  revalidatePath("/dashboard", "layout");
}
