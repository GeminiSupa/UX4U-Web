import "server-only";
import type { StaffUser } from "./access";
import { siteFace } from "./content-sites";
import { admin } from "./supabase";

const GRAPH = "https://graph.facebook.com/v27.0";
export const SHARES_SETUP = "Run supabase/social.sql in the UX4U Supabase project first.";

/** Each website shares to its own Facebook Page. */
function page(site: string) {
  const settings: Record<string, { id?: string; token?: string; prefix: string }> = {
    ux4u: { id: process.env.UX4U_FACEBOOK_PAGE_ID, token: process.env.UX4U_FACEBOOK_PAGE_TOKEN, prefix: "UX4U" },
    mindease: { id: process.env.MINDEASE_FACEBOOK_PAGE_ID, token: process.env.MINDEASE_FACEBOOK_PAGE_TOKEN, prefix: "MINDEASE" },
    vakeeldiary: { id: process.env.VAKEELDIARY_FACEBOOK_PAGE_ID, token: process.env.VAKEELDIARY_FACEBOOK_PAGE_TOKEN, prefix: "VAKEELDIARY" }
  };
  const found = settings[site];
  return { id: (found?.id || "").trim(), token: (found?.token || "").trim(), prefix: found?.prefix || "" };
}

export function facebookConfigured(site: string) {
  const { id, token } = page(site);
  return /^\d+$/.test(id) && Boolean(token);
}

type GraphReply = { id?: string; name?: string; error?: { message?: string; code?: number } } | null;

function reason(reply: GraphReply, status: number) {
  const code = reply?.error?.code;
  if (code === 190) return "The Facebook key has expired or was removed. Create a new one and replace it in the server settings.";
  if (code === 10 || code === 200) return "The Facebook key is not allowed to post on this Page. It needs the pages_manage_posts permission.";
  return `Facebook refused it: ${String(reply?.error?.message || `error ${status}`).slice(0, 200)}`;
}

/** The Page's name when the key works, otherwise what is missing. */
export async function facebookStatus(site: string): Promise<{ name: string; problem: string }> {
  const { id, token, prefix } = page(site);
  if (!facebookConfigured(site)) return { name: "", problem: `Add ${prefix}_FACEBOOK_PAGE_ID and ${prefix}_FACEBOOK_PAGE_TOKEN to the UX4U server settings.` };
  try {
    const response = await fetch(`${GRAPH}/${id}?fields=name`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(6000) });
    const reply = (await response.json().catch(() => null)) as GraphReply;
    if (!response.ok || !reply?.id) return { name: "", problem: reason(reply, response.status) };
    const { error } = await admin().from("social_shares").select("id").limit(1);
    return { name: reply.name || "your Page", problem: error ? SHARES_SETUP : "" };
  } catch {
    return { name: "", problem: "Facebook could not be reached." };
  }
}

/** Posts already on Facebook: our post id to the Facebook post id. */
export async function facebookShares() {
  try {
    const { data } = await admin().from("social_shares").select("post_id, external_id").eq("channel", "facebook").neq("external_id", "");
    return new Map((data || []).map((row) => [String(row.post_id), String(row.external_id)]));
  } catch {
    return new Map<string, string>();
  }
}

/** Puts a live article on the website's Facebook Page, once. */
export async function shareOnFacebook(
  user: StaffUser,
  site: string,
  post: { id: string; title: string; slug: string; excerpt: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { id, token } = page(site);
  const face = siteFace(site);
  if (!facebookConfigured(site)) return { ok: false, error: `${face.name} has no Facebook Page connected.` };

  const supabase = admin();
  const mine = () => supabase.from("social_shares").delete().eq("channel", "facebook").eq("post_id", post.id);
  // An attempt Facebook never answered may be tried again after two minutes.
  await mine().eq("external_id", "").lt("created_at", new Date(Date.now() - 120_000).toISOString());
  // Written before sending, so two clicks cannot post twice.
  const claim = await supabase.from("social_shares").insert({ channel: "facebook", site, post_id: post.id, shared_by_name: user.name || user.email });
  if (claim.error) return { ok: false, error: claim.error.code === "23505" ? "Already shared on Facebook." : SHARES_SETUP };

  let response: Response;
  try {
    response = await fetch(`${GRAPH}/${id}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: [post.title, post.excerpt].filter(Boolean).join("\n\n"),
        link: `${face.url}/blog/${post.slug}`,
        access_token: token
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    return { ok: false, error: "Facebook did not answer. Look at the Page before sharing again, it may be there already." };
  }
  const reply = (await response.json().catch(() => null)) as GraphReply;
  if (!response.ok || !reply?.id) {
    await mine();
    return { ok: false, error: reason(reply, response.status) };
  }
  await supabase.from("social_shares").update({ external_id: reply.id }).eq("channel", "facebook").eq("post_id", post.id);
  return { ok: true };
}
