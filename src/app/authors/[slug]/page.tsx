import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { SiteChrome } from "@/components/SiteChrome";
import { authorPerson, authorUrl, authors, getAuthor } from "@/lib/authors";
import { getPosts } from "@/lib/data";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export function generateStaticParams() {
  return authors.map((author) => ({ slug: author.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const author = getAuthor(slug);
  if (!author) return {};
  return pageMeta({
    title: `${author.name}, ${author.jobTitle}`,
    description: author.bio.slice(0, 158),
    path: `/authors/${author.slug}`
  });
}

export default async function AuthorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const author = getAuthor(slug);
  if (!author) notFound();

  const posts = (await getPosts(true).catch(() => [])).filter(
    (post) => post.author_name?.trim().toLowerCase() === author.name.toLowerCase()
  );

  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: authorUrl(author),
      mainEntity: authorPerson(author),
      hasPart: posts.map((post) => ({ "@type": "BlogPosting", headline: post.title, url: `${SITE_URL}/blog/${post.slug}` }))
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Journal", item: `${SITE_URL}/blog` },
        { "@type": "ListItem", position: 3, name: author.name, item: authorUrl(author) }
      ]
    }
  ];

  return (
    <SiteChrome>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-5 sm:py-14">
        <JsonLd data={structured} />
        <nav aria-label="Breadcrumb" className="text-sm text-ink/50">
          <Link href="/" className="inline-block py-2 hover:text-ink">Home</Link>
          <span aria-hidden className="px-2">/</span>
          <Link href="/blog" className="inline-block py-2 hover:text-ink">Journal</Link>
        </nav>
        <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
          <span aria-hidden className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-gradient-to-br from-lime to-cyan font-display text-4xl font-semibold text-[#05080a]">
            {author.name.slice(0, 1)}
          </span>
          <div>
            <h1 className="display text-4xl sm:text-5xl">{author.name}</h1>
            <p className="mt-2 font-mono text-xs uppercase tracking-[0.14em] text-cyan">{author.jobTitle}</p>
          </div>
        </div>
        <p className="mt-8 max-w-3xl text-lg leading-relaxed text-ink/75">{author.bio}</p>
        <ul className="mt-6 flex flex-wrap gap-3">
          {author.profiles.map((profile) => (
            <li key={profile.url}>
              <a href={profile.url} target="_blank" rel="noopener noreferrer me" className="inline-flex min-h-11 items-center rounded-full border border-ink/15 px-5 text-sm text-ink/85 hover:border-cyan">
                {profile.label} ↗
              </a>
            </li>
          ))}
        </ul>
        <section className="mt-12">
          <h2 className="text-xs uppercase tracking-[0.16em] text-ink/45">Writes about</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {author.knowsAbout.map((topic) => (
              <li key={topic} className="rounded-full border border-ink/10 bg-ink/[0.04] px-3 py-1 font-mono text-[11px] text-ink/65">{topic}</li>
            ))}
          </ul>
        </section>
        {posts.length ? (
          <section className="mt-12">
            <h2 className="font-serif text-3xl">Articles</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {posts.map((post) => (
                <Link key={post.id} href={`/blog/${post.slug}`} className="neo-card flex flex-col p-5 transition">
                  <h3 className="font-display text-xl font-semibold leading-snug">{post.title}</h3>
                  {post.publish_at ? <time dateTime={post.publish_at.slice(0, 10)} className="mt-2 text-xs text-ink/50">{post.publish_at.slice(0, 10)}</time> : null}
                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink/65">{post.excerpt}</p>
                  <span className="mt-auto pt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Read →</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </SiteChrome>
  );
}
