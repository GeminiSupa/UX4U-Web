import Link from "next/link";
import { BulkBar, Pick, SelectAll } from "@/components/BulkBar";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { bulkApplicants } from "@/lib/bulk-actions";
import { applicationCounts, getAllJobs, getApplications } from "@/lib/careers";
import { APPLICATION_STATUSES, applicationStatus, dateLabel } from "@/lib/careers-shared";
import { toldAbout } from "@/lib/crm-shared";
import { deskTime } from "@/lib/time";

export const dynamic = "force-dynamic";
// Emailing a selection sends one email after the other.
export const maxDuration = 60;

const LIST = "bulk-applicants";

function Stars({ value }: { value: number }) {
  if (!value) return <span className="text-ink/25">—</span>;
  return (
    <span className="text-amber-600" aria-label={`${value} of 5`}>
      {"★".repeat(value)}
      <span className="text-ink/15">{"★".repeat(5 - value)}</span>
    </span>
  );
}

export default async function ApplicantsPage({
  searchParams
}: {
  searchParams: Promise<{ job?: string; status?: string; q?: string; told?: string; deleted?: string }>;
}) {
  const canEdit = can(await requireArea("applicants", "view"), "applicants", "edit");
  const query = await searchParams;
  const [jobs, counts, found] = await Promise.all([
    getAllJobs(),
    applicationCounts(),
    getApplications({ jobId: query.job, status: query.status, q: query.q })
  ]);
  const untold = query.told === "no";
  const rows = untold ? found.filter((item) => toldAbout(item) === false) : found;
  const jobName = query.job === "general" ? "General applications" : jobs.find((job) => job.id === query.job)?.title;
  const link = (patch: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const next = { job: query.job, status: query.status, q: query.q, told: query.told, ...patch };
    Object.entries(next).forEach(([key, value]) => value && params.set(key, value));
    const text = params.toString();
    return `/dashboard/careers/applicants${text ? `?${text}` : ""}`;
  };

  return (
    <div className="max-w-6xl">
      <Link href="/dashboard/careers" className="text-sm text-ink/60 hover:text-ink">← Careers</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl">Applicants</h1>
          <p className="mt-2 text-sm text-ink/65">{jobName ? `For ${jobName}.` : "Everyone who applied, newest first."}</p>
        </div>
      </div>
      {query.deleted ? <p className="mt-4 rounded-lg bg-moss/10 px-4 py-2 text-sm text-moss">Application and CV deleted.</p> : null}

      <form className="mt-6 flex flex-wrap gap-2" action="/dashboard/careers/applicants">
        {query.status ? <input type="hidden" name="status" value={query.status} /> : null}
        <select name="job" defaultValue={query.job || ""} className="rounded-full border border-ink/15 bg-white px-3 py-2 text-sm">
          <option value="">All jobs</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.title} ({counts.byJob[job.id] || 0})
            </option>
          ))}
          <option value="general">General applications ({counts.byJob.general || 0})</option>
        </select>
        <input
          name="q"
          defaultValue={query.q || ""}
          placeholder="Search name, email, title, city"
          className="min-w-[14rem] flex-1 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm"
        />
        <button type="submit" className="rounded-full bg-ink px-4 py-2 text-sm text-paper">Filter</button>
        {query.job || query.q || query.status || untold ? (
          <Link href="/dashboard/careers/applicants" className="rounded-full px-3 py-2 text-sm text-ink/60">Clear</Link>
        ) : null}
      </form>

      <nav className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Stage">
        <Link href={link({ status: undefined, told: undefined })} className={`rounded-full px-3 py-1 ${!query.status && !untold ? "bg-ink text-paper" : "border border-ink/15"}`}>
          All {counts.total}
        </Link>
        {APPLICATION_STATUSES.map((status) => (
          <Link
            key={status.id}
            href={link({ status: status.id })}
            className={`rounded-full px-3 py-1 ${query.status === status.id ? "bg-ink text-paper" : "border border-ink/15"}`}
          >
            {status.label} {counts.byStatus[status.id] || 0}
          </Link>
        ))}
        <Link href={link({ told: untold ? undefined : "no" })} className={`rounded-full px-3 py-1 ${untold ? "bg-ink text-paper" : "border border-ink/15"}`}>Not told yet</Link>
      </nav>

      {canEdit && rows.length ? <div className="mt-3 pl-4"><SelectAll list={LIST} /></div> : null}
      <div className="mt-1 overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="stack w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.12em] text-ink/45">
            <tr>
              <th className="px-4 py-3 font-medium">Applicant</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Experience</th>
              <th className="px-4 py-3 font-medium">Stage</th>
              <th className="px-4 py-3 font-medium">Rating</th>
              <th className="px-4 py-3 font-medium">Applied</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => {
              const stage = applicationStatus(item.status);
              return (
                <tr key={item.id} className={`border-b border-ink/5 align-top ${item.status === "new" ? "bg-cyan/[0.04]" : ""}`}>
                  <td className="px-4 py-3">
                    <div className="flex gap-3">
                      {canEdit ? <Pick list={LIST} value={item.id} label={item.name} /> : null}
                      <div className="min-w-0">
                        <Link href={`/dashboard/careers/applicants/${item.id}`} className="font-medium hover:underline">
                          {item.name}
                        </Link>
                        <span className="block break-words text-xs text-ink/50">
                          {item.email}
                          {item.city ? ` · ${item.city}` : ""}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Role" className="px-4 py-3 text-ink/75">{item.jobTitle}</td>
                  <td data-label="Experience" className="px-4 py-3 text-xs text-ink/60">
                    {item.currentTitle || "—"}
                    {item.experienceYears ? <span className="block">{item.experienceYears}</span> : null}
                  </td>
                  <td data-label="Stage" className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs ${stage.tone}`}>{stage.label}</span>
                    {toldAbout(item) === false ? <span className="mt-1 block text-xs text-amber-900">Not told yet</span> : null}
                    {item.status === "interview" && item.interviewAt ? <span className="mt-1 block text-xs text-ink/65">{deskTime(item.interviewAt)}</span> : null}
                  </td>
                  <td data-label="Rating" className="px-4 py-3 text-sm"><Stars value={item.rating} /></td>
                  <td data-label="Applied" className="px-4 py-3 text-xs text-ink/55">{dateLabel(item.createdAt)}</td>
                </tr>
              );
            })}
            {!rows.length ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink/50">No applicants match.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {canEdit ? (
        <BulkBar
          list={LIST}
          one="applicant"
          many="applicants"
          action={bulkApplicants}
          fields={[{ name: "status", label: "Stage", options: APPLICATION_STATUSES.map((status) => ({ value: status.id, label: status.label })) }]}
          buttons={[
            { do: "tell", label: "Email their stage", ask: "Email {n} about the stage they are in now? Everyone gets the ready-made email for their stage. People who already know are left out." },
            { do: "rejected", label: "Not a fit", ask: "Move {n} to Not a fit? They are not emailed." },
            { do: "delete", label: "Delete", danger: true, ask: "Delete {n} with their CVs and emails? This cannot be undone." }
          ]}
        />
      ) : null}
    </div>
  );
}
