import { notFound } from "next/navigation";
import Link from "next/link";
import { requireArea } from "@/lib/auth";
import { aiConfigured } from "@/lib/ai";
import { blocksFromBody, cleanBlocks } from "@/lib/blocks";
import { contentSite, POST_SITES } from "@/lib/content-sites";
import { getSitePost } from "@/lib/site-posts";
import { getPostById, getTeam, isLive } from "@/lib/data";
import { SITE_URL } from "@/lib/site";
import { SitePicker } from "@/components/SitePicker";
import { PostEditor, type EditorPost } from "@/components/PostEditor";

export const dynamic = "force-dynamic";
// AI drafting can take up to a minute.
export const maxDuration = 120;

export default async function EditPostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ site?: string }> }) {
  const user = await requireArea("posts", "edit");
  const { id } = await params;
  const wanted = (await searchParams).site;
  // A new post starts with the website, so it can never land on the wrong one unnoticed.
  if (id === "new" && !POST_SITES.some((item) => item.id === wanted)) {
    return (
      <div className="max-w-5xl">
        <Link href="/dashboard/posts" className="inline-block py-1 text-sm text-ink/60 hover:text-ink">← Posts</Link>
        <h1 className="mb-4 mt-1 font-serif text-2xl">Where should this post go?</h1>
        <SitePicker />
      </div>
    );
  }
  // A link without ?site= still finds a post that belongs to another website.
  const elsewhere = id !== "new" && /^[0-9a-f-]{36}$/i.test(id) ? await getSitePost(id) : null;
  const site = contentSite(elsewhere?.site || (id === "new" ? wanted : ""));
  const team = await getTeam(false);
  const authors = team.map((person) => person.name).filter(Boolean);

  let initial: EditorPost;
  if (id === "new") {
    initial = {
      id: "",
      site: site?.id || "",
      lang: site?.languages[0].id || "",
      topic: "",
      title: "",
      slug: "",
      excerpt: "",
      seoTitle: "",
      seoDescription: "",
      focusKeyword: "",
      coverUrl: "",
      authorName: authors.includes(user.name) ? user.name : "",
      blocks: [{ id: "intro", type: "paragraph", text: "" }],
      status: "draft",
      publishAt: null,
      updatedAt: new Date().toISOString()
    };
  } else {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    const sitePost = site ? elsewhere : null;
    const post = sitePost || (elsewhere ? null : await getPostById(id));
    if (!post) notFound();
    const blocks = cleanBlocks(post.blocks);
    initial = {
      id: post.id,
      site: site?.id || "",
      lang: sitePost?.lang || "",
      topic: sitePost?.topic || "",
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      seoTitle: post.seo_title || "",
      seoDescription: post.seo_description || "",
      focusKeyword: post.focus_keyword || "",
      coverUrl: post.cover_url || "",
      authorName: post.author_name || "",
      blocks: blocks.length ? blocks : blocksFromBody(post.body),
      status: !post.published ? "draft" : isLive(post) ? "live" : "scheduled",
      publishAt: post.publish_at || null,
      updatedAt: post.updated_at || post.created_at
    };
  }

  return <PostEditor key={initial.site || "ux4u"} initial={initial} authors={authors} aiReady={aiConfigured()} siteUrl={SITE_URL} />;
}
