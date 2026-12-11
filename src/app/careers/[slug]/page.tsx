import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlockView } from "@/components/BlockView";
import { JsonLd } from "@/components/JsonLd";
import { SiteChrome } from "@/components/SiteChrome";
import { ApplyForm } from "@/components/careers/ApplyForm";
import { stripInline, type Block } from "@/lib/blocks";
import { getOpenJobs, getPublicJob } from "@/lib/careers";
import {
  EMPLOYMENT_TYPES,
  SALARY_PERIODS,
  dateLabel,
  employmentLabel,
  isAccepting,
  salaryLabel,
  workModeLabel,
  type Job
} from "@/lib/careers-shared";
import { pageMeta } from "@/lib/seo";
import { COMPANY_LEGAL_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Job description as simple HTML, which Google for Jobs prefers over plain text. */
function descriptionHtml(job: Job) {
  const parts: string[] = job.summary ? [`<p>${escape(job.summary)}</p>`] : [];
  for (const block of job.blocks as Block[]) {
    if (block.type === "heading" && block.text) parts.push(`<h${block.level}>${escape(block.text)}</h${block.level}>`);
    if ((block.type === "paragraph" || block.type === "callout") && block.text) parts.push(`<p>${escape(stripInline(block.text))}</p>`);
    if (block.type === "list") {
      const tag = block.style === "number" ? "ol" : "ul";
      const items = block.items.filter(Boolean).map((item) => `<li>${escape(stripInline(item))}</li>`);
      if (items.length) parts.push(`<${tag}>${items.join("")}</${tag}>`);
    }
    if (block.type === "faq" && block.question) parts.push(`<p><strong>${escape(block.question)}</strong> ${escape(stripInline(block.answer))}</p>`);
  }
  return parts.join("");
}

function jobPostingSchema(job: Job) {
  const [locality, ...rest] = job.location.split(",").map((part) => part.trim());
  const country = /pakistan/i.test(job.location) || !rest.length ? "PK" : rest[rest.length - 1];
  const posting: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: descriptionHtml(job),
    datePosted: (job.publishedAt || job.createdAt).slice(0, 10),
    employmentType: EMPLOYMENT_TYPES.find((type) => type.id === job.employmentType)?.schema,
    hiringOrganization: { "@type": "Organization", name: COMPANY_LEGAL_NAME, sameAs: SITE_URL, logo: `${SITE_URL}/logo-square.png` },
    identifier: { "@type": "PropertyValue", name: "UX4U", value: job.id },
    directApply: true,
    url: `${SITE_URL}/careers/${job.slug}`
  };
  if (job.closesAt) posting.validThrough = job.closesAt;
  if (job.department) posting.industry = job.department;
  if (job.coverUrl) posting.image = job.coverUrl;
  if (job.workMode === "remote") {
    posting.jobLocationType = "TELECOMMUTE";
    posting.applicantLocationRequirements = { "@type": "Country", name: country === "PK" ? "Pakistan" : country };
  } else {
    posting.jobLocation = {
      "@type": "Place",
      address: { "@type": "PostalAddress", addressLocality: locality || "Islamabad", addressCountry: country }
    };
  }
  if (job.showSalary && (job.salaryMin || job.salaryMax)) {
    posting.baseSalary = {
      "@type": "MonetaryAmount",
      currency: job.salaryCurrency,
      value: {
        "@type": "QuantitativeValue",
        ...(job.salaryMin ? { minValue: job.salaryMin } : {}),
        ...(job.salaryMax ? { maxValue: job.salaryMax } : {}),
        unitText: SALARY_PERIODS.find((period) => period.id === job.salaryPeriod)?.schema
      }
    };
  }
  return posting;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const job = await getPublicJob(slug);
  if (!job) return {};
  const meta = pageMeta({
    title: `${job.title}${job.location ? ` (${job.location.split(",")[0]})` : ""} – Careers`,
    description: job.summary || `Apply for ${job.title} at UX4U.`,
    path: `/careers/${job.slug}`,
    noindex: !isAccepting(job)
  });
  if (job.coverUrl) {
    meta.openGraph = { ...meta.openGraph, images: [{ url: job.coverUrl }] };
    meta.twitter = { ...meta.twitter, images: [job.coverUrl] };
  }
  return meta;
}

