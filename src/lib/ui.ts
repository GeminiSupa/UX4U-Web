/** Shared public-site UI tokens — keep cards and controls consistent. */

export const control = "mt-1 w-full border border-ink/15 bg-white/80 px-3 py-2 text-sm backdrop-blur-sm [.desk_&]:py-1.5";

/** Unified surface for project / desk / note / service cards */
export const card =
  "card-3d group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/60 bg-white/70 shadow-lift backdrop-blur-md transition-[transform,box-shadow] duration-500 ease-out";

export const cardPad = "flex flex-1 flex-col p-5 sm:p-6";

export const cardMedia = "h-44 w-full object-cover object-top sm:h-48";

export const cardTitle = "font-serif text-2xl leading-tight sm:text-3xl";

export const cardMeta = "text-xs uppercase tracking-[0.16em] text-ink/45";

export const cardBody = "mt-3 text-sm leading-relaxed text-ink/70";

export const btnPrimary =
  "inline-flex items-center justify-center rounded-full bg-ink px-5 py-3 text-center text-sm text-paper transition hover:bg-ink/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export const btnAccent =
  "inline-flex items-center justify-center rounded-full bg-lime px-5 py-3 text-center text-sm font-medium text-ink transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime";
