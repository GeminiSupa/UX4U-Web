import "server-only";
import {
  currentProjectName,
  currentSiteUrl,
  projectSlug,
  seedOffers,
  seedPosts,
  seedProjects,
  seedTeam,
  sortProjects,
  type Offer,
  type Post,
  type Project,
  type TeamMember
} from "./content";
import { codePosts } from "./journal-posts";
import { admin } from "./supabase";

type Ready<T> = { rows: T[]; ready: boolean };

function asText(value: unknown) {
  return typeof value === "string" ? value : "";
}

function mapTeam(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row.id),
    name: asText(row.name),
    role: asText(row.role),
    bio: asText(row.bio),
    photo_url: asText(row.photo_url),
    profile_url: asText(row.profile_url) || undefined,
    sort_order: Number(row.sort_order) || 0,
    published: Boolean(row.published)
  };
}

function enrichProject(partial: Omit<Project, "slug" | "image_alt"> & { slug?: string; image_alt?: string }): Project {
  const name = currentProjectName(partial.name);
  const seed = seedProjects.find(
    (item) => item.name === name || item.url === partial.url || item.slug === partial.slug
  );
  const slug = partial.slug || seed?.slug || projectSlug(name, partial.url);
  return {
    ...partial,
    name,
    url: currentSiteUrl(partial.url),
    slug,
    image_alt: partial.image_alt || seed?.image_alt || `${name} homepage`,
    challenge: partial.challenge ?? seed?.challenge,
    result: partial.result ?? seed?.result,
    quote: partial.quote ?? seed?.quote,
    scope: partial.scope ?? seed?.scope,
    operations: partial.operations ?? seed?.operations
  };
}

function mapProject(row: Record<string, unknown>): Project {
  return enrichProject({
    id: String(row.id),
    name: asText(row.name),
    url: asText(row.url),
    summary: asText(row.summary),
    features: asText(row.features),
    services: asText(row.services),
    image_url: asText(row.image_url),
    sort_order: Number(row.sort_order) || 0,
    published: Boolean(row.published)
  });
}

function mapOffer(row: Record<string, unknown>): Offer {
  return {
    id: String(row.id),
    name: asText(row.name),
    summary: asText(row.summary),
    points: asText(row.points),
    sort_order: Number(row.sort_order) || 0,
    published: Boolean(row.published)
  };
}

function mapPost(row: Record<string, unknown>): Post {
  return {
    id: String(row.id),
    title: asText(row.title),
    slug: asText(row.slug),
    excerpt: asText(row.excerpt),
    body: asText(row.body),
    published: Boolean(row.published),
    created_at: asText(row.created_at),
    blocks: row.blocks ?? undefined,
    cover_url: asText(row.cover_url),
    seo_title: asText(row.seo_title),
    seo_description: asText(row.seo_description),
    focus_keyword: asText(row.focus_keyword),
    author_name: asText(row.author_name),
    publish_at: row.publish_at ? asText(row.publish_at) : null,
    updated_at: asText(row.updated_at) || asText(row.created_at)
  };
}

/** Live on the site: published and its scheduled time has passed. */
export function isLive(post: Post, now = Date.now()) {
  return post.published && (!post.publish_at || Date.parse(post.publish_at) <= now);
}

async function readTable<T>(
  table: string,
  map: (row: Record<string, unknown>) => T,
  fallback: T[],
  publishedOnly: boolean
): Promise<Ready<T>> {
  try {
    const supabase = admin();
    let query = supabase.from(table).select("*");
    if (publishedOnly) query = query.eq("published", true);
    if (table !== "posts") query = query.order("sort_order", { ascending: true });
    else query = query.order("created_at", { ascending: false });
    const { data, error } = await query;
    if (error) return { rows: fallback, ready: false };
    return { rows: ((data || []) as Record<string, unknown>[]).map(map), ready: true };
  } catch {
    return { rows: fallback, ready: false };
  }
}

export async function databaseReady() {
  try {
    const { error } = await admin().from("site_settings").select("id").limit(1);
    return !error;
  } catch {
    return false;
  }
}

async function fillIfEmpty(
  table: string,
  rows: Record<string, unknown>[]
) {
  const supabase = admin();
  const existing = await supabase.from(table).select("id", { count: "exact", head: true });
  if (existing.error) return existing.error.message;
  if ((existing.count || 0) > 0) return "";
  const inserted = await supabase.from(table).insert(rows);
  return inserted.error?.message || "";
}

