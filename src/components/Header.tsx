"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const links = [
  ["Services", "/services"],
  ["AI & vision", "/services/ai-agents"],
  ["Joint ventures", "/partners"],
  ["Projects", "/work"],
  ["Journal", "/blog"],
  ["Careers", "/careers"]
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  const on = (href: string) => (href === "/services" ? path === href : path === href || path.startsWith(`${href}/`));

  return (
    <header className="border-b border-ink/10 bg-paper/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="UX4U home">
          <img src="/logo-on-dark.png" alt="" className="h-7 w-auto sm:h-8" />
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-ink/45 lg:inline">AI · Vision · Software</span>
        </Link>
        <nav className="hidden items-center gap-1 text-sm md:flex">
          {links.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              aria-current={on(href) ? "page" : undefined}
              className={`rounded-full px-3 py-2 transition ${on(href) ? "bg-ink/10 text-ink" : "text-ink/65 hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
          <Link href="/contact" className="ml-2 rounded-full bg-lime px-4 py-2 font-medium shadow-[0_0_24px_-6px_rgba(200,240,74,0.7)] transition hover:brightness-110">
            Start a project
          </Link>
        </nav>
        <button
          type="button"
          className="min-h-11 rounded-full border border-ink/15 px-4 text-sm md:hidden"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open ? (
        <nav id="site-menu" className="flex flex-col gap-1 border-t border-ink/10 px-4 py-3 md:hidden">
          {links.map(([label, href]) => (
            <Link key={href} href={href} className={`rounded-lg px-3 py-3 text-base ${on(href) ? "bg-ink/10 text-ink" : "text-ink/80"}`}>
              {label}
            </Link>
          ))}
          <Link href="/contact" className="mt-2 rounded-full bg-lime px-4 py-3 text-center text-sm font-medium">
            Start a project
          </Link>
        </nav>
      ) : null}
    </header>
  );
}
