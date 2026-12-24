import Link from "next/link";
import { InquiryContactFields } from "@/components/InquiryContactFields";
import { SpamGuard } from "@/components/SpamGuard";
import { JsonLd } from "@/components/JsonLd";
import { Reveal } from "@/components/Reveal";
import { ServiceIcon } from "@/components/ServiceIcon";
import { SiteChrome } from "@/components/SiteChrome";
import { SubmitButton } from "@/components/SubmitButton";
import { TiltCard } from "@/components/TiltCard";
import { sendInquiry } from "@/lib/actions";
import { pageMeta } from "@/lib/seo";
import { COMPANY_EMAIL, RESPONSE_TIME, SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata = pageMeta({
  title: "AI Joint Ventures and Partnerships",
  description:
    "Partner with UX4U to co-build AI agent and computer vision products: equity co-builds, revenue share or white-label tech partnership. Islamabad, Pakistan.",
  path: "/partners"
});

const MODELS = [
  {
    icon: "ventures",
    title: "Co-build venture",
    who: "Founders and domain experts with a market and a problem worth solving.",
    deal: "Shared equity. We contribute product, AI and engineering; you lead the market, sales and domain.",
    points: ["Joint company or product entity", "Reduced or deferred build fee", "Shared roadmap and decisions"]
  },
  {
    icon: "meta-ads",
    title: "Revenue share",
    who: "Businesses with customers and data ready for an AI or vision product.",
    deal: "We build and run it with you, and are paid from the revenue it brings in.",
    points: ["Lower upfront cost", "We stay invested in results", "Clear reporting on every sale"]
  },
  {
    icon: "product-development",
    title: "White-label tech partner",
    who: "Agencies, consultancies and integrators whose clients ask for AI.",
    deal: "Your brand, our team. We deliver AI agent and computer vision projects behind you.",
    points: ["Pre-sales and scoping support", "Delivery under your name", "Partner pricing"]
  },
  {
    icon: "computer-vision",
    title: "Pilot and data partnership",
    who: "Companies with cameras, documents or data and a hunch AI could use it.",
    deal: "A short paid pilot on your real data, with an option to turn it into a product together.",
    points: ["Feasibility in weeks", "You keep your data", "Option to co-own the product"]
  }
];

const AREAS = [
  ["AI agents for industries", "Support, sales, legal, healthcare admin, real estate and finance agents grounded in domain knowledge."],
  ["Vision for operations", "Retail footfall and shelf checks, warehouse counting, manufacturing inspection, agriculture and safety."],
  ["Document intelligence", "Reading, checking and filing invoices, IDs, contracts and forms with LLMs and OCR."],
  ["Vertical SaaS with AI inside", "Products for a specific trade where AI does the repetitive part of the job."]
];

const BRINGS = {
  us: ["AI, LLM and computer vision engineering", "Product design, web and mobile apps", "Cloud, edge deployment and security", "SEO, ads and launch marketing", "Ongoing support and operations"],
  you: ["A market, customers or distribution", "Domain expertise and real problems", "Data, cameras or processes to work with", "Sales and relationships", "Commitment to make it a business"]
};

const STEPS = [
  ["Intro call", "We hear the idea, the market and what you bring. No NDA needed for a first chat; happy to sign one after."],
  ["Feasibility sprint", "A short look at data, tech and demand, with an honest view on whether it is worth building."],
  ["Term sheet", "We agree the model — equity, revenue share or partner pricing — and who owns what, in writing."],
  ["Build and launch", "We ship a first version, put it in front of customers and grow it together."]
];

const FAQS = [
  { q: "Do you invest money as well as work?", a: "Our contribution is mainly engineering, product and AI work, sometimes alongside reduced fees. Cash investment is discussed case by case." },
  { q: "Who owns the IP?", a: "It depends on the model and is agreed in writing before we start. In co-builds the IP sits with the joint product; in white-label work it belongs to you or your client." },
  { q: "What makes a good joint venture for you?", a: "A partner with real access to customers, a clear problem that AI or computer vision can solve, and the commitment to sell it." },
  { q: "Do you partner with companies outside Pakistan?", a: "Yes. We work with partners in Pakistan, the Gulf, the UK, Europe and North America, remotely and with on-site visits when needed." }
];

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const query = await searchParams;
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: "AI joint ventures and partnerships",
      url: `${SITE_URL}/partners`,
      about: ["Joint venture", "AI agents", "Computer vision"],
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQS.map((faq) => ({ "@type": "Question", name: faq.q, acceptedAnswer: { "@type": "Answer", text: faq.a } }))
    }
  ];

  return (
    <SiteChrome>
      <JsonLd data={structured} />
      <main>
        <section className="relative overflow-hidden">
          <div className="grid-floor" aria-hidden />
          <div aria-hidden className="absolute -right-32 top-0 h-96 w-96 rounded-full bg-violet/25 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-5 sm:pt-20">
            <span className="chip text-ink/75"><span className="pulse-dot" aria-hidden /> Open to joint ventures</span>
            <h1 className="display mt-6 max-w-4xl text-[2.6rem] sm:text-6xl lg:text-7xl">
              Build an <span className="text-glow">AI company</span> with us.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink/70">
              You know the market. We build AI agents, LLM apps and computer vision systems. Together we turn that into a product — sharing
              the risk and the upside through equity, revenue share or a white-label partnership.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#propose" className="inline-flex min-h-12 items-center justify-center rounded-full bg-lime px-6 text-sm font-semibold transition hover:brightness-110">
                Propose a venture
              </a>
              <Link href="/services/ai-agents" className="inline-flex min-h-12 items-center justify-center rounded-full border border-ink/20 px-6 text-sm transition hover:border-cyan">
                See what we build
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-5 sm:pb-24">
          <p className="chip text-cyan">Partnership models</p>
          <h2 className="display mt-4 text-4xl sm:text-5xl">Four ways to work together</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {MODELS.map((model, index) => (
              <Reveal key={model.title} delay={index * 80} className="h-full">
                <TiltCard as="article" className="neo-card min-h-[16rem]">
                  <div className="flex h-full flex-col p-5 sm:p-7">
                    <div className="flex items-center gap-4">
                      <span className="glyph"><ServiceIcon name={model.icon} className="h-6 w-6" /></span>
                      <h3 className="font-display text-2xl font-semibold">{model.title}</h3>
                    </div>
                    <p className="mt-5 text-sm text-ink/55"><span className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan">For · </span>{model.who}</p>
                    <p className="mt-2 text-sm leading-relaxed text-ink/80">{model.deal}</p>
                    <ul className="mt-auto flex flex-wrap gap-2 pt-5">
                      {model.points.map((point) => (
                        <li key={point} className="rounded-full border border-ink/10 bg-ink/[0.04] px-3 py-1 font-mono text-[11px] text-ink/65">{point}</li>
                      ))}
                    </ul>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="border-y border-ink/10 bg-paper/50">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-5 sm:py-24">
            <p className="chip text-cyan">Where we want to build</p>
            <h2 className="display mt-4 text-4xl sm:text-5xl">Focus areas</h2>
            <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-ink/10 bg-ink/10 sm:grid-cols-2">
              {AREAS.map(([title, text], index) => (
                <div key={title} className="bg-paper p-6 sm:p-8">
                  <p className="font-mono text-xs text-violet">0{index + 1}</p>
                  <h3 className="mt-3 font-display text-xl font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-5 px-4 py-16 sm:px-5 sm:py-24 md:grid-cols-2">
          {([["What UX4U brings", BRINGS.us, "text-lime"], ["What you bring", BRINGS.you, "text-cyan"]] as const).map(([title, items, tone]) => (
            <div key={title} className="neo-card p-6 sm:p-8">
              <h2 className="font-display text-2xl font-semibold">{title}</h2>
              <ul className="mt-5 space-y-3">
                {items.map((item) => (
                  <li key={item} className="flex gap-3 text-sm text-ink/75">
                    <span aria-hidden className={`mt-0.5 font-mono ${tone}`}>✓</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-5 sm:pb-24">
          <p className="chip text-cyan">Process</p>
          <h2 className="display mt-4 text-4xl sm:text-5xl">From first call to launch</h2>
          <ol className="relative mt-10 grid gap-6 md:grid-cols-4">
            <span aria-hidden className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-lime via-cyan to-violet opacity-40 md:block" />
            {STEPS.map(([title, text], index) => (
              <li key={title} className="relative">
                <span className="relative z-[1] grid h-12 w-12 place-items-center rounded-full border border-cyan/40 bg-paper font-mono text-sm text-cyan shadow-[0_0_30px_-8px_rgba(56,226,214,0.8)]">0{index + 1}</span>
                <h3 className="mt-4 font-display text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/65">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="propose" className="mx-auto grid max-w-6xl scroll-mt-28 gap-8 px-4 pb-16 sm:px-5 sm:pb-24 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="chip text-lime">Propose a venture</p>
            <h2 className="display mt-4 text-4xl sm:text-5xl">Tell us the idea.</h2>
            <p className="mt-4 text-sm leading-relaxed text-ink/65">
              A few lines is enough: the market, the problem, what you bring and the model you have in mind. {RESPONSE_TIME}
            </p>
            <p className="mt-4 text-sm text-ink/65">
              Or email <a href={`mailto:${COMPANY_EMAIL}?subject=Joint%20venture`} className="text-cyan underline-offset-4 hover:underline">{COMPANY_EMAIL}</a>.
            </p>
            <div className="mt-8 space-y-4">
              {FAQS.map((faq) => (
                <details key={faq.q} className="group border-b border-ink/10 pb-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-1 font-medium [&::-webkit-details-marker]:hidden">
                    {faq.q}
                    <span aria-hidden className="text-xl text-cyan transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
          <div className="neo-card p-5 sm:p-8">
            {query.sent ? (
              <p role="status" className="rounded-xl border border-moss/40 bg-moss/10 px-4 py-3 text-sm">Thanks — we have your proposal and will reply from {COMPANY_EMAIL}.</p>
            ) : null}
            {query.error ? (
              <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm">Add your name, a valid email or phone number, and a short note.</p>
            ) : null}
            <form action={sendInquiry} className="relative grid gap-4">
              <SpamGuard />
              <input type="hidden" name="next" value="/partners?sent=1#propose" />
              <input type="hidden" name="service" value="Joint venture" />
              <label className="text-sm">
                Name
                <input name="name" required className="mt-2 w-full rounded-xl border border-ink/15 bg-ink/[0.04] px-3 py-3 text-sm" />
              </label>
              <InquiryContactFields inputClassName="mt-2 w-full rounded-xl border border-ink/15 bg-ink/[0.04] px-3 py-3 text-sm" />
              <label className="text-sm">
                Company <span className="text-ink/40">(optional)</span>
                <input name="company" className="mt-2 w-full rounded-xl border border-ink/15 bg-ink/[0.04] px-3 py-3 text-sm" />
              </label>
              <label className="text-sm">
                The venture
                <textarea
                  name="message"
                  required
                  rows={5}
                  placeholder="Market, problem, what you bring, and the model you have in mind (co-build, revenue share, white-label, pilot)."
                  className="mt-2 w-full rounded-xl border border-ink/15 bg-ink/[0.04] px-3 py-3 text-sm"
                />
              </label>
              <p className="text-xs text-ink/50">
                By sending you agree to our <Link href="/privacy" className="underline">Privacy Policy</Link>.
              </p>
              <div>
                <SubmitButton label="Send proposal" pendingLabel="Sending" />
              </div>
            </form>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
