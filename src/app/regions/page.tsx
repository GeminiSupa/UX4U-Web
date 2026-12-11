import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { SiteChrome } from "@/components/SiteChrome";
import { pageMeta } from "@/lib/seo";
import { regions } from "@/lib/regions";
import { COMPANY_CITY, RESPONSE_TIME, SITE_URL } from "@/lib/site";

const TITLE = "Where We Work: UAE, Saudi Arabia, USA and Canada";
const DESCRIPTION =
  "UX4U builds AI agents, computer vision, software and websites for clients in the UAE, Saudi Arabia and the Gulf, the United States and Canada, from Islamabad.";

export const metadata = pageMeta({ title: TITLE, description: DESCRIPTION, path: "/regions" });

export default function RegionsPage() {
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: TITLE,
      description: DESCRIPTION,
      url: `${SITE_URL}/regions`,
      hasPart: regions.map((region) => ({ "@type": "WebPage", name: region.title, url: `${SITE_URL}/regions/${region.slug}` }))
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Where we work", item: `${SITE_URL}/regions` }
      ]
    }
  ];

  return (
    <SiteChrome>
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-5 sm:py-14">
        <JsonLd data={structured} />
        <p className="chip text-cyan">Where we work</p>
        <h1 className="display mt-5 text-4xl sm:text-6xl">One studio in {COMPANY_CITY}, clients across three regions.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-ink/75">
          We build AI agents, computer vision systems, products and websites for companies in the Gulf, the United States and Canada.
          Each page below covers working hours, the local rules a build has to respect, and the services that fit. {RESPONSE_TIME}
        </p>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {regions.map((region) => (
            <Link key={region.slug} href={`/regions/${region.slug}`} className="neo-card flex flex-col p-5 transition sm:p-6">
              <h2 className="font-display text-2xl font-semibold">{region.name}</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink/70">{region.description.replace(/^UX4U\s+/, "").replace(/^./, (c) => c.toUpperCase())}</p>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-ink/50">{region.clock[0].gap}</p>
              <span className="mt-auto pt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Read more →</span>
            </Link>
          ))}
        </div>
      </main>
    </SiteChrome>
  );
}
