const TONES = ["bg-ink text-lime", "bg-moss text-paper", "bg-cyan text-ink", "bg-lime text-ink", "bg-rose-200 text-rose-900", "bg-amber-200 text-amber-900"];

function tone(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

/** Initials in a colour picked from the name, so each teammate is recognisable in the feed. */
export function Avatar({ name, size = "h-10 w-10 text-sm" }: { name: string; size?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("") || "?";
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-medium ${size} ${tone(name)}`}>{initials}</span>;
}
