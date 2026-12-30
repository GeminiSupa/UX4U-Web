import Link from "next/link";
import type { StaffUser } from "@/lib/access";
import { relatedTo } from "@/lib/crm";
import type { AboutKind } from "@/lib/crm-shared";
import { shortTime } from "@/lib/time";

/** Where else this person or company shows up on the desk. */
export async function Related({ user, title = "Also on the desk", empty = "", ...who }: { user: StaffUser; title?: string; empty?: string; kind: AboutKind; id: string; emails: string; phones: string; leadId?: string | null }) {
  const items = await relatedTo(user, who);
  if (!items.length && !empty) return null;
  return (
    <section className="rounded-xl border border-ink/10 bg-white text-sm" aria-label={title}>
      <h2 className="px-3 pt-3 text-sm font-medium">{title}</h2>
      {items.length ? (
        <ul className="mt-1 divide-y divide-ink/5">
          {items.map((item) => (
            <li key={item.key}>
              <Link href={item.href} className="flex min-h-11 flex-wrap items-center gap-x-3 px-3 py-1.5 hover:bg-ink/[0.03]">
                <span className="w-20 shrink-0 text-xs text-ink/60">{item.what}</span>
                <span dir="auto" className="min-w-0 flex-1 truncate text-left">{item.title || "Open"}</span>
                <span className="shrink-0 text-xs text-ink/60">{[item.note, shortTime(item.at)].filter(Boolean).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="px-3 pb-3 pt-1 text-ink/60">{empty}</p>}
    </section>
  );
}
