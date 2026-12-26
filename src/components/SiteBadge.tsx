import { siteFace } from "@/lib/content-sites";

/** The coloured tile that marks which website something belongs to. */
export function SiteBadge({ site, size = "md" }: { site: string; size?: "sm" | "md" | "lg" }) {
  const face = siteFace(site);
  const box = { sm: "h-5 w-5 rounded-md text-[9px]", md: "h-8 w-8 rounded-lg text-xs", lg: "h-11 w-11 rounded-xl text-sm" }[size];
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center font-semibold ring-1 ring-white/10 ${box}`} style={{ background: face.color, color: face.text }}>
      {face.initials}
    </span>
  );
}
