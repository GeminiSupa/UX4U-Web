"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, canViewTask, type StaffUser } from "./access";
import { logActivity, requireArea } from "./auth";
import { getPostRow } from "./feed";
import { isPostKind, tagsFrom } from "./feed-shared";
import { storeImage } from "./storage";
import { admin } from "./supabase";
import { getTask, notify, staffDirectory } from "./team";

const FEED = "/dashboard/feed";

function text(form: FormData, key: string, max = 300) {
  return String(form.get(key) || "").trim().slice(0, max);
}

function uuid(value: string) {
  return /^[0-9a-f-]{36}$/i.test(value) ? value : "";
}

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function back(form: FormData) {
  const next = text(form, "next", 300);
  return next.startsWith(FEED) ? next : FEED;
}

function withFlag(path: string, flag: string) {
  const [base, hash] = path.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}${flag}${hash ? `#${hash}` : ""}`;
}

async function feedUser() {
  const user = await requireArea("feed", "view");
  if (user.bootstrap) redirect(withFlag(FEED, "error=setup"));
  return user;
}

const canModerate = (user: StaffUser) => can(user, "feed", "edit");

/** @First or @"Full Name" in a post or comment notifies that person (once). */
async function tellMentioned(body: string, user: StaffUser, link: string, where: string, skip: Set<string>) {
  if (!body.includes("@")) return;
  const people = await staffDirectory().catch(() => []);
  const lower = body.toLowerCase();
  for (const person of people) {
    if (person.id === user.id || skip.has(person.id)) continue;
    const first = person.name.split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (lower.includes(`@${person.name.toLowerCase()}`) || (first && new RegExp(`@${first}\\b`).test(lower))) {
      skip.add(person.id);
      await notify(person.id, { kind: "mention", body: `${user.name} mentioned you ${where}: ${body.slice(0, 140)}`, link });
    }
  }
}

export async function createPost(form: FormData) {
  const user = await feedUser();
  const kind = isPostKind(form.get("kind")) ? String(form.get("kind")) : "text";
  const body = text(form, "body", 4000);
  const link_url = safeUrl(text(form, "link_url", 1000));
  let image_url = "";
  try {
    image_url = await storeImage(form.get("image"), "feed");
  } catch {
    redirect(withFlag(FEED, "error=image"));
  }
  const taskId = uuid(text(form, "task_id"));
  const found = taskId ? await getTask(taskId) : null;
  const task = found && canViewTask(user, found) ? found : null;
  if (!body && !image_url && !link_url && !task) redirect(withFlag(FEED, "error=empty"));
  const { data, error } = await admin()
    .from("feed_posts")
    .insert({
      user_id: user.id,
      user_name: user.name,
      kind: image_url ? (kind === "shipped" ? "shipped" : "image") : link_url && kind === "text" ? "link" : kind,
      body,
      image_url,
      link_url,
      task_id: task?.id || null,
      tags: tagsFrom(body, text(form, "tags", 300))
    })
    .select("id")
    .single();
  if (error || !data) redirect(withFlag(FEED, "error=save"));
  await logActivity(user, "tasks", "Posted to the feed", body.slice(0, 80));
  await tellMentioned(body, user, `${FEED}/${data.id}`, "in a post", new Set());
  revalidatePath(FEED);
  redirect(withFlag(FEED, "posted=1"));
}

/** Shares a post to the feed with an optional note. Reblogging a reblog shares the original. */
export async function reblogPost(form: FormData) {
  const user = await feedUser();
  const picked = await getPostRow(uuid(text(form, "post_id")));
  if (!picked) redirect(withFlag(back(form), "error=gone"));
  const original = picked!.reblog_of ? (await getPostRow(picked!.reblog_of)) || picked! : picked!;
  const note = text(form, "body", 2000);
  const { data, error } = await admin()
    .from("feed_posts")
    .insert({
      user_id: user.id,
      user_name: user.name,
      kind: "text",
      body: note,
      reblog_of: original.id,
      tags: tagsFrom(note, text(form, "tags", 300))
    })
    .select("id")
    .single();
  if (error || !data) redirect(withFlag(back(form), "error=save"));
  if (original.user_id && original.user_id !== user.id) {
    await notify(original.user_id, {
      kind: "reblog",
      body: `${user.name} reblogged your post${note ? `: ${note.slice(0, 120)}` : ""}`,
      link: `${FEED}/${data.id}`
    });
  }
  await tellMentioned(note, user, `${FEED}/${data.id}`, "in a reblog", new Set(original.user_id ? [original.user_id] : []));
  revalidatePath(FEED);
  redirect(withFlag(FEED, "reblogged=1"));
}

/** Called from the heart button. Likes always land on the original post. */
export async function toggleLike(postId: string): Promise<{ ok: boolean; liked?: boolean; error?: string }> {
  const user = await requireArea("feed", "view");
  if (user.bootstrap) return { ok: false, error: "Sign in with your own account to like posts." };
  const post = uuid(postId) ? await getPostRow(postId) : null;
  if (!post) return { ok: false, error: "That post is gone." };
  const supabase = admin();
  const { data: existing } = await supabase.from("feed_likes").select("post_id").eq("post_id", post.id).eq("user_id", user.id).maybeSingle();
  if (existing) {
    await supabase.from("feed_likes").delete().eq("post_id", post.id).eq("user_id", user.id);
    return { ok: true, liked: false };
  }
  const { error } = await supabase.from("feed_likes").insert({ post_id: post.id, user_id: user.id });
  if (error) return { ok: false, error: "Could not like that post." };
  if (post.user_id && post.user_id !== user.id) {
    await notify(post.user_id, { kind: "like", body: `${user.name} liked your post${post.body ? `: ${post.body.slice(0, 80)}` : ""}`, link: `${FEED}/${post.id}` });
  }
  return { ok: true, liked: true };
}

export async function addFeedComment(form: FormData) {
  const user = await feedUser();
  const post = await getPostRow(uuid(text(form, "post_id")));
  const to = back(form);
  if (!post) redirect(withFlag(to, "error=gone"));
  const body = text(form, "body", 2000);
  if (!body) redirect(to);
  const { error } = await admin().from("feed_comments").insert({ post_id: post!.id, user_id: user.id, user_name: user.name, body });
  if (error) redirect(withFlag(to, "error=save"));
  const link = `${FEED}/${post!.id}`;
  const told = new Set<string>([user.id]);
  if (post!.user_id && !told.has(post!.user_id)) {
    told.add(post!.user_id);
    await notify(post!.user_id, { kind: "comment", body: `${user.name} replied to your post: ${body.slice(0, 140)}`, link });
  }
  // Others in the conversation hear about new replies too.
  const { data: earlier } = await admin().from("feed_comments").select("user_id").eq("post_id", post!.id).limit(200);
  for (const row of earlier || []) {
    const id = row.user_id ? String(row.user_id) : "";
    if (!id || told.has(id)) continue;
    told.add(id);
    await notify(id, { kind: "comment", body: `${user.name} also replied: ${body.slice(0, 140)}`, link });
  }
  await tellMentioned(body, user, link, "in a reply", told);
  revalidatePath(FEED, "layout");
  redirect(to);
}

export async function deleteFeedComment(form: FormData) {
  const user = await feedUser();
  const id = uuid(text(form, "id"));
  const { data } = await admin().from("feed_comments").select("user_id").eq("id", id).maybeSingle();
  if (data && (data.user_id === user.id || canModerate(user))) await admin().from("feed_comments").delete().eq("id", id);
  revalidatePath(FEED, "layout");
  redirect(back(form));
}

export async function deletePost(form: FormData) {
  const user = await feedUser();
  const post = await getPostRow(uuid(text(form, "id")));
  if (post && (post.user_id === user.id || canModerate(user))) {
    await admin().from("feed_posts").delete().eq("id", post.id);
    await logActivity(user, "tasks", "Deleted a feed post", post.body.slice(0, 80));
  }
  revalidatePath(FEED, "layout");
  redirect(FEED);
}

/** Managers pin announcements to the top of the feed. */
export async function togglePin(form: FormData) {
  const user = await feedUser();
  if (!canModerate(user)) redirect(withFlag(FEED, "error=denied"));
  const post = await getPostRow(uuid(text(form, "id")));
  if (post) await admin().from("feed_posts").update({ pinned: !post.pinned }).eq("id", post.id);
  revalidatePath(FEED, "layout");
  redirect(back(form));
}
