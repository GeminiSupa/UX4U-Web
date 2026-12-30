import type { SentEmail } from "@/lib/inbox";
import { splitQuoted } from "@/lib/mail-text";
import { deskTime } from "@/lib/time";

const size = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const STATES = {
  sent: ["Sent", "bg-moss/10 text-moss"],
  failed: ["Not sent", "bg-red-50 text-red-800"],
  sending: ["Not confirmed", "bg-amber-50 text-amber-900"]
} as const;

/** The email conversation with one person: our replies indented, their answers on white. */
export function SentEmails({ emails }: { emails: SentEmail[] }) {
  if (!emails.length) return null;
  return (
    <ol className="space-y-2">
      {emails.map((mail) => {
        const incoming = mail.direction === "in";
        const [label, tone] = incoming ? ["Received", "bg-lime/50 text-ink"] : STATES[mail.status];
        const { text, quoted } = incoming ? splitQuoted(mail.body) : { text: mail.body, quoted: "" };
        return (
          <li key={mail.id} className={`rounded-xl border border-ink/10 p-3 text-sm ${incoming ? "mr-6 bg-white" : "ml-6 bg-moss/[0.04]"}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink/55">
              <span className="font-medium text-ink">{mail.sent_by_name || "UX4U"}</span>
              {incoming ? <span className="break-all">{mail.from_email}</span> : null}
              <span className={`rounded-full px-2 py-0.5 ${tone}`}>{label}</span>
              <span className="ml-auto">{deskTime(mail.created_at)}</span>
            </div>
            <p className="mt-1 text-xs text-ink/55">{mail.subject}</p>
            <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-ink/85">{text}</p>
            {quoted ? (
              <details className="mt-1.5 text-xs text-ink/55">
                <summary className="cursor-pointer">Quoted text</summary>
                <p className="mt-1 whitespace-pre-wrap break-words">{quoted}</p>
              </details>
            ) : null}
            {mail.files?.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label="Attachments">
                {mail.files.map((file, index) => (
                  <li key={`${file.part}-${index}`} className="max-w-full">
                    <a href={`/api/mail/file/${mail.id}?n=${index}`} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-lg border border-ink/15 bg-white px-2.5 hover:bg-ink/5">
                      <span className="truncate">{file.name}</span>
                      <span className="shrink-0 text-ink/55">{size(file.size)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            {mail.error ? <p className="mt-1.5 text-xs text-red-800">{mail.error}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
