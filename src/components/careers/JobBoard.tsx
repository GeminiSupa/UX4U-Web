"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { employmentLabel, salaryLabel, workModeLabel, type Job } from "@/lib/careers-shared";

export type BoardJob = Pick<
  Job,
  | "id"
  | "title"
  | "slug"
  | "department"
  | "location"
  | "workMode"
  | "employmentType"
  | "experience"
  | "summary"
  | "coverUrl"
  | "featured"
  | "salaryMin"
  | "salaryMax"
  | "salaryCurrency"
  | "salaryPeriod"
  | "showSalary"
  | "publishedAt"
  | "closesAt"
>;

function daysAgo(iso: string | null) {
  if (!iso) return "";
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days < 30) return `Posted ${days} days ago`;
  return "";
}

const pill = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-sm transition ${active ? "bg-lime font-medium text-ink" : "border border-ink/15 text-ink/70 hover:border-ink/30 hover:text-ink"}`;

export function JobBoard({ jobs }: { jobs: BoardJob[] }) {
  const [department, setDepartment] = useState("");
  const [mode, setMode] = useState("");
  const [query, setQuery] = useState("");

  const departments = useMemo(() => Array.from(new Set(jobs.map((job) => job.department).filter(Boolean))).sort(), [jobs]);
  const modes = useMemo(() => Array.from(new Set(jobs.map((job) => job.workMode))), [jobs]);
  const shown = jobs.filter((job) => {
    if (department && job.department !== department) return false;
    if (mode && job.workMode !== mode) return false;
    const q = query.trim().toLowerCase();
    if (q && !`${job.title} ${job.department} ${job.location} ${job.summary}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return (
    <div>
      {jobs.length > 3 || departments.length > 1 ? (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by team">
            <button type="button" className={pill(!department)} onClick={() => setDepartment("")} aria-pressed={!department}>
              All teams <span className="opacity-60">{jobs.length}</span>
            </button>
            {departments.map((name) => (
              <button key={name} type="button" className={pill(department === name)} onClick={() => setDepartment(name)} aria-pressed={department === name}>
                {name} <span className="opacity-60">{jobs.filter((job) => job.department === name).length}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {modes.length > 1 ? (
              <select
                value={mode}
                onChange={(event) => setMode(event.target.value)}
                className="rounded-full border border-ink/15 bg-white/50 px-3.5 py-2 text-sm"
                aria-label="Work mode"
              >
                <option value="">Any location type</option>
                {modes.map((id) => (
                  <option key={id} value={id}>
                    {workModeLabel(id)}
                  </option>
                ))}
              </select>
            ) : null}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search roles"
              className="w-full rounded-full border border-ink/15 bg-white/50 px-4 py-2 text-sm lg:w-56"
              aria-label="Search roles"
            />
          </div>
        </div>
      ) : null}

      <ul className="mt-6 grid gap-4">
        {shown.map((job) => {
          const salary = salaryLabel(job);
          const posted = daysAgo(job.publishedAt);
          return (
            <li key={job.id}>
              <Link
                href={`/careers/${job.slug}`}
                className="neo-card group flex flex-col gap-5 p-5 transition hover:-translate-y-0.5 sm:flex-row sm:items-center sm:p-6"
              >
                {job.coverUrl ? (
                  <img src={job.coverUrl} alt="" loading="lazy" className="h-40 w-full shrink-0 rounded-xl object-cover sm:h-24 sm:w-32" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {job.featured ? <span className="rounded-full bg-lime px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">Featured</span> : null}
                    {job.department ? <span className="font-mono text-xs uppercase tracking-[0.14em] text-cyan">{job.department}</span> : null}
                  </div>
                  <h3 className="mt-2 font-serif text-2xl leading-tight transition group-hover:text-lime sm:text-[1.7rem]">{job.title}</h3>
                  {job.summary ? <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-relaxed text-ink/65">{job.summary}</p> : null}
                  <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink/60">
                    <li className="flex items-center gap-1.5">
                      <span aria-hidden="true">◎</span>
                      {job.location}
                    </li>
                    <li>{workModeLabel(job.workMode)}</li>
                    <li>{employmentLabel(job.employmentType)}</li>
                    {job.experience ? <li>{job.experience}</li> : null}
                    {salary ? <li className="text-ink/80">{salary}</li> : null}
                  </ul>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
                  {posted ? <span className="text-xs text-ink/45">{posted}</span> : <span />}
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-4 py-2 text-sm transition group-hover:border-lime group-hover:bg-lime group-hover:text-ink">
                    View role <span aria-hidden="true">→</span>
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {!shown.length ? (
        <p className="mt-6 rounded-2xl border border-dashed border-ink/15 px-5 py-8 text-center text-sm text-ink/60">
          No roles match those filters.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setDepartment("");
              setMode("");
              setQuery("");
            }}
          >
            Clear filters
          </button>
        </p>
      ) : null}
    </div>
  );
}
