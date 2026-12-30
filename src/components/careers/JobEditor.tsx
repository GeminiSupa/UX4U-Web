"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { BlockView } from "@/components/BlockView";
import { BlockListEditor } from "@/components/BlockFields";
import { emptyBlock, slugify, type Block } from "@/lib/blocks";
import { saveJob, uploadJobImage } from "@/lib/careers-actions";
import {
  DEPARTMENTS,
  EMPLOYMENT_TYPES,
  SALARY_PERIODS,
  WORK_MODES,
  employmentLabel,
  jobTemplate,
  salaryLabel,
  workModeLabel,
  type EmploymentType,
  type JobStatus,
  type SalaryPeriod,
  type WorkMode
} from "@/lib/careers-shared";

export type EditorJob = {
  id: string;
  title: string;
  slug: string;
  department: string;
  location: string;
  workMode: WorkMode;
  employmentType: EmploymentType;
  experience: string;
  salaryMin: string;
  salaryMax: string;
  salaryCurrency: string;
  salaryPeriod: SalaryPeriod;
  showSalary: boolean;
  summary: string;
  coverUrl: string;
  blocks: Block[];
  status: JobStatus;
  featured: boolean;
  closesAt: string;
};

const input = "w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-moss focus:ring-2 focus:ring-moss/15";
const ghost = "rounded-full border border-ink/15 px-3 py-1.5 text-xs hover:bg-ink/5 disabled:opacity-40";
const label = "block text-xs text-ink/60";

const STATUS_CHIP: Record<JobStatus, string> = {
  draft: "bg-ink/5 text-ink/70",
  open: "bg-moss/10 text-moss",
  closed: "bg-amber-50 text-amber-900"
};

