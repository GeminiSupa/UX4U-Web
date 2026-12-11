import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { ServiceIcon } from "@/components/ServiceIcon";
import { SiteChrome } from "@/components/SiteChrome";
import { WhatsAppLink } from "@/components/WhatsAppButton";
import { ensureSeed, getProjects } from "@/lib/data";
import { AREA_SERVED } from "@/lib/regions";
import { pageMeta } from "@/lib/seo";
import { COMPANY_CITY, RESPONSE_TIME, SITE_NAME, SITE_URL } from "@/lib/site";
import { getService, servicesCatalog } from "@/lib/services";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return servicesCatalog.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) return {};
  return pageMeta({
    title: service.title,
    description: service.description,
    path: `/services/${service.slug}`,
    noindex: !service.indexed
  });
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  await ensureSeed().catch(() => false);
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();

  const projects = await getProjects(true);
  const related = projects.filter((project) => service.relatedWork.includes(project.slug));
  const others = servicesCatalog.filter((item) => item.slug !== service.slug && item.indexed);
  const url = `${SITE_URL}/services/${service.slug}`;

  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: service.title,
      serviceType: service.title,
      description: service.description,
      provider: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      areaServed: AREA_SERVED,
      url
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Services", item: `${SITE_URL}/services` },
        { "@type": "ListItem", position: 3, name: service.title, item: url }
      ]
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: service.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: { "@type": "Answer", text: faq.a }
      }))
    }
  ];

  return (
    <SiteChrome>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-5 sm:py-14">
        <JsonLd data={structured} />
        <nav aria-label="Breadcrumb" className="text-sm text-ink/50">
          <Link href="/" className="inline-block py-2 hover:text-ink">Home</Link>
          <span aria-hidden className="px-2">/</span>
          <Link href="/services" className="inline-block py-2 hover:text-ink">Services</Link>
        </nav>
        <div className="mt-4 flex items-center gap-4">
          <span className="glyph shrink-0"><ServiceIcon name={service.slug} className="h-6 w-6" /></span>
          <span className="chip text-cyan">{service.title}</span>
        </div>
        <h1 className="display mt-5 text-4xl sm:text-6xl">{service.h1}</h1>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-ink/75">{service.intro}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={`/contact?service=${service.slug}`} className="inline-flex min-h-11 items-center rounded-full bg-lime px-5 text-sm font-semibold shadow-[0_0_30px_-8px_rgba(200,240,74,0.7)] hover:brightness-110">
            Start a project
          </Link>
          <WhatsAppLink className="inline-flex min-h-11 items-center rounded-full border border-ink/15 px-5 text-sm text-ink/80 hover:border-ink/40" />
        </div>
        <p className="mt-3 text-sm text-ink/55">{RESPONSE_TIME} Based in {COMPANY_CITY}, working with clients in Pakistan and abroad.</p>

        <section className="neo-card mt-14 grid gap-6 p-5 sm:grid-cols-[14rem_1fr] sm:p-7">
          <h2 className="font-serif text-3xl">Who it&apos;s for</h2>
          <p className="leading-relaxed text-ink/75">{service.forWho}</p>
        </section>

        <section className="mt-14">
          <h2 className="font-serif text-3xl">What you get</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {service.whatYouGet.map((item) => (
              <li key={item} className="flex gap-3 rounded-xl border border-ink/10 bg-ink/[0.03] px-4 py-3 text-sm leading-relaxed text-ink/80">
                <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cyan shadow-[0_0_10px_rgba(56,226,214,0.9)]" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14">
          <h2 className="font-serif text-3xl">How it works</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2">
            {service.steps.map((step, index) => (
              <li key={step.title} className="slab rounded-2xl p-5">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-lime">Step 0{index + 1}</p>
                <h3 className="mt-2 font-serif text-2xl">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/70">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {related.length ? (
          <section className="mt-14">
            <h2 className="font-serif text-3xl">Related work</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {related.map((project) => (
                <Link key={project.id} href={`/work/${project.slug}`} className="neo-card block p-4 transition">
                  <p className="font-serif text-2xl">{project.name}</p>
                  <p className="mt-2 text-sm text-ink/70">{project.summary}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-14">
          <h2 className="font-serif text-3xl">Questions</h2>
          <div className="mt-5 divide-y divide-ink/10 border-y border-ink/10">
            {service.faqs.map((faq) => (
              <details key={faq.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <span aria-hidden className="text-xl text-cyan transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink/70">{faq.a}</p>
              </details>
            ))}
          </div>
          {service.relatedPost ? (
            <p className="mt-6 text-sm text-ink/70">
              Further reading:{" "}
              <Link href={`/blog/${service.relatedPost.slug}`} className="underline underline-offset-2 hover:text-ink">
                {service.relatedPost.label}
              </Link>
            </p>
          ) : null}
        </section>

        <section className="slab mt-14 rounded-2xl p-6 sm:p-8">
          <h2 className="font-serif text-3xl sm:text-4xl">Tell us where you are.</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink/70">
            A short note is enough: what you have, what is not working, and when you need it. {RESPONSE_TIME}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/contact?service=${service.slug}`} className="rounded-full bg-lime px-5 py-3 text-sm font-medium text-ink hover:brightness-105">
              Start a project
            </Link>
            <WhatsAppLink className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 text-sm text-ink/85 hover:border-ink/50" />
          </div>
        </section>

        {others.length ? (
          <nav aria-label="Other services" className="mt-14">
            <h2 className="text-xs uppercase tracking-[0.16em] text-ink/45">Other services</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {others.map((item) => (
                <li key={item.slug}>
                  <Link href={`/services/${item.slug}`} className="inline-block rounded-full border border-ink/15 px-4 py-2 text-sm text-ink/75 hover:border-ink/40 hover:text-ink">
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </main>
    </SiteChrome>
  );
}
