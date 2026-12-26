import Link from "next/link";
import { Suspense } from "react";
import { ConnectionTag } from "@/components/ConnectionStatus";
import { SiteBadge } from "@/components/SiteBadge";
import { CONTENT_SITES, POST_SITES } from "@/lib/content-sites";

/** One big button for each website. The first step of every new post. */
export function SitePicker() {
  return (
    <ul className="grid gap-2.5 sm:grid-cols-3">
      {POST_SITES.map((site) => {
        const languages = CONTENT_SITES.find((item) => item.id === site.id)?.languages.map((item) => item.label) || ["English"];
        return (
          <li key={site.id}>
            <Link
              href={`/dashboard/posts/new?site=${site.id}`}
              className="flex h-full min-h-16 items-center gap-3 rounded-xl border border-ink/10 bg-white p-3 hover:border-ink/40 active:bg-ink/[0.03]"
            >
              <SiteBadge site={site.id} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 font-medium">
                  {site.name}
                  <Suspense fallback={null}><ConnectionTag site={site.id} /></Suspense>
                </span>
                <span className="block break-words text-xs text-ink/60">{site.host}</span>
                <span className="block text-xs text-ink/60">{languages.length > 2 ? `${languages.length} languages` : languages.join(", ")}</span>
              </span>
              <span aria-hidden="true" className="text-lg text-ink/40">→</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
