import Link from "next/link";
import { SALES } from "@/lib/sales/store";

const TABS = [
  { id: "home", label: "Campaigns", href: SALES },
  { id: "replies", label: "Answers", href: `${SALES}/replies` },
  { id: "setup", label: "Setup", href: `${SALES}/setup` }
] as const;

export function SalesNav({ on, waiting = 0 }: { on: (typeof TABS)[number]["id"]; waiting?: number }) {
  return (
    <nav aria-label="Sales rep" className="mt-4 flex flex-wrap gap-2">
      {TABS.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={tab.id === on ? "page" : undefined} className={pill(tab.id === on)}>
          {tab.label}{tab.id === "replies" && waiting ? ` ${waiting}` : ""}
        </Link>
      ))}
    </nav>
  );
}

export const pill = (on: boolean) => `inline-flex min-h-8 items-center rounded-full border px-3 text-sm ${on ? "border-ink bg-ink text-paper" : "border-ink/15 bg-white hover:bg-ink/5"}`;
export const small = "min-h-8 rounded-full border border-ink/15 bg-white px-3 text-sm hover:bg-ink/5";
export const box = "rounded-xl border border-ink/10 bg-white p-4";

export function NeedsSetup() {
  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-2xl">Sales rep</h1>
      <div className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
        <h2 className="font-medium">One database step is required</h2>
        <p className="mt-2">Run <code>supabase/sales.sql</code> in the Supabase SQL editor, then reload this page.</p>
      </div>
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">{children}</p>;
}
