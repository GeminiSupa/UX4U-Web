"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { applyForJob, type ApplyState } from "@/lib/careers-actions";
import { CV_ACCEPT, CV_MAX_BYTES, formatBytes } from "@/lib/careers-shared";
import { COMPANY_EMAIL } from "@/lib/site";

const control =
  "mt-1.5 w-full rounded-xl border border-ink/15 bg-white/60 px-3.5 py-3 text-sm text-ink placeholder:text-ink/35 transition focus:border-cyan/60 focus:outline-none focus:ring-2 focus:ring-cyan/20";

const SOURCES = ["LinkedIn", "Rozee.pk", "Indeed", "Facebook or Instagram", "A friend or colleague", "University", "Google search", "Other"];

function Field({
  label,
  name,
  error,
  optional,
  children
}: {
  label: string;
  name: string;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm" htmlFor={`apply-${name}`}>
      <span className="flex items-baseline justify-between gap-2 text-ink/80">
        {label}
        {optional ? <span className="text-xs text-ink/40">Optional</span> : null}
      </span>
      {children}
      {error ? (
        <span id={`apply-${name}-error`} className="mt-1 block text-xs text-red-400">
          {error}
        </span>
      ) : null}
    </label>
  );
}

export function ApplyForm({ jobId, jobTitle }: { jobId?: string; jobTitle?: string }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyForJob, null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [started, setStarted] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => setStarted(Date.now()), []);
  useEffect(() => {
    if (state) top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [state]);

  function pick(next: File | undefined | null) {
    setFileError("");
    if (!next) return;
    if (!/\.(pdf|docx?)$/i.test(next.name)) return setFileError("Use a PDF or Word file (.pdf, .doc, .docx).");
    if (next.size > CV_MAX_BYTES) return setFileError(`That file is ${formatBytes(next.size)}. Keep the CV under 4 MB.`);
    setFile(next);
    // Drag-and-drop files are not in the input yet: put them there so the form sends them.
    if (fileInput.current && fileInput.current.files?.[0] !== next) {
      const transfer = new DataTransfer();
      transfer.items.add(next);
      fileInput.current.files = transfer.files;
    }
  }

  function clearFile() {
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  if (state?.ok) {
    return (
      <div ref={top} className="scroll-mt-28 text-center sm:py-6" role="status">
        <div className="glyph mx-auto">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h3 className="display mt-6 text-3xl sm:text-4xl">Application received.</h3>
        <p className="mx-auto mt-4 max-w-md leading-relaxed text-ink/70">
          Thanks{state.name ? `, ${state.name.split(" ")[0]}` : ""}. Your CV{jobTitle ? ` for ${jobTitle}` : ""} is with the team, and a real person
          will read it. If it is a fit we will contact you{state.email ? ` at ${state.email}` : ""} or on WhatsApp.
        </p>
        <Link href="/careers" className="mt-8 inline-flex rounded-full border border-ink/15 px-5 py-3 text-sm hover:bg-ink/5">
          See other open roles
        </Link>
      </div>
    );
  }

  const errors: Record<string, string | undefined> = { ...(state?.fields || {}), ...(fileError ? { cv: fileError } : {}) };
  const describe = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `apply-${name}-error` } : {});

  return (
    <div ref={top} className="scroll-mt-28">
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          // Submitting through a transition keeps what the person typed if the server asks for a fix.
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => action(data));
        }}
      >
        {state?.error ? (
          <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">
            {state.error}
          </p>
        ) : null}
        <input type="hidden" name="job" value={jobId || ""} />
        <input type="hidden" name="started" value={started || ""} />
        {/* Honeypot: hidden from people, filled by bots. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-mono text-xs uppercase tracking-[0.16em] text-cyan">01 · About you</legend>
          <Field label="Full name" name="name" error={errors.name}>
            <input id="apply-name" name="name" required autoComplete="name" className={control} {...describe("name")} />
          </Field>
          <Field label="Email" name="email" error={errors.email}>
            <input id="apply-email" name="email" type="email" required autoComplete="email" className={control} {...describe("email")} />
          </Field>
          <Field label="Phone / WhatsApp" name="phone" error={errors.phone}>
            <input id="apply-phone" name="phone" type="tel" required autoComplete="tel" placeholder="03xx xxxxxxx" className={control} {...describe("phone")} />
          </Field>
          <Field label="City" name="city" optional>
            <input id="apply-city" name="city" autoComplete="address-level2" placeholder="Islamabad" className={control} />
          </Field>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-mono text-xs uppercase tracking-[0.16em] text-cyan">02 · Experience</legend>
          <Field label="Current or last job title" name="current_title" optional>
            <input id="apply-current_title" name="current_title" autoComplete="organization-title" className={control} />
          </Field>
          <Field label="Years of experience" name="experience" optional>
            <select id="apply-experience" name="experience" className={control} defaultValue="">
              <option value="">Choose</option>
              <option>Student / fresh graduate</option>
              <option>Less than 1 year</option>
              <option>1–2 years</option>
              <option>3–5 years</option>
              <option>6–9 years</option>
              <option>10+ years</option>
            </select>
          </Field>
          <Field label="LinkedIn" name="linkedin" error={errors.linkedin} optional>
            <input id="apply-linkedin" name="linkedin" inputMode="url" placeholder="linkedin.com/in/…" className={control} {...describe("linkedin")} />
          </Field>
          <Field label="Portfolio, GitHub or website" name="portfolio" error={errors.portfolio} optional>
            <input id="apply-portfolio" name="portfolio" inputMode="url" placeholder="github.com/…" className={control} {...describe("portfolio")} />
          </Field>
          <Field label="Expected salary" name="expected_salary" optional>
            <input id="apply-expected_salary" name="expected_salary" placeholder="e.g. PKR 180,000 / month" className={control} />
          </Field>
          <Field label="Notice period / earliest start" name="notice" optional>
            <input id="apply-notice" name="notice" placeholder="e.g. 2 weeks" className={control} />
          </Field>
        </fieldset>

        <fieldset>
          <legend className="mb-3 font-mono text-xs uppercase tracking-[0.16em] text-cyan">03 · CV</legend>
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              pick(event.dataTransfer.files?.[0]);
            }}
            className={`relative rounded-2xl border-2 border-dashed p-5 transition ${
              errors.cv ? "border-red-400/60 bg-red-500/5" : dragging ? "border-cyan bg-cyan/10" : file ? "border-moss/50 bg-moss/5" : "border-ink/15 hover:border-cyan/50 hover:bg-white/40"
            }`}
          >
            <input
              ref={fileInput}
              id="apply-cv"
              name="cv"
              type="file"
              accept={CV_ACCEPT}
              required
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(event) => pick(event.target.files?.[0])}
              {...describe("cv")}
            />
            {file ? (
              <div className="flex items-center gap-4">
                <span className="grid h-12 w-10 shrink-0 place-items-center rounded-md bg-lime text-[10px] font-bold uppercase">
                  {file.name.split(".").pop()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{file.name}</span>
                  <span className="block text-xs text-ink/50">{formatBytes(file.size)} · ready to send</span>
                </span>
                <button type="button" onClick={clearFile} className="relative z-10 rounded-full border border-ink/15 px-3 py-1.5 text-xs hover:bg-ink/5">
                  Change
                </button>
              </div>
            ) : (
              <div className="pointer-events-none flex flex-col items-center py-4 text-center">
                <svg viewBox="0 0 24 24" className="h-8 w-8 text-cyan" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M12 15V4m0 0l-4 4m4-4l4 4M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="mt-3 text-sm font-medium">Drop your CV here, or click to choose</span>
                <span className="mt-1 text-xs text-ink/50">PDF or Word · up to 4 MB</span>
              </div>
            )}
          </div>
          {errors.cv ? (
            <p id="apply-cv-error" className="mt-1.5 text-xs text-red-400">
              {errors.cv}
            </p>
          ) : null}
        </fieldset>

        <Field label="Why you, in a few lines" name="note" optional>
          <textarea
            id="apply-note"
            name="note"
            rows={5}
            maxLength={4000}
            placeholder="Something you built or shipped that you are proud of, and what you want to work on next."
            className={control}
          />
        </Field>

        <Field label="Where did you hear about this role?" name="source" optional>
          <select id="apply-source" name="source" className={control} defaultValue="">
            <option value="">Choose</option>
            {SOURCES.map((source) => (
              <option key={source}>{source}</option>
            ))}
          </select>
        </Field>

        <label className="flex items-start gap-3 text-sm text-ink/70">
          <input name="consent" type="checkbox" required className="mt-1 h-4 w-4 shrink-0 accent-[#c8f04a]" {...describe("consent")} />
          <span>
            I agree that UX4U may store my CV and details for up to 12 months to consider me for this and similar roles, as set out in the{" "}
            <Link href="/privacy" className="underline">
              Privacy Policy
            </Link>
            . I can ask for them to be deleted at any time by writing to {COMPANY_EMAIL}.
            {errors.consent ? (
              <span id="apply-consent-error" className="mt-1 block text-xs text-red-400">
                {errors.consent}
              </span>
            ) : null}
          </span>
        </label>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3.5 text-sm font-semibold text-ink shadow-[0_0_30px_-8px_rgba(200,240,74,0.8)] transition hover:brightness-105 disabled:opacity-60"
        >
          {pending ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
              Sending your application…
            </>
          ) : (
            <>Submit application →</>
          )}
        </button>
      </form>
    </div>
  );
}
