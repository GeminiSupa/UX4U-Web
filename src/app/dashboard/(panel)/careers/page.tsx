import Link from "next/link";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { deleteJob } from "@/lib/careers-actions";
import { applicationCounts, careersReady, getAllJobs, getApplications } from "@/lib/careers";
import { APPLICATION_STATUSES, applicationStatus, dateLabel, employmentLabel, isAccepting, workModeLabel } from "@/lib/careers-shared";
import { ViewOnly } from "@/components/ViewOnly";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";

export const dynamic = "force-dynamic";

function jobState(job: { status: string; closesAt: string | null }) {
  if (job.status === "draft") return { label: "Draft", tone: "bg-ink/5 text-ink/70" };
  if (job.status === "closed") return { label: "Closed", tone: "bg-amber-50 text-amber-900" };
  if (!isAccepting(job as never)) return { label: "Expired", tone: "bg-amber-50 text-amber-900" };
  return { label: "Open", tone: "bg-moss/10 text-moss" };
}

export default async function CareersDeskPage({ searchParams }: { searchParams: Promise<{ deleted?: string; error?: string }> }) {
  const user = await requireArea("careers", "view");
  const canEdit = can(user, "careers", "edit");
  const seesApplicants = can(user, "applicants", "view");
  const query = await searchParams;
  const ready = await careersReady();
  const [jobs, counts, recent] = await Promise.all([getAllJobs(), applicationCounts(), seesApplicants ? getApplications({}, 6) : []]);
  const open = jobs.filter((job) => job.status === "open" && isAccepting(job)).length;
  const fresh = counts.byStatus.new || 0;
  const inPlay = ["shortlisted", "interview", "offer"].reduce((sum, id) => sum + (counts.byStatus[id] || 0), 0);

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl">Careers</h1>
          <p className="mt-2 text-sm text-ink/65">Post jobs on the public careers page and review the CVs that come in.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/careers" target="_blank" rel="noreferrer" className="rounded-full border border-ink/15 px-5 py-3 text-sm">View careers page</a>
          {canEdit ? <Link href="/dashboard/careers/jobs/new" className="rounded-full bg-ink px-5 py-3 text-sm text-paper">+ Post a job</Link> : null}
        </div>
      </div>
      <ViewOnly show={!canEdit} />
      {!ready ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Careers is not switched on yet. Run <code>supabase/careers.sql</code> in the Supabase SQL editor (after <code>storage.sql</code>), then reload this page.
        </p>
      ) : null}
      {query.deleted ? <p className="mt-4 rounded-lg bg-moss/10 px-4 py-2 text-sm text-moss">Job deleted. Its applications are kept under &ldquo;Applicants&rdquo;.</p> : null}
      {query.error ? <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800">Could not complete that change.</p> : null}

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Open jobs", open, "/careers"],
          ["New applicants", fresh, "/dashboard/careers/applicants?status=new"],
          ["Shortlist → offer", inPlay, "/dashboard/careers/applicants?status=shortlisted"],
          ["All applicants", counts.total, "/dashboard/careers/applicants"]
        ].slice(0, seesApplicants ? 4 : 1).map(([label, value, href]) => (
          <Link key={String(label)} href={String(href)} className="rounded-xl border border-ink/10 bg-white p-4 hover:border-ink/25">
            <dt className="text-xs text-ink/60">{label}</dt>
            <dd className="mt-1 font-serif text-2xl">{value}</dd>
          </Link>
        ))}
      </dl>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-medium">Jobs</h2>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="stack w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.12em] text-ink/45">
            <tr>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Applicants</th>
              <th className="px-4 py-3 font-medium">Closes</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const state = jobState(job);
              const total = counts.byJob[job.id] || 0;
              return (
                <tr key={job.id} className="border-b border-ink/5 align-top">
                  <td className="px-4 py-3">
                    {canEdit ? (
                      <Link href={`/dashboard/careers/jobs/${job.id}`} className="font-medium hover:underline">{job.title}</Link>
                    ) : (
                      <span className="font-medium">{job.title}</span>
                    )}
                    {job.featured ? <span className="ml-2 rounded-full bg-lime/60 px-2 py-0.5 text-[10px] uppercase">Featured</span> : null}
                    <span className="block text-xs text-ink/50">
                      {[job.department, job.location, workModeLabel(job.workMode), employmentLabel(job.employmentType)].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td data-label="Status" className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs ${state.tone}`}>{state.label}</span></td>
                  <td data-label="Applicants" className="px-4 py-3">
                    {seesApplicants ? <Link href={`/dashboard/careers/applicants?job=${job.id}`} className="text-moss hover:underline">{total}</Link> : total}
                  </td>
                  <td data-label="Closes" className="px-4 py-3 text-xs text-ink/55">{dateLabel(job.closesAt) || "—"}</td>
                  <td data-label="Updated" className="px-4 py-3 text-xs text-ink/55">{dateLabel(job.updatedAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                    {job.status !== "draft" ? <a href={`/careers/${job.slug}`} target="_blank" rel="noreferrer" className="mr-3 text-moss">View</a> : null}
                    {canEdit ? (
                      <form action={deleteJob} className="inline">
                        <input type="hidden" name="id" value={job.id} />
                        <ConfirmSubmit label="Delete" question={`Delete "${job.title}"? Its applications are kept.`} className="text-red-800" />
                      </form>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            {!jobs.length ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink/50">
                  No jobs yet.{canEdit ? <> <Link href="/dashboard/careers/jobs/new" className="text-moss underline">Post the first one</Link>.</> : null}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {seesApplicants ? (
        <>
      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-medium">Latest applicants</h2>
        <Link href="/dashboard/careers/applicants" className="text-sm text-moss">All applicants →</Link>
      </div>
      <ul className="mt-3 divide-y divide-ink/5 rounded-xl border border-ink/10 bg-white">
        {recent.map((item) => {
          const stage = applicationStatus(item.status);
          return (
            <li key={item.id}>
              <Link href={`/dashboard/careers/applicants/${item.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-ink/[0.02]">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-ink/5 text-sm font-medium">{item.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.name}</span>
                  <span className="block truncate text-xs text-ink/50">{item.jobTitle}{item.currentTitle ? ` · ${item.currentTitle}` : ""}</span>
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${stage.tone}`}>{stage.label}</span>
                <span className="text-xs text-ink/45">{dateLabel(item.createdAt)}</span>
              </Link>
            </li>
          );
        })}
        {!recent.length ? <li className="px-4 py-8 text-center text-sm text-ink/50">No applications yet. They appear here as soon as someone applies.</li> : null}
      </ul>

      <p className="mt-6 text-xs text-ink/45">
        Pipeline: {APPLICATION_STATUSES.map((status) => `${status.label} ${counts.byStatus[status.id] || 0}`).join(" · ")}
      </p>
        </>
      ) : null}
    </div>
  );
}