export function JobEditor({ initial, applicants, seesApplicants }: { initial: EditorJob; applicants: number; seesApplicants: boolean }) {
  const [job, setJob] = useState<EditorJob>(initial);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const slugTouched = useRef(Boolean(initial.slug));

  const update = useCallback((patch: Partial<EditorJob>) => {
    setJob((current) => {
      const next = { ...current, ...patch };
      if (patch.title !== undefined && !slugTouched.current) next.slug = slugify(patch.title);
      return next;
    });
    setDirty(true);
  }, []);

  const save = useCallback(
    (mode: "save" | "publish" | "close" | "draft") => {
      setMessage(null);
      startTransition(async () => {
        let result: Awaited<ReturnType<typeof saveJob>>;
        try {
          // The closing date runs to the end of that day in Pakistan time.
          result = await saveJob(JSON.stringify({ ...job, closesAt: job.closesAt ? `${job.closesAt}T23:59:59+05:00` : "", mode }));
        } catch {
          setMessage({ tone: "error", text: "Could not reach the server. Your changes are still here; try again." });
          return;
        }
        if (!result.ok) {
          setMessage({ tone: "error", text: result.error || "Could not save." });
          return;
        }
        setJob((current) => ({ ...current, id: result.id || current.id, slug: result.slug || current.slug, status: result.status || current.status }));
        setDirty(false);
        const words = { save: "Saved", publish: "Published", close: "Closed", draft: "Moved to draft" }[mode];
        setMessage({ tone: "ok", text: `${words} at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
        if (!initial.id && result.id) window.history.replaceState(null, "", `/dashboard/careers/jobs/${result.id}`);
      });
    },
    [job, initial.id]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save("save");
      }
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, dirty]);

  async function upload(file: File | undefined, done: (url: string) => void) {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    setUploading(true);
    const result = await uploadJobImage(form).catch(() => ({ url: "", error: "Upload failed. Try again." }));
    setUploading(false);
    if (result.url) done(result.url);
    else setMessage({ tone: "error", text: result.error || "Upload failed." });
  }

  const salaryPreview = salaryLabel({
    salaryMin: Number(job.salaryMin) || null,
    salaryMax: Number(job.salaryMax) || null,
    salaryCurrency: job.salaryCurrency,
    salaryPeriod: job.salaryPeriod,
    showSalary: true
  });
  const checks = [
    { ok: Boolean(job.title.trim()), text: "Clear job title" },
    { ok: job.summary.trim().length >= 60, text: "Summary of 60+ characters (shown on the list and in Google)" },
    { ok: job.blocks.filter((block) => block.type === "heading").length >= 3, text: "At least three sections (role, requirements, offer)" },
    { ok: Boolean(job.department), text: "Team chosen" },
    { ok: job.showSalary && Boolean(salaryPreview), text: "Salary shown (roles with pay get far more applicants)" },
    { ok: Boolean(job.coverUrl), text: "Cover image (used when the job is shared)" }
  ];

  return (
    <div>
      <div className="sticky top-[var(--desk-bar)] z-20 -mx-4 mb-6 flex flex-wrap items-center gap-3 border-b border-ink/10 bg-[#f6f4ef]/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5 lg:top-0 lg:-mx-6 lg:px-6">
        <Link href="/dashboard/careers" className="text-sm text-ink/60 hover:text-ink">← Careers</Link>
        <span className={`rounded-full px-2.5 py-1 text-xs ${STATUS_CHIP[job.status]}`}>{{ draft: "Draft", open: "Open", closed: "Closed" }[job.status]}</span>
        <span className="text-xs text-ink/50" aria-live="polite">{pending ? "Saving…" : dirty ? "Unsaved changes" : message?.tone === "ok" ? message.text : ""}</span>
        <span className="flex-1" />
        {job.id && seesApplicants ? (
          <Link href={`/dashboard/careers/applicants?job=${job.id}`} className={ghost}>
            {applicants} applicant{applicants === 1 ? "" : "s"}
          </Link>
        ) : null}
        <button type="button" className={ghost} onClick={() => setPreview((value) => !value)}>{preview ? "Edit" : "Preview"}</button>
        {job.status !== "draft" && job.id ? (
          <a className={ghost} href={`/careers/${job.slug}`} target="_blank" rel="noreferrer">View live</a>
        ) : null}
        <button type="button" className={ghost} disabled={pending} onClick={() => save("save")} title="Ctrl/Cmd + S">Save</button>
        {job.status === "open" ? (
          <button type="button" className={ghost} disabled={pending} onClick={() => save("close")}>Close applications</button>
        ) : null}
        {job.status !== "draft" ? (
          <button type="button" className={ghost} disabled={pending} onClick={() => save("draft")}>Unpublish</button>
        ) : null}
        <button type="button" className="rounded-full bg-ink px-4 py-2 text-sm text-paper disabled:opacity-50" disabled={pending} onClick={() => save("publish")}>
          {job.status === "open" ? "Update live job" : job.status === "closed" ? "Reopen" : "Publish job"}
        </button>
      </div>

      {message?.tone === "error" ? <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800" role="alert">{message.text}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          {preview ? (
            <article className="slab mx-auto max-w-3xl rounded-2xl p-6 sm:p-10">
              {job.coverUrl ? <img src={job.coverUrl} alt="" className="mb-8 w-full rounded-xl" /> : null}
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-cyan">{job.department}</p>
              <h1 className="mt-2 font-serif text-4xl sm:text-5xl">{job.title || "Untitled role"}</h1>
              <p className="mt-3 text-sm text-ink/60">
                {[job.location, workModeLabel(job.workMode), employmentLabel(job.employmentType), job.showSalary ? salaryPreview : ""].filter(Boolean).join(" · ")}
              </p>
              {job.summary ? <p className="mt-6 text-lg text-ink/70">{job.summary}</p> : null}
              <div className="mt-10"><BlockView blocks={job.blocks} /></div>
            </article>
          ) : (
            <div className="mx-auto max-w-3xl">
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                {job.coverUrl ? (
                  <div className="relative">
                    <img src={job.coverUrl} alt="" className="max-h-72 w-full rounded-xl object-cover" />
                    <button type="button" className="absolute right-2 top-2 rounded-full bg-white/90 px-3 py-1 text-xs" onClick={() => update({ coverUrl: "" })}>Remove cover</button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-ink/20 px-4 py-6 text-sm text-ink/55 hover:bg-ink/[0.02]">
                    {uploading ? "Uploading…" : "+ Add a cover image: team photo, office or a visual for the role (max 5 MB)"}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => upload(event.target.files?.[0], (url) => update({ coverUrl: url }))} />
                  </label>
                )}
                <textarea
                  value={job.title}
                  onChange={(event) => update({ title: event.target.value })}
                  placeholder="Job title, e.g. Senior Computer Vision Engineer"
                  rows={1}
                  className="mt-4 w-full resize-none bg-transparent font-serif text-4xl leading-tight outline-none [field-sizing:content]"
                  aria-label="Job title"
                />
                <textarea
                  value={job.summary}
                  onChange={(event) => update({ summary: event.target.value })}
                  placeholder="One or two sentences: what this person will do and why it matters. Shown on the careers list and in search results."
                  rows={2}
                  maxLength={400}
                  className="mt-2 w-full resize-none bg-transparent text-lg text-ink/70 outline-none [field-sizing:content]"
                  aria-label="Summary"
                />
              </div>

              {job.blocks.length <= 1 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-moss/20 bg-moss/5 px-4 py-3 text-sm">
                  <span>Start from the standard job layout: about the role, duties, requirements, what we offer, hiring steps.</span>
                  <button type="button" className="rounded-full bg-ink px-4 py-1.5 text-xs text-paper" onClick={() => update({ blocks: jobTemplate() })}>
                    Use template
                  </button>
                </div>
              ) : null}

              <div className="mt-4">
                <BlockListEditor blocks={job.blocks} onChange={(blocks) => update({ blocks })} upload={upload} uploading={uploading} newBlock={emptyBlock} />
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <section className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4">
            <h2 className="text-sm font-medium">Role details</h2>
            <label className={label}>Team
              <input className={`${input} mt-1`} list="departments" value={job.department} onChange={(event) => update({ department: event.target.value })} placeholder="e.g. Engineering" />
              <datalist id="departments">
                {DEPARTMENTS.map((name) => <option key={name} value={name} />)}
              </datalist>
            </label>
            <label className={label}>Location
              <input className={`${input} mt-1`} value={job.location} onChange={(event) => update({ location: event.target.value })} placeholder="Islamabad, Pakistan" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>Work mode
                <select className={`${input} mt-1`} value={job.workMode} onChange={(event) => update({ workMode: event.target.value as WorkMode })}>
                  {WORK_MODES.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}</option>)}
                </select>
              </label>
              <label className={label}>Type
                <select className={`${input} mt-1`} value={job.employmentType} onChange={(event) => update({ employmentType: event.target.value as EmploymentType })}>
                  {EMPLOYMENT_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
                </select>
              </label>
            </div>
            <label className={label}>Experience
              <input className={`${input} mt-1`} value={job.experience} onChange={(event) => update({ experience: event.target.value })} placeholder="e.g. 3+ years" />
            </label>
          </section>

          <section className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4">
            <h2 className="text-sm font-medium">Salary</h2>
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>From
                <input className={`${input} mt-1`} inputMode="numeric" value={job.salaryMin} onChange={(event) => update({ salaryMin: event.target.value.replace(/[^\d]/g, "") })} placeholder="150000" />
              </label>
              <label className={label}>To
                <input className={`${input} mt-1`} inputMode="numeric" value={job.salaryMax} onChange={(event) => update({ salaryMax: event.target.value.replace(/[^\d]/g, "") })} placeholder="220000" />
              </label>
              <label className={label}>Currency
                <select className={`${input} mt-1`} value={job.salaryCurrency} onChange={(event) => update({ salaryCurrency: event.target.value })}>
                  {["PKR", "USD", "AED", "GBP", "EUR"].map((code) => <option key={code}>{code}</option>)}
                </select>
              </label>
              <label className={label}>Per
                <select className={`${input} mt-1`} value={job.salaryPeriod} onChange={(event) => update({ salaryPeriod: event.target.value as SalaryPeriod })}>
                  {SALARY_PERIODS.map((period) => <option key={period.id} value={period.id}>{period.label.replace("per ", "")}</option>)}
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={job.showSalary} onChange={(event) => update({ showSalary: event.target.checked })} />
              Show salary on the job post
            </label>
            {salaryPreview ? <p className="text-xs text-ink/50">Shows as: {salaryPreview}</p> : null}
          </section>

          <section className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4">
            <h2 className="text-sm font-medium">Publishing</h2>
            <label className={label}>Stop taking applications on (optional)
              <input type="date" className={`${input} mt-1`} value={job.closesAt} onChange={(event) => update({ closesAt: event.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={job.featured} onChange={(event) => update({ featured: event.target.checked })} />
              Feature at the top of the careers page
            </label>
            <label className={label}>Web address
              <div className="mt-1 flex items-center gap-1 text-sm">
                <span className="text-ink/40">/careers/</span>
                <input
                  className={input}
                  value={job.slug}
                  onChange={(event) => {
                    slugTouched.current = true;
                    update({ slug: slugify(event.target.value) });
                  }}
                />
              </div>
            </label>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-4">
            <h2 className="text-sm font-medium">Job post checklist</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {checks.map((check) => (
                <li key={check.text} className="flex gap-2">
                  <span aria-hidden className={check.ok ? "text-moss" : "text-amber-700"}>{check.ok ? "✓" : "○"}</span>
                  <span className={check.ok ? "text-ink/55" : ""}>{check.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink/50">Open jobs are listed for Google for Jobs automatically.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
