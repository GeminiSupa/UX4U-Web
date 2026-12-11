import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { ServiceIcon } from "@/components/ServiceIcon";
import { SiteChrome } from "@/components/SiteChrome";
import { WhatsAppLink } from "@/components/WhatsAppButton";
import { pageMeta } from "@/lib/seo";
import { getRegion, regions } from "@/lib/regions";
import { getService, serviceName } from "@/lib/services";
import { COMPANY_CITY, COMPANY_EMAIL, RESPONSE_TIME, SITE_NAME, SITE_URL } from "@/lib/site";

export function generateStaticParams() {
  return regions.map((region) => ({ slug: region.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const region = getRegion(slug);
  if (!region) return {};
  return pageMeta({ title: region.title, description: region.description, path: `/regions/${region.slug}` });
}

export default async function RegionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const region = getRegion(slug);
  if (!region) notFound();

  const url = `${SITE_URL}/regions/${region.slug}`;
  const services = region.services.flatMap((item) => {
    const service = getService(item.slug);
    return service && service.indexed ? [{ service, text: item.text }] : [];
  });
  const others = regions.filter((item) => item.slug !== region.slug);

  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "ProfessionalService",
      "@id": `${url}#service`,
      name: `${SITE_NAME} for ${region.name}`,
      description: region.description,
      url,
      image: `${SITE_URL}/logo-square.png`,
      email: COMPANY_EMAIL,
      parentOrganization: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      areaServed: region.countries.map((name) => ({ "@type": "Country", name })),
      address: { "@type": "PostalAddress", addressLocality: COMPANY_CITY, addressCountry: "PK" },
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: `Services for ${region.name}`,
        itemListElement: services.map(({ service, text }) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: service.title, description: text, url: `${SITE_URL}/services/${service.slug}` }
        }))
      }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Where we work", item: `${SITE_URL}/regions` },
        { "@type": "ListItem", position: 3, name: region.name, item: url }
      ]
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: region.faqs.map((faq) => ({ "@type": "Question", name: faq.q, acceptedAnswer: { "@type": "Answer", text: faq.a } }))
    }
  ];

  return (
    <SiteChrome>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-5 sm:py-14">
        <JsonLd data={structured} />
        <nav aria-label="Breadcrumb" className="text-sm text-ink/50">
          <Link href="/" className="inline-block py-2 hover:text-ink">Home</Link>
          <span aria-hidden className="px-2">/</span>
          <Link href="/regions" className="inline-block py-2 hover:text-ink">Where we work</Link>
        </nav>
        <span className="chip mt-4 text-cyan">{region.name}</span>
        <h1 className="display mt-5 text-4xl sm:text-6xl">{region.h1}</h1>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-ink/75">{region.intro}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/contact" className="inline-flex min-h-11 items-center rounded-full bg-lime px-5 text-sm font-semibold shadow-[0_0_30px_-8px_rgba(200,240,74,0.7)] hover:brightness-110">
            Start a project
          </Link>
          <WhatsAppLink className="inline-flex min-h-11 items-center rounded-full border border-ink/15 px-5 text-sm text-ink/80 hover:border-ink/40" />
        </div>
        <p className="mt-3 text-sm text-ink/55">{RESPONSE_TIME} Write to {COMPANY_EMAIL}.</p>

        <section className="mt-14">
          <h2 className="font-serif text-3xl">Working hours</h2>
          <div className="mt-5 overflow-hidden rounded-2xl border border-ink/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-ink/[0.04] font-mono text-[11px] uppercase tracking-[0.14em] text-ink/50">
                <tr>
                  <th scope="col" className="px-4 py-3 font-normal">Your city</th>
                  <th scope="col" className="hidden px-4 py-3 font-normal sm:table-cell">Time zone</th>
                  <th scope="col" className="px-4 py-3 font-normal">Against Islamabad (UTC+5)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {region.clock.map((row) => (
                  <tr key={row.place}>
                    <td className="px-4 py-3 text-ink/85">{row.place}</td>
                    <td className="hidden px-4 py-3 font-mono text-ink/60 sm:table-cell">{row.zone}</td>
                    <td className="px-4 py-3 text-ink/70">{row.gap}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-ink/60">{region.clockNote}</p>
        </section>

        <section className="mt-14">
          <h2 className="font-serif text-3xl">What a build for {region.name} gets right</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {region.localNeeds.map((item) => (
              <article key={item.title} className="neo-card p-5">
                <h3 className="font-display text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/70">{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="font-serif text-3xl">Services for {region.name}</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {services.map(({ service, text }) => (
              <li key={service.slug}>
                <Link href={`/services/${service.slug}`} className="flex h-full gap-4 rounded-xl border border-ink/10 bg-ink/[0.03] p-4 transition hover:border-cyan/50">
                  <span className="glyph shrink-0"><ServiceIcon name={service.slug} className="h-5 w-5" /></span>
                  <span>
                    <span className="block font-medium">{serviceName(service)}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink/65">{text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14">
          <h2 className="font-serif text-3xl">How we work together</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2">
            {region.howWeWork.map((step, index) => (
              <li key={step.title} className="slab rounded-2xl p-5">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-lime">0{index + 1}</p>
                <h3 className="mt-2 font-serif text-2xl">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/70">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {region.localSummary ? (
          <section lang={region.localSummary.lang} dir={region.localSummary.dir} className="neo-card mt-14 p-5 sm:p-7">
            <h2 className="text-2xl font-semibold">{region.localSummary.heading}</h2>
            <p className="mt-3 text-lg leading-loose text-ink/80">{region.localSummary.text}</p>
          </section>
        ) : null}

        <section className="mt-14">
          <h2 className="font-serif text-3xl">Questions</h2>
          <div className="mt-5 divide-y divide-ink/10 border-y border-ink/10">
            {region.faqs.map((faq) => (
              <details key={faq.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <span aria-hidden className="text-xl text-cyan transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink/70">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="slab mt-14 rounded-2xl p-6 sm:p-8">
          <h2 className="font-serif text-3xl sm:text-4xl">Tell us what you are building.</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink/70">
            A short note is enough: what you have, what is not working, and when you need it. {RESPONSE_TIME}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/contact" className="rounded-full bg-lime px-5 py-3 text-sm font-medium text-ink hover:brightness-105">
              Start a project
            </Link>
            <Link href="/partners" className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 text-sm text-ink/85 hover:border-ink/50">
              Propose a joint venture
            </Link>
          </div>
        </section>

        <nav aria-label="Other regions" className="mt-14">
          <h2 className="text-xs uppercase tracking-[0.16em] text-ink/45">We also work with</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.map((item) => (
              <li key={item.slug}>
                <Link href={`/regions/${item.slug}`} className="inline-block rounded-full border border-ink/15 px-4 py-2 text-sm text-ink/75 hover:border-ink/40 hover:text-ink">
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </SiteChrome>
  );
}
