import type { SentEmail } from "@/lib/inbox";
import { splitQuoted } from "@/lib/mail-text";
import { deskTime } from "@/lib/time";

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
        const [label, tone] = incoming ? ["Answer", "bg-lime/50 text-ink"] : STATES[mail.status];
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
            {mail.error ? <p className="mt-1.5 text-xs text-red-800">{mail.error}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
