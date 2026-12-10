import { Reveal } from "@/components/Reveal";
import { SiteChrome } from "@/components/SiteChrome";
import { TiltCard } from "@/components/TiltCard";
import { hostLabel, lines } from "@/lib/content";
import { ensureSeed, getProjects } from "@/lib/data";
import { pageMeta } from "@/lib/seo";
import { card, cardBody } from "@/lib/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = pageMeta({
  title: "Projects: Products and Sites We Have Taken to Market",
  description:
    "Live products and sites built or grown by UX4U: restaurant software, a legal practice app, a study-abroad consultancy and USA Peptide Depot.",
  path: "/work"
});

export default async function WorkPage() {
  await ensureSeed().catch(() => false);
  const projects = await getProjects(true);

  return (
    <SiteChrome>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-5 sm:py-14">
        <p className="text-xs uppercase tracking-[0.22em] text-moss">Projects</p>
        <h1 className="display mt-4 max-w-3xl text-4xl sm:text-6xl">Products and sites we have taken to market.</h1>
        <p className="mt-6 max-w-2xl text-lg text-ink/70">
          A sample of live projects, including USA Peptide Depot and the other storefronts and products we ship.
        </p>
        <div className="mt-12 space-y-6">
          {projects.map((project, index) => (
            <Reveal key={project.id} delay={Math.min(index * 60, 240)}>
              <TiltCard as="article" className={`${card} overflow-hidden`}>
                {project.image_url ? (
                  <Link href={`/work/${project.slug}`} className="block overflow-hidden">
                    <img
                      src={project.image_url}
                      alt={project.image_alt}
                      width={1200}
                      height={640}
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                      className="h-52 w-full object-cover object-top transition duration-700 hover:scale-105 sm:h-80"
                    />
                  </Link>
                ) : null}
                <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[14rem_1fr]">
                  <div>
                    <p className="text-xs text-ink/40">0{index + 1}</p>
                    <h2 className="mt-3 font-serif text-3xl">
                      <Link href={`/work/${project.slug}`} className="hover:underline">
                        {project.name}
                      </Link>
                    </h2>
                    <a
                      href={project.url}
                      className="mt-2 block text-sm text-moss hover:underline"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {hostLabel(project.url)}
                    </a>
                    <p className="mt-4 text-xs uppercase tracking-[0.14em] text-ink/50">{project.scope || project.services}</p>
                  </div>
                  <div>
                    <p className={`${cardBody} !mt-0 text-base text-ink/80`}>{project.summary}</p>
                    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                      {lines(project.features).map((feature) => (
                        <li key={feature} className="border-l border-cyan/50 pl-3 text-sm text-ink/75">
                          {feature}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <a
                        href={project.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-sm font-medium transition hover:brightness-105"
                      >
                        Visit live site <span aria-hidden="true">↗</span>
                      </a>
                      <Link href={`/work/${project.slug}`} className="rounded-full border border-ink/15 px-4 py-2 text-sm transition hover:bg-ink/5">
                        Case study
                      </Link>
                    </div>
                  </div>
                </div>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </main>
    </SiteChrome>
  );
}
