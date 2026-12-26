"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity, requireArea } from "./auth";
import { contentSite } from "./content-sites";
import { deleteSitePostEverywhere, getSitePost, sendSitePost } from "./site-posts";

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
  const reply = await deleteSitePostEverywhere(site, post);
  if (!reply.ok) redirect(`${page}&error=1`);
  await logActivity(user, "posts", `Removed a post from ${site.name}`, post.slug);
  revalidatePath("/dashboard/posts");
  redirect(page);
}
