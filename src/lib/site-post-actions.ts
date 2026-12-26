"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity, requireArea } from "./auth";
import { contentSite } from "./content-sites";
import { getSitePost, removeFromSite, sendSitePost } from "./site-posts";
import { admin } from "./supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function target(form: FormData) {
  const user = await requireArea("posts", "edit");
  const id = String(form.get("id") || "");
  const post = UUID.test(id) ? await getSitePost(id) : null;
  const site = contentSite(post?.site);
  if (!post || !site) redirect("/dashboard/posts?error=1");
  return { user, post: post!, site: site!, page: `/dashboard/posts?site=${site!.id}` };
}

/** The Live / Draft switch in the list. A failure is kept on the post and shown under its title. */
export async function setSitePostPublished(form: FormData) {
  const { user, post, site, page } = await target(form);
  const on = form.get("value") === "1";
  const reply = await sendSitePost(site, post, { published: on, publish_at: null });
  if (!reply.ok) redirect(`${page}&error=1`);
  await logActivity(user, "posts", on ? `Published a post on ${site.name}` : `Hid a post on ${site.name}`, post.title);
  revalidatePath("/dashboard/posts");
}

export async function deleteSitePost(form: FormData) {
  const { user, post, site, page } = await target(form);
  // The website goes first: deleting only our copy would leave a live article nobody can manage.
  // An attempt that failed may still have arrived, so only posts that were never sent skip this.
  if (post.sent_at || post.sync_error) {
    const reply = await removeFromSite(site, post.id);
    if (!reply.ok) {
      await admin().from("site_posts").update({ sync_error: `Not deleted. ${reply.error}` }).eq("id", post.id);
      redirect(`${page}&error=1`);
    }
  }
  const { error } = await admin().from("site_posts").delete().eq("id", post.id);
  if (error) redirect(`${page}&error=1`);
  await logActivity(user, "posts", `Removed a post from ${site.name}`, post.slug);
  revalidatePath("/dashboard/posts");
  redirect(page);
}
