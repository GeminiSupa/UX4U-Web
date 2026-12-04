import type { ReactNode } from "react";

/** Small building blocks shared by the Home Cam camera and viewer pages. */

export function CamShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="site-dark min-h-screen text-ink">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-8">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-cyan">
              UX4U Home Cam · proof of concept
            </p>
            <h1 className="display mt-1 text-2xl sm:text-3xl">{title}</h1>
          </div>
        </header>
        {children}
      </div>
    </main>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-white/70 p-4">
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-ink/60">{title}</h2>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0" title={hint}>
      <dt className="text-[11px] uppercase tracking-wide text-ink/50">{label}</dt>
      <dd className="truncate font-mono text-base text-ink">{value}</dd>
    </div>
  );
}

const TONES = {
  live: "border-moss/40 bg-moss/10 text-moss",
  warn: "border-lime/40 bg-lime/10 text-lime",
  idle: "border-line bg-white/60 text-ink/70",
  bad: "border-red-400/40 bg-red-400/10 text-red-300"
} as const;

export function Pill({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs ${TONES[tone]}`}>
      {tone === "live" ? <span className="h-2 w-2 animate-pulse rounded-full bg-moss" /> : null}
      {children}
    </span>
  );
}

export const buttonClass =
  "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
export const primaryButton = `${buttonClass} bg-lime text-[#05080a] hover:brightness-110`;
export const ghostButton = `${buttonClass} border border-line bg-white/60 text-ink hover:border-cyan/50`;

export function errorText(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") return "Camera permission was refused. Allow the camera in the browser's site settings, then try again.";
    if (error.name === "NotFoundError" || error.name === "OverconstrainedError") return "No usable camera was found on this device.";
    if (error.name === "NotReadableError") return "The camera is busy in another app or tab. Close it there and try again.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}
