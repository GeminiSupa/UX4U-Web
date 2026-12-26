import { cache } from "react";
import { contentSite, siteFace } from "@/lib/content-sites";
import { facebookStatus } from "@/lib/facebook";
import { connectionProblem } from "@/lib/site-posts";

/** Asked once for each page, however many places show the answer. */
const problemWith = cache(async (id: string) => {
  const site = contentSite(id);
  return site ? connectionProblem(site) : "";
});

/** Shown only when a website cannot take posts. Wrap in Suspense: it waits for that website to answer. */
export async function ConnectionTag({ site }: { site: string }) {
  return (await problemWith(site)) ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Not connected</span> : null;
}

export async function ConnectionNote({ site }: { site: string }) {
  const problem = await problemWith(site);
  return problem ? (
    <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">
      {contentSite(site)?.name} is not connected, so nothing can be published there yet. {problem}
    </p>
  ) : null;
}

/** For owners: whether posts of this website can go to its Facebook Page. Wrap in Suspense. */
export async function FacebookNote({ site }: { site: string }) {
  const { name, problem } = await facebookStatus(site);
  return problem ? (
    <p className="mt-4 rounded-lg border border-ink/10 bg-white px-4 py-2.5 text-sm text-ink/70">
      <span className="font-medium text-ink">Facebook is not connected for {siteFace(site).name}.</span> {problem} The steps are in FACEBOOK.md.
    </p>
  ) : (
    <p className="mt-4 text-xs text-ink/60">Facebook: connected to {name}. Share a live post from its More menu, or tick up to 5.</p>
  );
}
