"use server";

import { revalidatePath } from "next/cache";
import { blocksToText, cleanBlocks, safeUrl, slugify, type Block } from "./blocks";
import type { StaffUser } from "./access";
import { logActivity, requireArea } from "./auth";
import { contentSite, type ContentSite } from "./content-sites";
import { pingIndexNow } from "./indexnow";
import { getSitePost, sendSitePost, SITES_SETUP } from "./site-posts";
import { storeImage } from "./storage";
import { admin } from "./supabase";

export type SaveResult = { ok: boolean; id?: string; slug?: string; error?: string; savedAt?: string; status?: PostStatus };
export type PostStatus = "draft" | "scheduled" | "live";
type Mode = "save" | "publish" | "schedule" | "unpublish";

function str(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function statusOf(published: boolean, publishAt: string | null): PostStatus {
  if (!published) return "draft";
  return publishAt && Date.parse(publishAt) > Date.now() ? "scheduled" : "live";
}

function isLiveNow(published: boolean, publishAt: string | null) {
  return published && (!publishAt || Date.parse(publishAt) <= Date.now());
}

type PublishState = { published: boolean; publish_at: string | null };
const BAD_TIME = "Pick a time at least a minute from now.";

/** What the pressed button does to a post, or null when the chosen time is not usable. */
function nextState(mode: Mode, publishAt: unknown, current: PublishState): PublishState | null {
  if (mode === "publish") return { published: true, publish_at: null };
  if (mode === "unpublish") return { published: false, publish_at: null };
  if (mode === "save") return current;
  const when = Date.parse(String(publishAt || ""));
  if (!Number.isFinite(when) || when < Date.now() + 60_000) return null;
  return { published: true, publish_at: new Date(when).toISOString() };
}

const LOG_LABEL: Record<Mode, string> = { save: "Saved a post", publish: "Published a post", schedule: "Scheduled a post", unpublish: "Unpublished a post" };

/** Saves an article for another website, then sends it there unless it is still a private draft. */
async function saveForSite(
  user: StaffUser,
  site: ContentSite,
  input: { id: string; mode: Mode; publishAt: unknown; lang: string; topic: string },
  content: { title: string; slug: string; blocks: Block[]; cover_url: string } & Record<string, unknown>
): Promise<SaveResult> {
  const { id, mode } = input;
  if (content.cover_url && !/^https:\/\//.test(content.cover_url)) return { ok: false, error: `The cover image needs a full https address to show on ${site.name}.` };
  const current = id ? await getSitePost(id) : null;
  if (id && current?.site !== site.id) return { ok: false, error: "That post no longer exists." };
  const before: PublishState = { published: Boolean(current?.published), publish_at: current?.publish_at || null };
  const next = nextState(mode, input.publishAt, before);
  if (!next) return { ok: false, error: BAD_TIME };

  // The words are stored first, so nothing is lost when the website cannot be reached.
  const savedAt = new Date().toISOString();
  const row = {
    ...content,
    lang: site.languages.some((item) => item.id === input.lang) ? input.lang : site.languages[0].id,
    topic: site.topics.some((item) => item.id === input.topic) ? input.topic : "",
    updated_at: savedAt
  };
  const table = admin().from("site_posts");
  const { data, error } = id
    ? await table.update(row).eq("id", id).select("id").single()
    : await table.insert({ ...row, site: site.id }).select("id").single();
  if (error || !data) {
    if (error?.code === "23505") return { ok: false, error: `Another ${site.name} post already uses that web address.` };
    return { ok: false, error: /site_posts/.test(error?.message || "") ? SITES_SETUP : "Could not save. Try again." };
  }
  // No revalidatePath: the dashboard is never cached, and a refresh would reset the editor and hide the answer below.
  const saved = { id: String(data.id), slug: content.slug, savedAt };

  if (next.published || before.published || mode === "unpublish") {
    const post = await getSitePost(saved.id);
    const reply = post ? await sendSitePost(site, post, next) : { ok: false as const, error: "The saved post could not be read back." };
    if (!reply.ok) {
      return { ok: false, ...saved, status: statusOf(before.published, before.publish_at), error: `Saved here, but not sent to ${site.name}. ${reply.error}` };
    }
  }
  await logActivity(user, "posts", `${LOG_LABEL[mode]} for ${site.name}`, content.title);
  return { ok: true, ...saved, status: statusOf(next.published, next.publish_at) };
}

export async function savePostEditor(payload: string): Promise<SaveResult> {
  const user = await requireArea("posts", "edit");
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return { ok: false, error: "Could not read the editor data." };
  }
  if (payload.length > 400_000) return { ok: false, error: "This post is too large to save." };

  const id = /^[0-9a-f-]{36}$/i.test(String(raw.id || "")) ? String(raw.id) : "";
  const title = str(raw.title, 200);
  if (!title) return { ok: false, error: "Add a title first." };
  const slug = slugify(str(raw.slug, 120) || title);
  if (!slug) return { ok: false, error: "The web address needs letters or numbers." };
  const blocks = cleanBlocks(raw.blocks);
  const mode: Mode = ["publish", "schedule", "unpublish"].includes(String(raw.mode)) ? (raw.mode as Mode) : "save";

  if (raw.site) {
    const site = contentSite(raw.site);
    if (!site) return { ok: false, error: "Choose a website from the list." };
    return saveForSite(user, site, { id, mode, publishAt: raw.publishAt, lang: str(raw.lang, 10), topic: str(raw.topic, 60) }, {
      title,
      slug,
      excerpt: str(raw.excerpt, 600),
      body: blocksToText(blocks),
      blocks,
      cover_url: safeUrl(raw.coverUrl),
      seo_title: str(raw.seoTitle, 120),
      seo_description: str(raw.seoDescription, 320),
      focus_keyword: str(raw.focusKeyword, 120)
    });
  }

  const supabase = admin();
  let published = false;
  let publish_at: string | null = null;
  let previous: { slug: string; live: boolean } | null = null;
  if (id) {
    const { data: current } = await supabase.from("posts").select("published, publish_at, slug").eq("id", id).maybeSingle();
    if (!current) return { ok: false, error: "That post no longer exists." };
    published = Boolean(current.published);
    publish_at = current.publish_at ? String(current.publish_at) : null;
    previous = { slug: String(current.slug || ""), live: isLiveNow(published, publish_at) };
  }
  const next = nextState(mode, raw.publishAt, { published, publish_at });
  if (!next) return { ok: false, error: BAD_TIME };
  ({ published, publish_at } = next);

  const now = new Date().toISOString();
  const row = {
    title,
    slug,
    excerpt: str(raw.excerpt, 600),
    body: blocksToText(blocks),
    blocks,
    cover_url: safeUrl(raw.coverUrl),
    seo_title: str(raw.seoTitle, 120),
    seo_description: str(raw.seoDescription, 320),
    focus_keyword: str(raw.focusKeyword, 120),
    author_name: str(raw.authorName, 120),
    published,
    publish_at,
    updated_at: now
  };

  const result = id
    ? await supabase.from("posts").update(row).eq("id", id).select("id").single()
    : await supabase.from("posts").insert(row).select("id").single();
  if (result.error || !result.data) {
    const taken = result.error?.code === "23505";
    const missingColumns = result.error?.message?.includes("column");
    return {
      ok: false,
      error: taken
        ? "Another post already uses that web address."
        : missingColumns
          ? "Run supabase/growth.sql in Supabase to enable the new editor."
          : "Could not save. Try again."
    };
  }

  const label = mode === "save" && !id ? "Created a post" : LOG_LABEL[mode];
  await logActivity(user, "posts", label, title);
  ["/", "/blog", `/blog/${slug}`, "/dashboard/posts", "/sitemap.xml"].forEach((path) => revalidatePath(path));
  // Tell Bing and other IndexNow engines when a live page appears, changes, moves or disappears.
  const liveNow = isLiveNow(published, publish_at);
  if (liveNow || previous?.live) {
    const changed = [`/blog/${slug}`, "/blog"];
    if (previous?.live && previous.slug && previous.slug !== slug) changed.push(`/blog/${previous.slug}`);
    await pingIndexNow(changed);
  }
  return { ok: true, id: String(result.data.id), slug, savedAt: now, status: statusOf(published, publish_at) };
}

export async function uploadPostImage(form: FormData): Promise<{ url?: string; error?: string }> {
  await requireArea("posts", "edit");
  try {
    const url = await storeImage(form.get("file"), "journal");
    return url ? { url } : { error: "Choose an image file." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Upload failed. Run supabase/storage.sql if this is the first upload." };
  }
}
