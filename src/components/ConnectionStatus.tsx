import { cache } from "react";
import { contentSite } from "@/lib/content-sites";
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
