import type { Metadata } from "next";
import Link from "next/link";
import { AgentConsole, VisionFrame } from "@/components/AiVisuals";
import { HeroScene } from "@/components/HeroScene";
import { JsonLd } from "@/components/JsonLd";
import { Reveal } from "@/components/Reveal";
import { ServiceIcon } from "@/components/ServiceIcon";
import { SiteChrome } from "@/components/SiteChrome";
import { TiltCard } from "@/components/TiltCard";
import { hostLabel, lines, method } from "@/lib/content";
import { ensureSeed, getOffers, getPosts, getProjects, getTeam } from "@/lib/data";
import { AREA_SERVED, regions } from "@/lib/regions";
import { serviceBlurb, serviceName, servicesCatalog } from "@/lib/services";
import { COMPANY_ADDRESS, COMPANY_EMAIL, COMPANY_LEGAL_NAME, RESPONSE_TIME, SECP_INCORPORATION_NO, SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const TITLE = "UX4U | AI Agents, Computer Vision & Software Studio — Islamabad";
const DESCRIPTION =
  "UX4U builds AI agents, LLM apps and computer vision systems, plus the product, website, SEO and automation around them. Open to joint ventures. Islamabad, Pakistan.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "AI agent development",
    "LLM app development",
    "computer vision company Pakistan",
    "AI company Islamabad",
    "web development Islamabad",
    "software house Islamabad",
    "AI joint venture",
    "UX4U"
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "UX4U | AI Agents, Computer Vision & Software",
    description: DESCRIPTION,
    url: "/",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "UX4U studio" }]
  },
  twitter: { card: "summary_large_image", title: "UX4U | AI Agents, Computer Vision & Software", description: DESCRIPTION },
  robots: { index: true, follow: true }
};

const FAQS: { q: string; a: string }[] = [
  {
    q: "What does UX4U build?",
    a: "AI agents and LLM apps, computer vision systems, product software and websites, plus the SEO, ads and automation that bring in and serve customers."
  },
  {
    q: "Does UX4U work with clients outside Pakistan?",
    a: "Yes. UX4U works with companies in the UAE, Saudi Arabia and the rest of the Gulf, the United States and Canada. Gulf clients share most of our working day; for North America, calls sit in your morning and the work moves while you sleep."
  },
  {
    q: "Can UX4U build Arabic or French websites and apps?",
    a: "Yes. We build bilingual Arabic and English sites with right-to-left layouts, and English and French sites for Canada, each language on its own indexable pages. Copy in Arabic or French comes from your team or a native writer."
  },
  {
    q: "Does UX4U take on joint ventures?",
    a: "Yes. UX4U partners with founders, domain experts and companies to co-build AI and computer vision products, through equity, revenue share or white-label arrangements."
  },
  {
    q: "Where is UX4U based?",
    a: `UX4U is ${COMPANY_LEGAL_NAME}, a private limited company incorporated in Pakistan (SECP incorporation no. ${SECP_INCORPORATION_NO}) and based in ${COMPANY_ADDRESS}. It works with clients and partners locally and internationally.`
  },
  {
    q: "How do I start a project?",
    a: `Write to ${COMPANY_EMAIL} or use the contact form. We reply within one working day with a clear next step.`
  }
];

// Mirrors the visible Questions section: Google only uses FAQ markup for questions shown on the page.
const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((faq) => ({ "@type": "Question", name: faq.q, acceptedAnswer: { "@type": "Answer", text: faq.a } }))
};

const professionalService = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  name: SITE_NAME,
  url: SITE_URL,
  image: `${SITE_URL}/logo-square.png`,
  description:
    "AI agents, LLM apps, computer vision, product software, web development, SEO and business automation from Islamabad, for clients in the Gulf, the United States and Canada.",
  areaServed: AREA_SERVED,
  knowsAbout: ["AI agents", "Large language models", "Computer vision", "Web development", "SEO", "Business automation"],
  priceRange: "$$",
  address: { "@type": "PostalAddress", addressLocality: "Islamabad", addressCountry: "PK" }
};

