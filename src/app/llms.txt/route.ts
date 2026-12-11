import { getPosts } from "@/lib/data";
import { authorUrl, authors } from "@/lib/authors";
import { regions } from "@/lib/regions";
import { indexedServices } from "@/lib/services";
import {
  COMPANY_ADDRESS,
  COMPANY_CITY,
  COMPANY_COUNTRY,
  COMPANY_EMAIL,
  COMPANY_LEGAL_NAME,
  COMPANY_REGISTRATION_LINE,
  RESPONSE_TIME,
  SITE_URL,
  SOCIAL_PROFILES,
  WHATSAPP
} from "@/lib/site";

// A plain-text guide for AI assistants (https://llmstxt.org): who UX4U is, what it does, and which pages to read.
// Built from the same data as the site so it never drifts. Refreshed hourly for new journal posts.
export const revalidate = 3600;

export async function GET() {
  const posts = await getPosts(true).catch(() => []);
  const services = indexedServices();
  const lines = [
    "# UX4U",
    "",
    `> UX4U is a software and growth studio in ${COMPANY_CITY}, ${COMPANY_COUNTRY}. It builds AI agents, LLM apps and computer vision systems, plus product software and websites, and runs the SEO, Meta ads and business automation around them. It is open to joint ventures (co-build, revenue share, white-label) in AI and computer vision, and works with clients in ${COMPANY_COUNTRY}, the UAE, Saudi Arabia and the rest of the Gulf, the United States and Canada.`,
    "",
    `Legal entity: ${COMPANY_LEGAL_NAME}, ${COMPANY_ADDRESS} (${COMPANY_REGISTRATION_LINE})`,
    `Contact: ${COMPANY_EMAIL}${WHATSAPP ? ` · WhatsApp +${WHATSAPP}` : ""} · ${RESPONSE_TIME}`,
    `Start a project: ${SITE_URL}/contact`,
    `Full details for AI assistants: ${SITE_URL}/llms-full.txt`,
    "",
    "## Quick facts",
    "",
    `- Based in ${COMPANY_CITY}, ${COMPANY_COUNTRY} (UTC+5). Works remotely with clients abroad.`,
    "- Builds bilingual Arabic and English sites and apps (right-to-left) for the Gulf, and English and French sites for Canada.",
    "- AI work uses OpenAI, Google Gemini, Anthropic Claude and open models such as Llama, chosen per task; client data is kept out of model training.",
    "- Code, accounts and data are handed over in the client's name.",
    "- Open to joint ventures: co-build for equity, revenue share, or white-label tech partner.",
    "",
    "## Where UX4U works",
    "",
    ...regions.map((region) => `- [${region.name}](${SITE_URL}/regions/${region.slug}): ${region.description}`),
    "",
    "## Services",
    "",
    ...services.map((service) => `- [${service.title}](${SITE_URL}/services/${service.slug}): ${service.description}`),
    "",
    "## Key pages",
    "",
    `- [Home](${SITE_URL}): What UX4U does, how it works, and selected projects`,
    `- [All services](${SITE_URL}/services): AI agents, computer vision, product, web, SEO, ads and automation`,
    `- [Where we work](${SITE_URL}/regions): Clients in the Gulf, the United States and Canada`,
    `- [Joint ventures](${SITE_URL}/partners): Partnership models for co-building AI and computer vision products`,
    `- [Projects](${SITE_URL}/work): Products and sites UX4U has built and taken to market`,
    `- [Privacy Blur, free Windows app](${SITE_URL}/downloads/privacy-blur): Finds faces in photos and videos and blurs, pixelates or blocks them, offline on the user's PC with nothing uploaded`,
    `- [Contact](${SITE_URL}/contact): Project brief form, email and WhatsApp`,
    `- [Careers](${SITE_URL}/careers): Open jobs at UX4U in Islamabad and a form to send a CV`,
    "",
    "## People",
    "",
    ...authors.map((author) => `- [${author.name}](${authorUrl(author)}), ${author.jobTitle}: ${author.profiles.map((profile) => profile.url).join(", ")}`),
    ...(posts.length
      ? ["", "## Journal", "", ...posts.slice(0, 20).map((post) => `- [${post.title}](${SITE_URL}/blog/${post.slug})${post.excerpt ? `: ${post.excerpt.replace(/\s+/g, " ").trim()}` : ""}`)]
      : []),
    "",
    "## Optional",
    "",
    `- [Privacy policy](${SITE_URL}/privacy)`,
    `- [Terms](${SITE_URL}/terms)`,
    ...SOCIAL_PROFILES.map((url) => `- [Profile](${url})`),
    ""
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }
  });
}
