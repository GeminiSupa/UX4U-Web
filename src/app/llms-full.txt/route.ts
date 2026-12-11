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
  WHATSAPP
} from "@/lib/site";

// The long companion to /llms.txt: every service and market page in full, so an AI assistant
// can answer questions about UX4U from one fetch. Built from the same data as the pages.
export const revalidate = 3600;

export async function GET() {
  const services = indexedServices();
  const lines: string[] = [
    "# UX4U: full details",
    "",
    `> UX4U is a software and growth studio in ${COMPANY_CITY}, ${COMPANY_COUNTRY}. It builds AI agents, LLM apps, computer vision systems, product software and websites, and runs SEO, Meta ads and business automation. It works with clients in ${COMPANY_COUNTRY}, the UAE, Saudi Arabia and the Gulf, the United States and Canada, and is open to joint ventures in AI and computer vision.`,
    "",
    `- Legal entity: ${COMPANY_LEGAL_NAME}, ${COMPANY_ADDRESS} (${COMPANY_REGISTRATION_LINE})`,
    `- Website: ${SITE_URL}`,
    `- Contact: ${COMPANY_EMAIL}${WHATSAPP ? ` · WhatsApp +${WHATSAPP}` : ""}`,
    `- Response time: ${RESPONSE_TIME}`,
    `- Start a project: ${SITE_URL}/contact`,
    `- Joint ventures: ${SITE_URL}/partners`,
    "",
    "## Services",
    ""
  ];

  for (const service of services) {
    lines.push(
      `### ${service.title}`,
      "",
      `URL: ${SITE_URL}/services/${service.slug}`,
      "",
      service.intro,
      "",
      `Who it is for: ${service.forWho}`,
      "",
      "What you get:",
      ...service.whatYouGet.map((item) => `- ${item}`),
      "",
      "How it works:",
      ...service.steps.map((step, index) => `${index + 1}. ${step.title}: ${step.text}`),
      "",
      "Questions:",
      ...service.faqs.flatMap((faq) => [`- Q: ${faq.q}`, `  A: ${faq.a}`]),
      ""
    );
  }

  lines.push("## Where UX4U works", "");
  for (const region of regions) {
    lines.push(
      `### ${region.name}`,
      "",
      `URL: ${SITE_URL}/regions/${region.slug}`,
      `Countries: ${region.countries.join(", ")}`,
      "",
      region.intro,
      "",
      "Working hours:",
      ...region.clock.map((row) => `- ${row.place} (${row.zone}): ${row.gap}`),
      region.clockNote,
      "",
      "What a build here gets right:",
      ...region.localNeeds.map((item) => `- ${item.title}: ${item.text}`),
      "",
      "Questions:",
      ...region.faqs.flatMap((faq) => [`- Q: ${faq.q}`, `  A: ${faq.a}`]),
      ""
    );
  }

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }
  });
}
