import Link from "next/link";
import { Reveal } from "@/components/Reveal";
import { ServiceIcon } from "@/components/ServiceIcon";
import { SiteChrome } from "@/components/SiteChrome";
import { TiltCard } from "@/components/TiltCard";
import { pageMeta } from "@/lib/seo";
import { indexedServices } from "@/lib/services";

export const metadata = pageMeta({
  title: "Services: AI Agents, Computer Vision, Web, SEO & Automation",
  description:
    "AI agent and LLM app development, computer vision, product software, web development, SEO, Meta ads and business automation from one studio in Islamabad.",
  path: "/services"
});

export default function ServicesPage() {
  const live = indexedServices();
  const ai = live.filter((service) => service.slug === "ai-agents" || service.slug === "computer-vision");
  const rest = live.filter((service) => !ai.includes(service));

  return (
    <SiteChrome>
      <main className="relative">
        <div aria-hidden className="absolute -left-40 top-0 h-96 w-96 rounded-full bg-cyan/15 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-5 sm:py-20">
          <span className="chip text-cyan">Services</span>
          <h1 className="display mt-6 max-w-4xl text-[2.6rem] sm:text-6xl">
            From <span className="text-glow">AI models</span> to the business around them.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink/70">
            AI agents, LLM apps and computer vision, plus the product, website, search, ads and automation that turn them into revenue — from one
            team in Islamabad.
          </p>

          <h2 className="mt-14 font-mono text-xs uppercase tracking-[0.18em] text-lime">AI & vision</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {ai.map((service, index) => (
              <Reveal key={service.slug} delay={index * 80} className="h-full">
                <TiltCard as="a" href={`/services/${service.slug}`} className="neo-card min-h-[16rem]">
                  <div className="flex h-full flex-col p-6 sm:p-8">
                    <span className="glyph"><ServiceIcon name={service.slug} className="h-6 w-6" /></span>
                    <h3 className="mt-5 font-display text-2xl font-semibold sm:text-3xl">{service.h1}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-ink/65">{service.intro}</p>
                    <span className="mt-auto pt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Explore →</span>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>

          <Link
            href="/downloads/privacy-blur"
            className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-lime/30 bg-lime/[0.05] p-5 transition hover:border-lime/60 sm:flex-row sm:items-center"
          >
            <span>
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-lime">Free app</span>
              <span className="mt-1 block font-display text-lg font-semibold">Privacy Blur: hide faces in photos and videos, offline on Windows</span>
            </span>
            <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Get it free →</span>
          </Link>

          <h2 className="mt-14 font-mono text-xs uppercase tracking-[0.18em] text-cyan">Build & grow</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((service, index) => (
              <Reveal key={service.slug} delay={index * 70} className="h-full">
                <TiltCard as="a" href={`/services/${service.slug}`} className="neo-card min-h-[13rem]">
                  <div className="flex h-full flex-col p-5 sm:p-6">
                    <span className="glyph"><ServiceIcon name={service.slug} className="h-6 w-6" /></span>
                    <h3 className="mt-5 font-display text-xl font-semibold">{service.h1}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">{service.intro}</p>
                    <span className="mt-auto pt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-cyan">Explore →</span>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>

          <div className="slab mt-14 flex flex-col items-start justify-between gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-lime">Joint ventures</p>
              <p className="mt-2 max-w-xl font-display text-2xl font-semibold">Have a market for an AI product? Let&apos;s build it together.</p>
            </div>
            <Link href="/partners" className="inline-flex min-h-12 shrink-0 items-center rounded-full bg-lime px-6 text-sm font-semibold hover:brightness-110">
              Partner with us
            </Link>
          </div>
        </div>
      </main>
    </SiteChrome>
  );
}
