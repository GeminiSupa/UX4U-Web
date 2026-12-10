import Link from "next/link";
import { SiteChrome } from "@/components/SiteChrome";
import { ApplyForm } from "@/components/careers/ApplyForm";
import { getOpenJobs } from "@/lib/careers";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  title: "Send Your CV to UX4U",
  description:
    "No matching role on the UX4U careers page? Send a general application with your CV and we will contact you when something fits.",
  path: "/careers/apply"
});

export default async function GeneralApplicationPage() {
  const jobs = await getOpenJobs();
  return (
    <SiteChrome>
      <main className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-5 sm:py-14 lg:grid-cols-[0.8fr_1.3fr] lg:gap-14">
        <div>
          <Link
            href="/careers"
            className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/60 px-3 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-moss"
          >
            <span aria-hidden="true">←</span> Careers
          </Link>
          <h1 className="display mt-6 text-4xl sm:text-6xl">Send us your CV.</h1>
          <p className="mt-6 text-lg leading-relaxed text-ink/70">
            Don&apos;t see the right role yet? Tell us what you do best. We keep general applications on file and reach out when a role opens
            that fits.
          </p>
          {jobs.length ? (
            <div className="mt-8 rounded-2xl border border-ink/10 bg-white/40 p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.17em] text-moss">Open right now</p>
              <ul className="mt-3 space-y-2 text-sm">
                {jobs.slice(0, 6).map((job) => (
                  <li key={job.id}>
                    <Link href={`/careers/${job.slug}#apply`} className="flex justify-between gap-3 hover:text-lime">
                      <span>{job.title}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink/50">Applying for one of these? Use its page so your CV reaches the right person.</p>
            </div>
          ) : null}
        </div>
        <div className="neo-card p-6 sm:p-10">
          <ApplyForm />
        </div>
      </main>
    </SiteChrome>
  );
}