export async function ensureSeed() {
  const supabase = admin();
  const settings = await supabase.from("site_settings").select("seeded").eq("id", 1).maybeSingle();
  if (settings.error) return false;
  if (settings.data?.seeded) return true;
  // Claim the job first: two page loads at once must not both fill the tables.
  const claim = settings.data
    ? await supabase.from("site_settings").update({ seeded: true }).eq("id", 1).eq("seeded", false).select("id")
    : await supabase.from("site_settings").insert({ id: 1, seeded: true }).select("id");
  if (claim.error || !claim.data?.length) return false;

  const withoutId = <T extends { id: string }>(rows: T[]) => rows.map(({ id: _id, ...row }) => row);
  const projectRows = seedProjects.map(
    ({ id: _id, slug: _slug, image_alt: _alt, challenge: _c, result: _r, quote: _q, scope: _s, operations: _o, ...row }) => row
  );
  const problems = await Promise.all([
    // profile_url is not a database column.
    fillIfEmpty("team_members", seedTeam.map(({ id: _id, profile_url: _profile, ...row }) => row)),
    fillIfEmpty("projects", projectRows),
    fillIfEmpty("offers", withoutId(seedOffers)),
    fillIfEmpty("posts", withoutId(seedPosts))
  ]);
  if (!problems.some(Boolean)) return true;
  await supabase.from("site_settings").update({ seeded: false }).eq("id", 1);
  return false;
}

export async function getTeam(publishedOnly = true) {
  const result = await readTable("team_members", mapTeam, seedTeam, publishedOnly);
  return result.ready ? result.rows.filter((row) => (publishedOnly ? row.published : true)) : seedTeam;
}

/** Projects added to the seed after the database was first filled. Shown until the database has its own row. */
const LATE_SEED_SLUGS = ["lubb-al-mandumah"];

export async function getProjects(publishedOnly = true) {
  const result = await readTable("projects", mapProject, seedProjects, false);
  if (!result.ready) return sortProjects(seedProjects);
  const stored = result.rows.map((row) => enrichProject(row));
  const missing = seedProjects.filter(
    (seed) => LATE_SEED_SLUGS.includes(seed.slug) && !stored.some((row) => row.slug === seed.slug)
  );
  const rows = [...stored, ...missing];
  return sortProjects(publishedOnly ? rows.filter((row) => row.published) : rows);
}

export async function getProject(slug: string) {
  const projects = await getProjects(true);
  return projects.find((project) => project.slug === slug) || null;
}

export async function getOffers(publishedOnly = true) {
  const result = await readTable("offers", mapOffer, seedOffers, publishedOnly);
  return result.ready ? result.rows : seedOffers;
}

export async function getPosts(publishedOnly = true) {
  const result = await readTable("posts", mapPost, seedPosts, publishedOnly);
  const rows = result.ready ? result.rows : seedPosts;
  if (!publishedOnly) return rows;
  const slugs = new Set(rows.map((post) => post.slug));
  return [...rows, ...codePosts.filter((post) => !slugs.has(post.slug))]
    .filter((post) => isLive(post))
    .sort((a, b) => Date.parse(b.publish_at || b.created_at) - Date.parse(a.publish_at || a.created_at));
}

export async function getPost(slug: string) {
  const posts = await getPosts(true);
  return posts.find((post) => post.slug === slug) || null;
}

export async function getPostById(id: string) {
  const { data, error } = await admin().from("posts").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return mapPost(data);
}

export type Inquiry = {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  service: string;
  message: string;
  created_at: string;
  /** Desk switches (supabase/inbox.sql); missing until it has run. */
  read_at?: string | null;
  starred?: boolean;
  done?: boolean;
  replied_at?: string | null;
  spam?: boolean;
  spam_reason?: string;
  /** Missing until supabase/crm.sql has run. For an email, `service` holds its subject. */
  source?: "form" | "email";
  last_at?: string;
  automatic?: boolean;
  lead_id?: string | null;
};

export type Lead = {
  id: string;
  business_name: string;
  website: string;
  emails: string;
  phones: string;
  whatsapp: string;
  contact_name: string;
  city: string;
  category: string;
  source_url: string;
  notes: string;
  current_pos: string;
  contacted: boolean;
  created_at: string;
  /** Missing until supabase/crm.sql has run. */
  outcome?: string;
  follow_up_on?: string | null;
  owner_id?: string | null;
  owner_name?: string;
};

/** Exact row count; the lists themselves are capped. */
export async function countRows(table: "leads" | "inquiries") {
  try {
    const { count } = await admin().from(table).select("id", { count: "exact", head: true });
    return count || 0;
  } catch {
    return 0;
  }
}

export async function getLeads(): Promise<Lead[]> {
  const { data, error } = await admin().from("leads").select("*").order("created_at", { ascending: false }).limit(500);
  if (error || !data) return [];
  return data as Lead[];
}
