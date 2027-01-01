import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { applicationEvents, cvLink, getApplication, getApplications, getJobById } from "@/lib/careers";
import { roleOf } from "@/lib/applicants";
import { deleteApplication, markApplicantTold, saveInterview, updateApplication } from "@/lib/careers-actions";
import { APPLICATION_STATUSES, applicationStatus, dateLabel, formatBytes } from "@/lib/careers-shared";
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
import { AddTask } from "@/components/crm/AddTask";
import { Related } from "@/components/crm/Related";
import { crmReady } from "@/lib/crm";
import { toldAbout } from "@/lib/crm-shared";
import { whatsappDigits } from "@/lib/phone-numbers";
import { staffDirectory } from "@/lib/team";
import { deskTime } from "@/lib/time";
import { control } from "@/lib/ui";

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
  const user = await requireArea("applicants", "view");
  const canEdit = can(user, "applicants", "edit");
  const { id } = await params;
  const query = await searchParams;
  const item = await getApplication(id);
  if (!item) notFound();
  const [viewUrl, downloadUrl, job, history, emails, ready, linked, events, people] = await Promise.all([
    cvLink(item.cvPath),
    cvLink(item.cvPath, item.cvName || "cv"),
    item.jobId ? getJobById(item.jobId) : Promise.resolve(null),
    getApplications({ q: item.email }, 10),
    sentEmails("application", item.id),
    inboxReady(),
    crmReady(),
    applicationEvents(item.id),
    canEdit ? staffDirectory().catch(() => []) : []
  ]);
  const others = history.filter((other) => other.id !== item.id && other.email === item.email);
  const mail = emailStatus();
  const stage = applicationStatus(item.status);
  const first = item.name.split(" ")[0];
  const role = item.jobTitle === "General application" ? `a role at ${COMPANY_NAME}` : `the ${item.jobTitle} role`;
  const templates = hrTemplates(item, roleOf(job), item);
  const forStage = templates.find((template) => template.stage === item.status);
  // Everyone gets "Application received" automatically, and nobody should get the same stage email twice.
  const mailed = (subject?: string) => emails.some((email) => email.direction === "out" && email.status === "sent" && email.subject === subject);
  // Rows from before supabase/crm.sql have no record, so the emails themselves are asked.
  const told = toldAbout(item) ?? mailed(forStage?.subject);
  // A second invitation for another time is a rescheduled one.
  const again = item.status === "interview" && item.interviewAt && mailed(forStage?.subject) ? "Interview rescheduled" : "";
  const suggested = told || !forStage ? "Blank" : again || forStage.label;
  const interviewLocal = item.interviewAt ? new Date(Date.parse(item.interviewAt) + 5 * 3600000).toISOString().slice(0, 16) : "";
  const planning = linked && ["shortlisted", "interview"].includes(item.status);
  const whatsapp = whatsappDigits(item.phone);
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
            {told ? null : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs text-amber-900">Not told yet</span>}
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
          {whatsapp ? (
            <a className="rounded-full bg-moss px-4 py-1.5 text-white" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hi ${first}, this is ${COMPANY_NAME} about your application for ${role}.`)}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          ) : null}
          {item.phone ? <a className="rounded-full border border-ink/15 px-4 py-1.5" href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}>Call</a> : null}
        </div>
      </div>

      {query.saved ? (
        <p className="mt-4 rounded-lg bg-moss/10 px-4 py-2 text-sm text-moss">
          {query.saved === "moved" ? "Moved from the inbox with the CV." : query.saved === "nocv" ? "Moved from the inbox. No PDF or Word file was attached, so there is no CV yet." : query.saved !== "stage" ? "Saved." : suggested === "Blank" ? `Moved to ${stage.label}.` : (
            <>Moved to {stage.label}. {first} has not been told yet. <a href="#reply" className="font-medium underline">Review and send the email</a></>
          )}
        </p>
      ) : null}
      {query.error ? <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800">{query.error === "interview" ? "Add the date and time of the interview." : query.error === "interview-setup" ? "Could not save the interview. Run supabase/crm.sql once, then try again." : "Could not save that change. Try again."}</p> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {item.cvPath ? (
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
          ) : (
            <p className="rounded-2xl border border-ink/10 bg-white px-4 py-6 text-center text-sm text-ink/65">No CV was attached. Ask {first} to send it by email.</p>
          )}

          {item.coverNote ? (
            <section className="rounded-2xl border border-ink/10 bg-white p-5">
              <h2 className="text-xs uppercase tracking-[0.12em] text-ink/45">Note from {first}</h2>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed text-ink/85">{item.coverNote}</p>
            </section>
          ) : null}

          {ready && mailboxConfigured() ? <CheckMail /> : null}
          <h2 className="text-sm font-medium">Emails with {first}</h2>
          {!emails.length ? <p className="text-sm text-ink/60">None yet.</p> : null}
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
                <p className="mt-2 text-xs text-ink/60">A change is saved at once and the team is told. {first} only hears about it when you send the email.</p>
                {told ? null : (
                  <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
                    <p>{first} does not know about &ldquo;{stage.label}&rdquo; yet.</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                      <a href="#reply" className="font-medium underline">Send the email</a>
                      {linked ? (
                        <form action={markApplicantTold}>
                          <input type="hidden" name="id" value={item.id} />
                          <button type="submit" className="underline">Told by phone</button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                )}
                {events.length ? (
                  <details className="mt-3 text-xs text-ink/65">
                    <summary className="cursor-pointer py-1">History ({events.length})</summary>
                    <ol className="mt-1 space-y-1.5">
                      {[...events].reverse().map((event) => (
                        <li key={event.id}>{event.from_status ? `${applicationStatus(event.from_status).label} → ` : ""}<span className="text-ink">{applicationStatus(event.to_status).label}</span> by {event.by_name || "someone"}, {deskTime(event.created_at)}</li>
                      ))}
                    </ol>
                  </details>
                ) : null}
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

              {planning ? (
                <section className="rounded-2xl border border-ink/10 bg-white p-4">
                  <h2 className="text-xs uppercase tracking-[0.12em] text-ink/60">Interview</h2>
                  <form action={saveInterview} className="mt-2 grid gap-2 text-sm">
                    <input type="hidden" name="id" value={item.id} />
                    <label>Date and time (Pakistan)<input className={control} type="datetime-local" name="interview_at" defaultValue={interviewLocal} required /></label>
                    <label>Link or address<input className={control} name="interview_where" defaultValue={item.interviewWhere} maxLength={300} placeholder="https://meet.google.com/…" /></label>
                    <label>
                      Interviewer
                      <select className={control} name="interviewer_id" defaultValue={item.interviewerId || ""}>
                        <option value="">Not decided</option>
                        {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                      </select>
                    </label>
                    <SubmitButton label={item.interviewAt ? "Change interview" : "Plan interview"} pendingLabel="Saving" dark />
                    <p className="text-xs text-ink/60">This fills in the invitation below and tells the interviewer.</p>
                  </form>
                </section>
              ) : null}

              {item.status === "hired" && user.role === "owner" ? (
                <section className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
                  <h2 className="text-xs uppercase tracking-[0.12em] text-ink/60">Next for {first}</h2>
                  <Link href={`/dashboard/users?name=${encodeURIComponent(item.name)}&title=${encodeURIComponent(item.jobTitle === "General application" ? "" : item.jobTitle)}`} className="mt-2 inline-flex min-h-10 items-center rounded-full bg-ink px-4 text-paper">Give dashboard access</Link>
                </section>
              ) : null}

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

          <AddTask user={user} kind="application" id={item.id} title={item.status === "hired" ? `Prepare the first day of ${item.name}` : `Follow up with ${item.name}`} />
          <Related user={user} kind="application" id={item.id} emails={item.email} phones={item.phone} />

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