const STACK = ["OpenAI", "Gemini", "Claude", "Llama", "LangChain", "YOLO", "OpenCV", "PyTorch", "Next.js", "Supabase", "Python", "Node.js"];

const VENTURES = [
  { title: "Co-build", text: "You bring the market and domain. We bring the AI and engineering. We share equity in the product." },
  { title: "Revenue share", text: "We build and run it with you and are paid from the revenue it makes, not just a fixed fee." },
  { title: "Tech partner", text: "Your brand, our team: we deliver AI and vision projects for your clients, white-label." }
];

export default async function HomePage() {
  await ensureSeed().catch(() => false);
  const [projects, offers, team, posts] = await Promise.all([getProjects(true), getOffers(true), getTeam(true), getPosts(true)]);
  const capabilities = servicesCatalog;

  return (
    <SiteChrome>
      <JsonLd data={faqSchema} />
      <JsonLd data={professionalService} />
      <main>
        {/* ———————————— Hero ———————————— */}
        <section className="relative overflow-hidden">
          <div className="grid-floor" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-4 pb-14 pt-10 sm:px-5 lg:grid-cols-[1.05fr_1fr] lg:pb-20 lg:pt-16">
            <div className="hero-rise relative z-[1]">
              <span className="chip text-ink/75">
                <span className="pulse-dot" aria-hidden /> AI agents · Computer vision · Software
              </span>
              <h1 className="display mt-6 text-[2.6rem] sm:text-6xl lg:text-[4.3rem]">
                We build software that <span className="text-glow">thinks</span>, <span className="text-glow">sees</span> and runs your business.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70">
                UX4U designs and ships AI agents, LLM apps and computer vision systems — and the product, website, search and automation
                around them. We also co-build AI products with partners as joint ventures.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/contact" className="inline-flex min-h-12 items-center justify-center rounded-full bg-lime px-6 text-sm font-semibold shadow-[0_0_40px_-8px_rgba(200,240,74,0.7)] transition hover:brightness-110">
                  Start a project
                </Link>
                <Link href="/partners" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-ink/20 px-6 text-sm text-ink/90 transition hover:border-cyan hover:text-ink">
                  <ServiceIcon name="ventures" className="h-4 w-4 text-cyan" /> Partner with us
                </Link>
              </div>
              <dl className="mt-10 grid max-w-lg grid-cols-3 gap-px overflow-hidden rounded-xl border border-ink/10 bg-ink/10 font-mono text-xs">
                {[
                  ["LLM", "agents & RAG"],
                  ["CV", "detect · read · inspect"],
                  ["Full", "stack & growth"]
                ].map(([value, label]) => (
                  <div key={value} className="bg-paper/90 px-3 py-3">
                    <dt className="text-[10px] uppercase tracking-[0.14em] text-ink/45">{label}</dt>
                    <dd className="mt-1 text-lg text-cyan">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="hero-rise-late relative -mx-4 h-[340px] sm:mx-0 sm:h-[460px] lg:h-[560px]">
              <HeroScene className="h-full w-full" />
              <div className="pointer-events-none absolute bottom-4 left-4 hidden rounded-lg border border-ink/10 bg-paper/80 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/55 backdrop-blur sm:block">
                <span className="text-lime">●</span> neural net · live render
              </div>
            </div>
          </div>
        </section>

        {/* ———————————— Stack ticker ———————————— */}
        <section aria-label="Tools we work with" className="border-y border-ink/10 bg-paper/60">
          <ul className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-7 gap-y-2 px-4 py-5 font-mono text-xs uppercase tracking-[0.16em] text-ink/45 sm:px-5">
            {STACK.map((item) => (
              <li key={item} className="transition hover:text-cyan">{item}</li>
            ))}
          </ul>
        </section>

        {/* ———————————— Capabilities ———————————— */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-5 sm:py-24">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="chip text-cyan">Capabilities</p>
              <h2 className="display mt-4 text-4xl sm:text-5xl">One studio, from model to market.</h2>
            </div>
            <Link href="/services" className="text-sm text-ink/70 underline-offset-4 hover:text-ink hover:underline">All services →</Link>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {capabilities.map((service, index) => {
              const featured = index < 2;
              return (
                <Reveal key={service.slug} delay={Math.min(index * 60, 300)} className={`h-full ${featured ? "lg:col-span-3" : "lg:col-span-2"}`}>
                  <TiltCard as="a" href={`/services/${service.slug}`} className={`neo-card ${featured ? "min-h-[15rem]" : "min-h-[13rem]"}`}>
                    <div className="flex h-full flex-col p-5 sm:p-6" style={{ transformStyle: "preserve-3d" }}>
                      <span className="glyph">
                        <ServiceIcon name={service.slug} className="h-6 w-6" />
                      </span>
                      <h3 className={`mt-5 font-display font-semibold tracking-tight ${featured ? "text-2xl" : "text-lg"}`}>{serviceName(service)}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink/65">{featured ? service.intro : serviceBlurb(service)}</p>
                      <span className="mt-auto pt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Explore →</span>
                    </div>
                  </TiltCard>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* ———————————— AI showcase ———————————— */}
        <section className="relative border-y border-ink/10 bg-paper/50">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:px-5 sm:py-24 lg:grid-cols-2">
            <Reveal className="h-full">
              <article className="neo-card flex h-full flex-col p-5 sm:p-7">
                <p className="chip w-fit text-violet">LLM agents</p>
                <h2 className="display mt-4 text-3xl sm:text-4xl">Agents that use your tools.</h2>
                <p className="mt-3 text-sm leading-relaxed text-ink/65">
                  Grounded in your documents, connected to your CRM, inbox and sheets, with approval steps wherever a mistake would cost money.
                </p>
                <div className="mt-6">
                  <AgentConsole />
                </div>
                <Link href="/services/ai-agents" className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan hover:underline">AI agents & LLM apps →</Link>
              </article>
            </Reveal>
            <Reveal delay={120} className="h-full">
              <article className="neo-card flex h-full flex-col p-5 sm:p-7">
                <p className="chip w-fit text-lime">Computer vision</p>
                <h2 className="display mt-4 text-3xl sm:text-4xl">Cameras that report back.</h2>
                <p className="mt-3 text-sm leading-relaxed text-ink/65">
                  Detect, count, read and inspect from CCTV, phones or industrial cameras — in the cloud or on edge devices on site.
                </p>
                <div className="mt-6">
                  <VisionFrame />
                </div>
                <Link href="/services/computer-vision" className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan hover:underline">Computer vision →</Link>
              </article>
            </Reveal>
          </div>
        </section>

        {/* ———————————— Method ———————————— */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-5 sm:py-24">
          <p className="chip text-cyan">How we work</p>
          <h2 className="display mt-4 max-w-2xl text-4xl sm:text-5xl">From a concept to a business that runs.</h2>
          <ol className="relative mt-10 grid gap-4 md:grid-cols-4">
            <span aria-hidden className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-lime via-cyan to-violet opacity-40 md:block" />
            {method.map(([index, title, copy], position) => (
              <Reveal key={index} delay={position * 90} className="h-full">
                <li className="relative h-full">
                  <span className="relative z-[1] grid h-12 w-12 place-items-center rounded-full border border-cyan/40 bg-paper font-mono text-sm text-cyan shadow-[0_0_30px_-8px_rgba(56,226,214,0.8)]">{index}</span>
                  <h3 className="mt-4 font-display text-2xl font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{copy}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ———————————— Projects ———————————— */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-5 sm:pb-24">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="chip text-cyan">Shipped</p>
              <h2 className="display mt-4 text-4xl sm:text-5xl">Selected projects</h2>
            </div>
            <Link href="/work" className="text-sm text-ink/70 underline-offset-4 hover:text-ink hover:underline">All projects →</Link>
          </div>
          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {projects.slice(0, 3).map((project, position) => (
              <Reveal key={project.id} delay={position * 90} className="h-full">
                <TiltCard as="a" href={`/work/${project.slug}`} className="neo-card work-card min-h-[22rem] overflow-hidden">
                  {project.image_url ? (
                    <div className="relative overflow-hidden rounded-t-[1.25rem]">
                      <img src={project.image_url} alt={project.image_alt} width={800} height={450} loading="lazy" decoding="async" className="h-48 w-full object-cover object-top opacity-90" />
                      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-paper via-transparent to-transparent" />
                    </div>
                  ) : (
                    <div className="flex h-48 items-end rounded-t-[1.25rem] bg-gradient-to-br from-violet/40 via-cyan/20 to-transparent p-5">
                      <span className="font-display text-2xl font-semibold text-lime">{project.name}</span>
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink/45">{hostLabel(project.url)}</p>
                    <h3 className="mt-2 font-display text-2xl font-semibold">{project.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">{project.summary}</p>
                    <p className="mt-auto pt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-cyan">{project.scope || project.services}</p>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ———————————— Where we work ———————————— */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-5 sm:pb-24">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="chip text-cyan">Where we work</p>
              <h2 className="display mt-4 text-4xl sm:text-5xl">Built in Islamabad, for the Gulf, the US and Canada.</h2>
            </div>
            <Link href="/regions" className="text-sm text-ink/70 underline-offset-4 hover:text-ink hover:underline">All regions →</Link>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {regions.map((region, position) => (
              <Reveal key={region.slug} delay={position * 90} className="h-full">
                <TiltCard as="a" href={`/regions/${region.slug}`} className="neo-card min-h-[14rem]">
                  <div className="flex h-full flex-col p-5 sm:p-6">
                    <h3 className="font-display text-2xl font-semibold">{region.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">{region.clockNote}</p>
                    <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-ink/45">{region.clock[0].gap}</p>
                    <span className="mt-auto pt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Explore →</span>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ———————————— Joint ventures ———————————— */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-5 sm:pb-24">
          <div className="slab relative overflow-hidden rounded-[1.75rem] p-6 sm:p-10">
            <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet/30 blur-3xl" />
            <div aria-hidden className="absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-cyan/20 blur-3xl" />
            <div className="relative grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
              <div>
                <p className="chip text-lime">
                  <ServiceIcon name="ventures" className="h-3.5 w-3.5" /> Open to joint ventures
                </p>
                <h2 className="display mt-5 text-4xl sm:text-5xl">Have the market? We&apos;ll bring the AI.</h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-ink/70">
                  We partner with founders, domain experts and companies to build AI agent and computer vision products together — sharing the
                  risk and the upside.
                </p>
                <Link href="/partners" className="mt-7 inline-flex min-h-12 items-center rounded-full bg-lime px-6 text-sm font-semibold transition hover:brightness-110">
                  Explore joint ventures
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {VENTURES.map((venture, index) => (
                  <div key={venture.title} className="rounded-2xl border border-ink/10 bg-ink/[0.04] p-5 backdrop-blur">
                    <p className="font-mono text-xs text-cyan">0{index + 1}</p>
                    <h3 className="mt-2 font-display text-xl font-semibold">{venture.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">{venture.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ———————————— Ways to start ———————————— */}
        {offers.length ? (
          <section className="mx-auto grid max-w-6xl gap-8 px-4 pb-16 sm:px-5 sm:pb-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
            <div>
              <p className="chip text-cyan">Engagements</p>
              <h2 className="display mt-4 text-4xl">Ways to start</h2>
              <p className="mt-4 text-sm leading-relaxed text-ink/65">
                Pick the shape of the engagement. We narrow the scope on the first call, not after a 40-page proposal.
              </p>
            </div>
            <div className="space-y-3">
              {offers.map((offer, position) => (
                <Reveal key={offer.id} delay={position * 60}>
                  <article className="neo-card grid gap-3 p-5 sm:grid-cols-[12rem_1fr] sm:p-6">
                    <h3 className="font-display text-lg font-semibold">{offer.name}</h3>
                    <div>
                      <p className="text-sm leading-relaxed text-ink/70">{offer.summary}</p>
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {lines(offer.points).map((point) => (
                          <li key={point} className="rounded-full border border-ink/10 bg-ink/[0.04] px-3 py-1 font-mono text-[11px] text-ink/65">
                            {point}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </section>
        ) : null}

        {/* ———————————— Team ———————————— */}
        {team.length ? (
          <section className="border-y border-ink/10 bg-paper/50">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-5 sm:py-24">
              <p className="chip text-cyan">Team</p>
              <h2 className="display mt-4 text-4xl">The people building it</h2>
              <div className="mt-10 grid gap-5 sm:grid-cols-2">
                {team.map((person, position) => (
                  <Reveal key={person.id} delay={position * 70} className="h-full">
                    <TiltCard as="article" className="neo-card min-h-[11rem]">
                      <div className="flex gap-4 p-5 sm:p-6">
                        {person.photo_url ? (
                          <img src={person.photo_url} alt={`${person.name}, ${person.role}`} loading="lazy" decoding="async" className="h-20 w-20 shrink-0 rounded-full object-cover ring-2 ring-cyan/40" />
                        ) : (
                          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-gradient-to-br from-lime to-cyan font-display text-2xl font-semibold text-[#05080a]">
                            {person.name.slice(0, 1)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="font-display text-xl font-semibold">{person.name}</p>
                          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-cyan">{person.role}</p>
                          <p className="mt-3 text-sm leading-relaxed text-ink/65">{person.bio}</p>
                          {person.profile_url ? (
                            <a href={person.profile_url} className="mt-3 inline-block py-1 text-sm underline" target="_blank" rel="noopener noreferrer">Profile</a>
                          ) : null}
                        </div>
                      </div>
                    </TiltCard>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* ———————————— Journal ———————————— */}
        {posts.length ? (
          <section className="mx-auto max-w-6xl px-4 py-16 sm:px-5 sm:py-24">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="chip text-cyan">Journal</p>
                <h2 className="display mt-4 text-4xl">Notes</h2>
              </div>
              <Link href="/blog" className="text-sm text-ink/70 underline-offset-4 hover:text-ink hover:underline">Journal →</Link>
            </div>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {posts.slice(0, 3).map((post, position) => (
                <Reveal key={post.id} delay={position * 70} className="h-full">
                  <TiltCard as="a" href={`/blog/${post.slug}`} className="neo-card min-h-[12rem]">
                    <div className="flex h-full flex-col p-5 sm:p-6">
                      <h3 className="font-display text-xl font-semibold leading-snug">{post.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink/65">{post.excerpt}</p>
                      <p className="mt-auto pt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-cyan">Read note →</p>
                    </div>
                  </TiltCard>
                </Reveal>
              ))}
            </div>
          </section>
        ) : null}

        {/* ———————————— Questions ———————————— */}
        <section className="mx-auto max-w-4xl px-4 pb-16 sm:px-5 sm:pb-24">
          <p className="chip text-cyan">Questions</p>
          <h2 className="display mt-4 text-4xl">What clients ask first</h2>
          <div className="mt-8 divide-y divide-ink/10 border-y border-ink/10">
            {FAQS.map((faq) => (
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

        {/* ———————————— CTA ———————————— */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-5 sm:pb-28">
          <div className="neo-card relative overflow-hidden p-6 text-center sm:p-12">
            <div aria-hidden className="absolute inset-x-0 -top-32 mx-auto h-64 w-2/3 rounded-full bg-lime/20 blur-3xl" />
            <p className="relative font-mono text-xs uppercase tracking-[0.18em] text-lime">{COMPANY_EMAIL}</p>
            <h2 className="display relative mx-auto mt-4 max-w-3xl text-4xl sm:text-6xl">
              Bring the idea. We&apos;ll make it <span className="text-glow">think</span>.
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-sm text-ink/65">{RESPONSE_TIME} Projects, AI pilots and joint ventures welcome.</p>
            <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/contact" className="inline-flex min-h-12 items-center justify-center rounded-full bg-lime px-6 text-sm font-semibold transition hover:brightness-110">
                Start a project
              </Link>
              <Link href="/partners" className="inline-flex min-h-12 items-center justify-center rounded-full border border-ink/20 px-6 text-sm transition hover:border-cyan">
                Propose a joint venture
              </Link>
            </div>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
