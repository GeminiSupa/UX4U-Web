import "server-only";
import { cleanBlocks } from "./blocks";
import type { Post } from "./content";
import type { ContentSite } from "./content-sites";
import { admin } from "./supabase";

export type SitePost = Post & { site: string; lang: string; topic: string; sent_at: string | null; sync_error: string };

export const SITES_SETUP = "Run supabase/sites.sql in the UX4U Supabase project to switch on other websites.";

const asText = (value: unknown) => (typeof value === "string" ? value : "");

function mapSitePost(row: Record<string, unknown>): SitePost {
  return {
    id: String(row.id),
    site: asText(row.site),
    title: asText(row.title),
    slug: asText(row.slug),
    excerpt: asText(row.excerpt),
    body: asText(row.body),
    blocks: row.blocks ?? undefined,
    cover_url: asText(row.cover_url),
    seo_title: asText(row.seo_title),
    seo_description: asText(row.seo_description),
    focus_keyword: asText(row.focus_keyword),
    author_name: "",
    lang: asText(row.lang) || "en",
    topic: asText(row.topic),
    published: Boolean(row.published),
    publish_at: asText(row.publish_at) || null,
    sent_at: asText(row.sent_at) || null,
    sync_error: asText(row.sync_error),
    created_at: asText(row.created_at),
    updated_at: asText(row.updated_at) || asText(row.created_at)
  };
}

/** Posts of one website, or of all of them. */
export async function listSitePosts(site = ""): Promise<{ rows: SitePost[]; ready: boolean }> {
  try {
    const all = admin().from("site_posts").select("*");
    const { data, error } = await (site ? all.eq("site", site) : all).order("updated_at", { ascending: false });
    if (error) return { rows: [], ready: false };
    return { rows: (data || []).map(mapSitePost), ready: true };
  } catch {
    return { rows: [], ready: false };
  }
}

export async function getSitePost(id: string): Promise<SitePost | null> {
  const { data, error } = await admin().from("site_posts").select("*").eq("id", id).maybeSingle();
  return error || !data ? null : mapSitePost(data);
}

/** The key and address of each website. Every site has its own key, so one leak never opens another site. */
function connection(site: ContentSite) {
  const settings: Record<string, { key?: string; url?: string; keyName: string }> = {
    mindease: { key: process.env.MINDEASE_CONTENT_KEY, url: process.env.MINDEASE_CONTENT_URL, keyName: "MINDEASE_CONTENT_KEY" },
    vakeeldiary: { key: process.env.VAKEELDIARY_CONTENT_KEY, url: process.env.VAKEELDIARY_CONTENT_URL, keyName: "VAKEELDIARY_CONTENT_KEY" }
  };
  const found = settings[site.id];
  return { key: found?.key || "", keyName: found?.keyName || "", base: (found?.url || site.url).replace(/\/$/, "") };
}

type Reply = { ok: true } | { ok: false; error: string };

async function call(site: ContentSite, method: "GET" | "POST" | "DELETE", query = "", body?: unknown): Promise<Reply> {
  const { key, keyName, base } = connection(site);
  if (!key) return { ok: false, error: `Add ${keyName} to the UX4U server settings to connect ${site.name}.` };
  // The key must not travel unencrypted, except to this computer while testing.
  if (!/^https:\/\//.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
    return { ok: false, error: `The address of ${site.name} must start with https.` };
  }
  try {
    const response = await fetch(`${base}/api/content/posts${query}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      // A redirect would drop the key or turn the request into a page view.
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(method === "GET" ? 6000 : 20000)
    });
    const reply = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (response.ok && reply?.ok) return { ok: true };
    if (reply?.error) return { ok: false, error: String(reply.error).slice(0, 300) };
    return {
      ok: false,
      error: response.status === 404 ? `${site.name} does not have the new version yet. Deploy it first.` : `${site.name} answered with an error (${response.status}).`
    };
  } catch {
    return { ok: false, error: `${site.name} could not be reached.` };
  }
}

/** Empty when the website is ready to take articles, otherwise what is missing. */
export async function connectionProblem(site: ContentSite) {
  const reply = await call(site, "GET");
  return reply.ok ? "" : reply.error;
}

/**
 * Sends the saved article with the state it should have, and records what the website answered.
 * The state here only changes once the website has accepted it, so the list never claims a post is live when it is not.
 */
export async function sendSitePost(site: ContentSite, post: SitePost, state: { published: boolean; publish_at: string | null }): Promise<Reply> {
  const blocks = cleanBlocks(post.blocks);
  // AI drafts mark facts it could not be sure of, such as a court fee, with [check: ...].
  const open = /\[check:[^\]]*\]?/i.exec(JSON.stringify([post.title, post.excerpt, post.seo_title, post.seo_description, blocks]))?.[0];
  const reply: Reply = state.published && open
    ? { ok: false, error: `Confirm and replace this note first: ${open.slice(0, 120)}` }
    : await call(site, "POST", "", {
        id: post.id,
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        seoTitle: post.seo_title,
        seoDescription: post.seo_description,
        coverUrl: post.cover_url,
        lang: post.lang,
        topic: post.topic,
        status: state.published ? "published" : "draft",
        publishAt: state.publish_at,
        blocks
      });
  const { error } = await admin()
    .from("site_posts")
    .update(reply.ok ? { ...state, sent_at: new Date().toISOString(), sync_error: "" } : { sync_error: reply.error })
    .eq("id", post.id);
  if (reply.ok && error) return { ok: false, error: `${site.name} has the change, but UX4U could not record it. Press the button again.` };
  return reply;
}

/**
 * The website goes first: deleting only our copy would leave a live article nobody can manage.
 * An attempt that failed may still have arrived, so only posts that were never sent skip this.
 */
export async function deleteSitePostEverywhere(site: ContentSite, post: SitePost): Promise<Reply> {
  if (post.sent_at || post.sync_error) {
    const reply = await call(site, "DELETE", `?id=${encodeURIComponent(post.id)}`);
    if (!reply.ok) {
      await admin().from("site_posts").update({ sync_error: `Not deleted. ${reply.error}` }).eq("id", post.id);
      return reply;
    }
  }
  const { error } = await admin().from("site_posts").delete().eq("id", post.id);
  return error ? { ok: false, error: "Could not delete it here. Try again." } : { ok: true };
}
