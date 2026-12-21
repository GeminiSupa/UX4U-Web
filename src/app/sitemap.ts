import type { MetadataRoute } from "next";
import { getOpenJobs } from "@/lib/careers";
import { getPosts } from "@/lib/data";
import { SITE_URL } from "@/lib/site";
import { authors } from "@/lib/authors";
import { regions } from "@/lib/regions";
import { indexedServices } from "@/lib/services";

// Rebuilt hourly so posts published from the journal editor appear without a deploy.
export const revalidate = 3600;

// Only list URLs that return 200 and are meant to be indexed.
// Case-study slugs are added when challenge or result exists (T17).
const pages: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/services", priority: 0.9 },
  { path: "/regions", priority: 0.8 },
  { path: "/partners", priority: 0.8 },
  { path: "/work", priority: 0.8 },
  { path: "/contact", priority: 0.8 },
  { path: "/downloads/privacy-blur", priority: 0.8 },
  { path: "/blog", priority: 0.7 },
  { path: "/careers", priority: 0.7 },
  { path: "/careers/apply", priority: 0.4 },
  { path: "/privacy", priority: 0.2 },
  { path: "/terms", priority: 0.2 }
];

const url = (path: string) => (path === "/" ? SITE_URL : `${SITE_URL}${path}`);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, jobs] = await Promise.all([getPosts(true).catch(() => []), getOpenJobs()]);
  return [
    ...pages.map((page) => ({ url: url(page.path), priority: page.priority, changeFrequency: page.path === "/blog" ? "weekly" as const : "monthly" as const })),
    ...indexedServices().map((service) => ({ url: url(`/services/${service.slug}`), priority: 0.9, changeFrequency: "monthly" as const })),
    ...regions.map((region) => ({ url: url(`/regions/${region.slug}`), priority: 0.9, changeFrequency: "monthly" as const })),
    ...authors.map((author) => ({ url: url(`/authors/${author.slug}`), priority: 0.5, changeFrequency: "monthly" as const })),
    ...posts.map((post) => ({
      url: url(`/blog/${post.slug}`),
      lastModified: post.updated_at || post.publish_at || post.created_at || undefined,
      priority: 0.6,
      changeFrequency: "weekly" as const
    })),
    ...jobs.map((job) => ({ url: url(`/careers/${job.slug}`), lastModified: job.updatedAt || undefined, priority: 0.6, changeFrequency: "weekly" as const }))
  ];
}
