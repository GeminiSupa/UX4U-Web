import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { cvLink, getApplication, getApplications, getJobById } from "@/lib/careers";
import { deleteApplication, updateApplication } from "@/lib/careers-actions";
import { APPLICATION_STATUSES, applicationStatus, dateLabel, employmentLabel, formatBytes, workModeLabel } from "@/lib/careers-shared";
import { hrTemplates } from "@/lib/hr-templates";
import { COMPANY_NAME } from "@/lib/site";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { emailStatus } from "@/lib/email";
import { inboxReady, sentEmails } from "@/lib/inbox";
import { mailboxConfigured } from "@/lib/mailbox";
import { CheckMail } from "@/components/CheckMail";
import { ReplyBox } from "@/components/ReplyBox";
import { SentEmails } from "@/components/SentEmails";
import { SubmitButton } from "@/components/SubmitButton";

export const dynamic = "force-dynamic";
// Leaves room for a slow mail server.
export const maxDuration = 60;

export default async function ApplicantPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireArea("careers", "view");
  const canEdit = can(user, "careers", "edit");
  const { id } = await params;
  const query = await searchParams;
  const item = await getApplication(id);
  if (!item) notFound();
  const [viewUrl, downloadUrl, job, history, emails, ready] = await Promise.all([
    cvLink(item.cvPath),
    cvLink(item.cvPath, item.cvName || "cv"),
    item.jobId ? getJobById(item.jobId) : Promise.resolve(null),
    getApplications({ q: item.email }, 10),
    sentEmails("application", item.id),
    inboxReady()
  ]);
  const others = history.filter((other) => other.id !== item.id && other.email === item.email);
  const mail = emailStatus();
  const stage = applicationStatus(item.status);
  const first = item.name.split(" ")[0];
  const role = item.jobTitle === "General application" ? `a role at ${COMPANY_NAME}` : `the ${item.jobTitle} role`;
  const templates = hrTemplates(item, job ? { employment: employmentLabel(job.employmentType), mode: workModeLabel(job.workMode), location: job.location } : null);
  const forStage = templates.find((template) => template.stage === item.status);
  // Everyone gets "Application received" automatically, and nobody should get the same stage email twice.
  const stageMailed = item.status === "new" || emails.some((email) => email.direction === "out" && email.status === "sent" && email.subject === forStage?.subject);
  const suggested = forStage && !stageMailed ? forStage.label : "Blank";
  const whatsapp = item.phone.replace(/\D/g, "").replace(/^0/, "92");
  const isPdf = item.cvType === "application/pdf";
  const facts: [string, string][] = [
    ["Applied", dateLabel(item.createdAt)],
    ["Current title", item.currentTitle],
    ["Experience", item.experienceYears],
    ["City", item.city],
    ["Expected salary", item.expectedSalary],
    ["Notice period", item.noticePeriod],
    ["Heard via", item.source]
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <div className="max-w-6xl">
      <Link href="/dashboard/careers/applicants" className="text-sm text-ink/60 hover:text-ink">← Applicants</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-2xl">{item.name}</h1>
            <span className={`rounded-full px-2.5 py-1 text-xs ${stage.tone}`}>{stage.label}</span>
          </div>
          <p className="mt-2 text-sm text-ink/65">
            Applied for{" "}
            {job ? (
              <Link href={`/dashboard/careers/jobs/${job.id}`} className="text-moss hover:underline">{item.jobTitle}</Link>
            ) : (
              item.jobTitle
            )}{" "}
            on {dateLabel(item.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {canEdit ? <a className="rounded-full bg-ink px-4 py-1.5 text-paper" href="#reply">Email</a> : <a className="rounded-full bg-ink px-4 py-1.5 text-paper" href={`mailto:${item.email}`}>Email</a>}
          {whatsapp.length >= 10 ? (
            <a className="rounded-full bg-moss px-4 py-1.5 text-white" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hi ${first}, this is ${COMPANY_NAME} about your application for ${role}.`)}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          ) : null}
          {item.phone ? <a className="rounded-full border border-ink/15 px-4 py-1.5" href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}>Call</a> : null}
        </div>
      </div>

      {query.saved ? (
        <p className="mt-4 rounded-lg bg-moss/10 px-4 py-2 text-sm text-moss">
          {query.saved !== "stage" ? "Saved." : suggested === "Blank" ? `Moved to ${stage.label}.` : (
            <>Moved to {stage.label}. {first} has not been told yet. <a href="#reply" className="font-medium underline">Review and send the email</a></>
          )}
        </p>
      ) : null}
      {query.error ? <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800">Could not save that change. Try again.</p> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-ink/10 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.cvName || "CV"}</p>
                <p className="text-xs text-ink/50">{formatBytes(item.cvSize)} · private link valid for 10 minutes</p>
              </div>
              <div className="flex gap-2 text-sm">
                {viewUrl ? <a href={viewUrl} target="_blank" rel="noreferrer" className="rounded-full border border-ink/15 px-4 py-1.5">Open</a> : null}
                {downloadUrl ? <a href={downloadUrl} className="rounded-full bg-ink px-4 py-1.5 text-paper">Download</a> : null}
              </div>
            </div>
            {viewUrl && isPdf ? (
              <iframe src={`${viewUrl}#view=FitH`} title={`CV of ${item.name}`} className="h-[78vh] w-full rounded-b-2xl" />
            ) : (
              <p className="px-4 py-10 text-center text-sm text-ink/55">
                {viewUrl ? "Word documents cannot be previewed here. Download the file to read it." : "The CV file could not be found."}
              </p>
            )}
          </section>

          {item.coverNote ? (
            <section className="rounded-2xl border border-ink/10 bg-white p-5">
              <h2 className="text-xs uppercase tracking-[0.12em] text-ink/45">Note from {first}</h2>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed text-ink/85">{item.coverNote}</p>
            </section>
          ) : null}

          {ready && mailboxConfigured() ? <CheckMail /> : null}
          <SentEmails emails={emails} />
          {canEdit ? (
            <ReplyBox
              kind="application"
              refId={item.id}
              to={item.email}
              from={mail.from}
              connected={mail.connected}
              branded
              templates={templates}
              suggested={suggested}
            />
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <section className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
            <h2 className="text-xs uppercase tracking-[0.12em] text-ink/45">Contact</h2>
            <p className="mt-2"><a href={`mailto:${item.email}`} className="text-moss">{item.email}</a></p>
            {item.phone ? <p className="mt-1">{item.phone}</p> : null}
            {item.linkedinUrl ? <p className="mt-1 truncate"><a href={item.linkedinUrl} target="_blank" rel="noreferrer noopener" className="text-moss">LinkedIn ↗</a></p> : null}
            {item.portfolioUrl ? <p className="mt-1 truncate"><a href={item.portfolioUrl} target="_blank" rel="noreferrer noopener" className="text-moss">{item.portfolioUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗</a></p> : null}
            <dl className="mt-4 space-y-2 border-t border-ink/10 pt-3">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-ink/50">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {canEdit ? (
            <>
              <section className="rounded-2xl border border-ink/10 bg-white p-4">
                <h2 className="text-xs uppercase tracking-[0.12em] text-ink/45">Stage</h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {APPLICATION_STATUSES.map((status) => (
                    <form key={status.id} action={updateApplication}>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="status" value={status.id} />
                      <button
                        type="submit"
                        className={`rounded-full px-3 py-1 text-xs ${item.status === status.id ? "bg-ink text-paper" : "border border-ink/15 hover:bg-ink/5"}`}
                        aria-pressed={item.status === status.id}
                      >
                        {status.label}
                      </button>
                    </form>
                  ))}
                </div>
                <p className="mt-2 text-xs text-ink/55">Changing the stage does not email {first}. It gets the matching email ready for you to send.</p>
                <h2 className="mt-5 text-xs uppercase tracking-[0.12em] text-ink/45">Rating</h2>
                <div className="mt-2 flex gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <form key={value} action={updateApplication}>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="rating" value={value === item.rating ? 0 : value} />
                      <button type="submit" className={`text-2xl leading-none ${value <= item.rating ? "text-amber-500" : "text-ink/15 hover:text-amber-300"}`} aria-label={`Rate ${value} of 5`}>
                        ★
                      </button>
                    </form>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-ink/10 bg-white p-4">
                <h2 className="text-xs uppercase tracking-[0.12em] text-ink/45">Private notes</h2>
                <form action={updateApplication} className="mt-2 space-y-2">
                  <input type="hidden" name="id" value={item.id} />
                  <textarea
                    name="notes"
                    defaultValue={item.notes}
                    rows={6}
                    placeholder="Interview feedback, test results, next steps. Only the team sees this."
                    className="w-full rounded-lg border border-ink/15 px-3 py-2 text-sm"
                  />
                  <SubmitButton label="Save notes" pendingLabel="Saving" dark />
                </form>
              </section>

              <form action={deleteApplication} className="px-1">
                <input type="hidden" name="id" value={item.id} />
                <ConfirmSubmit
                  label="Delete application and CV"
                  question={`Delete ${item.name}'s application and CV for good? This cannot be undone.`}
                  className="text-sm text-red-800 hover:underline"
                />
              </form>
            </>
          ) : null}

          {others.length ? (
            <section className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
              <h2 className="text-xs uppercase tracking-[0.12em] text-ink/45">Other applications</h2>
              <ul className="mt-2 space-y-1.5">
                {others.map((other) => (
                  <li key={other.id}>
                    <Link href={`/dashboard/careers/applicants/${other.id}`} className="text-moss hover:underline">{other.jobTitle}</Link>
                    <span className="text-xs text-ink/50"> · {dateLabel(other.createdAt)} · {applicationStatus(other.status).label}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