export default async function JobPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const job = await getPublicJob(slug);
  if (!job) notFound();
  const accepting = isAccepting(job);
  const salary = salaryLabel(job);
  const others = accepting ? [] : (await getOpenJobs()).slice(0, 3);
  const facts: [string, string][] = [
    ["Team", job.department],
    ["Location", job.location],
    ["Work mode", workModeLabel(job.workMode)],
    ["Type", employmentLabel(job.employmentType)],
    ["Experience", job.experience],
    ["Salary", salary],
    ["Posted", dateLabel(job.publishedAt)],
    ["Apply by", dateLabel(job.closesAt)]
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <SiteChrome>
      {accepting ? <JsonLd data={jobPostingSchema(job)} /> : null}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            { "@type": "ListItem", position: 2, name: "Careers", item: `${SITE_URL}/careers` },
            { "@type": "ListItem", position: 3, name: job.title, item: `${SITE_URL}/careers/${job.slug}` }
          ]
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-12">
        <section
          className={`journal-hero relative overflow-hidden rounded-[2rem] border border-white/60 p-6 shadow-lift sm:p-10 ${
            job.coverUrl ? "lg:grid lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-10" : ""
          }`}
        >
          <div className="relative z-[1]">
            <Link
              href="/careers"
              className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/60 px-3 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-moss backdrop-blur"
            >
              <span aria-hidden="true">←</span> All roles
            </Link>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {job.department ? <span className="chip text-cyan">{job.department}</span> : null}
              {accepting ? (
                <span className="chip text-lime">
                  <span className="pulse-dot" aria-hidden="true" />
                  Hiring now
                </span>
              ) : (
                <span className="chip text-ink/60">Closed</span>
              )}
            </div>
            <h1 className="display mt-5 break-words text-4xl leading-[0.98] sm:text-6xl">{job.title}</h1>
            {job.summary ? <p className="mt-5 max-w-3xl text-lg leading-8 text-ink/70">{job.summary}</p> : null}
            <ul className="mt-6 flex flex-wrap gap-2 text-sm">
              {[job.location, workModeLabel(job.workMode), employmentLabel(job.employmentType), salary].filter(Boolean).map((item) => (
                <li key={item} className="rounded-full border border-ink/10 bg-white/50 px-3 py-1.5 text-ink/75">
                  {item}
                </li>
              ))}
            </ul>
            {accepting ? (
              <a
                href="#apply"
                className="mt-8 inline-flex rounded-full bg-lime px-6 py-3.5 text-sm font-semibold shadow-[0_0_30px_-8px_rgba(200,240,74,0.8)] transition hover:brightness-105"
              >
                Apply for this role ↓
              </a>
            ) : null}
          </div>
          {job.coverUrl ? (
            <div className="relative z-[1] mt-8 lg:mt-0">
              <div className="rotate-1 overflow-hidden rounded-3xl border border-white/70 bg-white/50 p-2 shadow-2xl">
                <img src={job.coverUrl} alt={job.title} className="aspect-[4/3] w-full rounded-2xl object-cover" />
              </div>
            </div>
          ) : null}
        </section>

        {!accepting ? (
          <div className="mt-6 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-5 py-4 text-sm">
            This role is no longer taking applications.{" "}
            <Link href="/careers" className="underline">
              See open roles
            </Link>{" "}
            or{" "}
            <Link href="/careers/apply" className="underline">
              send a general application
            </Link>
            .
          </div>
        ) : null}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          <article className="rounded-[2rem] border border-white/70 bg-white/55 p-5 shadow-lift backdrop-blur-sm sm:p-9 lg:p-12">
            <BlockView blocks={job.blocks} />
          </article>
          <aside className="space-y-4 lg:sticky lg:top-24">
            <div className="slab rounded-2xl p-5 shadow-lift">
              <p className="text-xs font-semibold uppercase tracking-[0.17em] text-lime">Role details</p>
              <dl className="mt-4 space-y-3 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4">
                    <dt className="text-ink/55">{label}</dt>
                    <dd className="text-right">{value}</dd>
                  </div>
                ))}
              </dl>
              {accepting ? (
                <a href="#apply" className="mt-5 flex justify-center rounded-full bg-lime px-5 py-3 text-sm font-semibold">
                  Apply now
                </a>
              ) : null}
            </div>
            <div className="rounded-2xl border border-moss/15 bg-lime/10 p-5 text-sm leading-relaxed text-ink/70">
              <p className="text-xs font-semibold uppercase tracking-[0.17em] text-moss">Equal opportunity</p>
              <p className="mt-2">
                We hire on skill and attitude. Everyone is welcome to apply, whatever their background, gender, religion or disability.
              </p>
            </div>
          </aside>
        </div>

        {accepting ? (
          <section id="apply" className="mt-12 scroll-mt-28">
            <div className="neo-card grid gap-8 p-6 sm:p-10 lg:grid-cols-[0.8fr_1.4fr] lg:gap-12">
              <div>
                <p className="chip text-cyan">Apply</p>
                <h2 className="display mt-4 text-4xl">Apply for {job.title}</h2>
                <p className="mt-4 leading-relaxed text-ink/65">
                  It takes about three minutes. Attach your CV, tell us a little about yourself, and we will get back to you within two weeks.
                </p>
                <ul className="mt-6 space-y-2 text-sm text-ink/60">
                  <li>✓ Read by a person, not a filter</li>
                  <li>✓ Your CV stays private to the hiring team</li>
                  <li>✓ You hear back either way</li>
                </ul>
              </div>
              <ApplyForm jobId={job.id} jobTitle={job.title} />
            </div>
          </section>
        ) : null}

        {others.length ? (
          <section className="mt-14 border-t border-ink/10 pt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-moss">Open now</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {others.map((item) => (
                <Link key={item.id} href={`/careers/${item.slug}`} className="neo-card p-5 transition hover:-translate-y-1">
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-cyan">{item.department || "UX4U"}</p>
                  <h2 className="mt-2 font-serif text-2xl leading-tight">{item.title}</h2>
                  <p className="mt-2 text-sm text-ink/60">
                    {item.location} · {workModeLabel(item.workMode)}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </SiteChrome>
  );
}
