import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { Reveal } from "@/components/Reveal";
import { SiteChrome } from "@/components/SiteChrome";
import { JobBoard } from "@/components/careers/JobBoard";
import { getOpenJobs } from "@/lib/careers";
import { pageMeta } from "@/lib/seo";
import { COMPANY_ADDRESS, COMPANY_EMAIL, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  title: "Careers at UX4U: AI, Computer Vision & Software Jobs in Islamabad",
  description:
    "Join UX4U in Islamabad. Open roles in AI agents, computer vision, web development, design and growth. See current jobs or send us your CV.",
  path: "/careers"
});

// TODO(owner): keep these true. Edit them as the studio's way of working changes.
const VALUES = [
  {
    title: "Ship real products",
    text: "Your work goes live for real clients and partners: AI agents, vision systems, apps and sites people use every day."
  },
  {
    title: "Own the outcome",
    text: "Small team, short chain. You talk to the people you build for and you see the result of what you ship."
  },
  {
    title: "Learn the new stack",
    text: "LLMs, agents, computer vision and automation are our daily work, not a side experiment. You grow with them."
  },
  {
    title: "Clear, calm process",
    text: "Written briefs, tracked tasks, weekly updates and honest reviews. Less noise, more focused work."
  }
];

const STEPS = [
  ["Apply", "Send your CV and a few lines about what you have built. It takes about three minutes."],
  ["Short call", "A 20-minute conversation about you, the role and what you want next."],
  ["Practical step", "A small paid task or a walkthrough of your past work. No trick questions."],
  ["Offer", "A final talk with the founders, then a written offer with clear terms."]
];

export default async function CareersPage() {
  const jobs = await getOpenJobs();
  const departments = new Set(jobs.map((job) => job.department).filter(Boolean)).size;
  const board = jobs.map(({ blocks: _blocks, ...job }) => job);

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Careers", item: `${SITE_URL}/careers` }
    ]
  };

  return (
    <SiteChrome>
      <JsonLd data={breadcrumb} />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="grid-floor opacity-40" aria-hidden="true" />
          <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-5 sm:pb-20 sm:pt-20">
            <p className="chip text-ink/75">
              <span className="pulse-dot" aria-hidden="true" />
              {jobs.length ? `${jobs.length} open ${jobs.length === 1 ? "role" : "roles"}` : "Careers at UX4U"}
            </p>
            <h1 className="display mt-6 max-w-4xl text-5xl sm:text-7xl">
              Build the <span className="text-glow">AI products</span> people actually use.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink/70 sm:text-xl">
              UX4U is a studio in Islamabad building AI agents, computer vision and the software around them. We hire people who like to ship,
              learn fast and own their work.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <a
                href="#open-roles"
                className="inline-flex items-center rounded-full bg-lime px-6 py-3.5 text-sm font-semibold shadow-[0_0_30px_-8px_rgba(200,240,74,0.8)] transition hover:brightness-105"
              >
                See open roles ↓
              </a>
              <Link href="/careers/apply" className="inline-flex items-center rounded-full border border-ink/20 px-6 py-3.5 text-sm transition hover:bg-ink/5">
                Send your CV
              </Link>
            </div>
            {jobs.length ? (
            <dl className="mt-14 grid max-w-3xl grid-cols-3 gap-4 border-t border-ink/10 pt-8">
              <div>
                <dt className="text-xs uppercase tracking-[0.16em] text-ink/45">Open roles</dt>
                <dd className="mt-2 font-serif text-3xl sm:text-4xl">{jobs.length}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.16em] text-ink/45">Teams hiring</dt>
                <dd className="mt-2 font-serif text-3xl sm:text-4xl">{departments || 1}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.16em] text-ink/45">Based in</dt>
                <dd className="mt-2 font-serif text-2xl sm:text-3xl">Islamabad</dd>
              </div>
            </dl>
            ) : null}
          </div>
        </section>

        {/* Open roles */}
        <section id="open-roles" className="mx-auto max-w-6xl scroll-mt-28 px-4 py-14 sm:px-5 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="chip text-cyan">Open roles</p>
              <h2 className="display mt-4 text-4xl sm:text-5xl">Where you could fit.</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-ink/60">
              Every application is read by a person. If you are a fit, you will hear from us within two weeks.
            </p>
          </div>
          <div className="mt-10">
            {board.length ? (
              <JobBoard jobs={board} />
            ) : (
              <div className="neo-card px-6 py-12 text-center sm:px-10">
                <p className="font-serif text-3xl">No open roles right now.</p>
                <p className="mx-auto mt-3 max-w-lg text-ink/65">
                  We still want to meet good people. Send your CV and we will reach out when something fits.
                </p>
                <Link href="/careers/apply" className="mt-7 inline-flex rounded-full bg-lime px-6 py-3 text-sm font-semibold">
                  Send a general application →
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Why UX4U */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-5 sm:py-20">
          <p className="chip text-violet">Why UX4U</p>
          <h2 className="display mt-4 max-w-3xl text-4xl sm:text-5xl">Work that is new, useful and yours.</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((value, index) => (
              <Reveal key={value.title} delay={index * 70} className="h-full">
                <article className="neo-card flex h-full flex-col p-6">
                  <span className="font-mono text-xs text-cyan">0{index + 1}</span>
                  <h3 className="mt-6 font-serif text-2xl leading-tight">{value.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink/65">{value.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* How we hire */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-5 sm:py-20">
          <div className="slab rounded-[2rem] p-6 sm:p-10 lg:p-14">
            <p className="chip text-lime">How we hire</p>
            <h2 className="display mt-4 text-4xl sm:text-5xl">Four steps. No surprises.</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-4">
              {STEPS.map(([title, text], index) => (
                <li key={title} className="relative border-t border-white/15 pt-6">
                  <span className="absolute -top-3 left-0 grid h-6 w-6 place-items-center rounded-full bg-lime text-xs font-bold">{index + 1}</span>
                  <h3 className="font-serif text-2xl">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* General application */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-5">
          <div className="cta-slab px-6 py-10 sm:px-12 sm:py-14">
            <div className="relative z-[1] grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">Don&apos;t see your role?</p>
                <h2 className="mt-3 font-serif text-3xl leading-tight sm:text-5xl">Send us your CV anyway.</h2>
                <p className="mt-4 max-w-xl text-ink/70">
                  Engineers, designers, marketers and interns: if you are good at what you do and want to work on AI and vision products, we want to
                  hear from you.
                </p>
              </div>
              <div className="flex flex-col gap-3 lg:items-end">
                <Link href="/careers/apply" className="inline-flex rounded-full bg-lime px-6 py-3.5 text-sm font-semibold transition hover:brightness-105">
                  Send a general application →
                </Link>
                <p className="text-xs text-ink/55">
                  {COMPANY_ADDRESS} · {COMPANY_EMAIL}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
