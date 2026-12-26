import Link from "next/link";
import { SiteChrome } from "@/components/SiteChrome";
import { SubmitButton } from "@/components/SubmitButton";
import { InquiryContactFields } from "@/components/InquiryContactFields";
import { SpamGuard } from "@/components/SpamGuard";
import { WhatsAppLink } from "@/components/WhatsAppButton";
import { sendInquiry } from "@/lib/actions";
import { pageMeta } from "@/lib/seo";
import { COMPANY_ADDRESS, COMPANY_LEGAL_NAME, RESPONSE_TIME, SECP_INCORPORATION_NO } from "@/lib/site";

export const metadata = pageMeta({
  title: "Contact UX4U: Start a Project in Islamabad",
  description:
    "Tell UX4U what you are building. Share a concept, a half-built product, or a business that needs search, ads and automation. We reply from info@ux4u.site.",
  path: "/contact"
});

const field = "mt-2 w-full border border-ink/15 bg-white/70 px-3 py-3 text-sm";

/** Service page slugs (from "Start a project" buttons) to the matching option below. */
const SERVICE_OPTIONS: Record<string, string> = {
  "ai-agents": "AI agents and LLM apps",
  "computer-vision": "Computer vision",
  "joint-venture": "Joint venture",
  "product-development": "Product build",
  "web-development": "Web development",
  seo: "SEO",
  "lead-generation": "Lead generation",
  "meta-ads": "Marketing and Meta ads",
  "business-automation": "Business automation"
};

const relatedWork = [
  ["RestroManage", "/work/restromanage"],
  ["Lawyer Diary", "/work/vakeel-diary"],
  ["UniMondo", "/work/unimondo"],
  ["USA Peptide Depot", "/work/usa-peptide-depot"]
];

export default async function ContactPage({
  searchParams
}: {
  searchParams: Promise<{ sent?: string; error?: string; service?: string }>;
}) {
  const query = await searchParams;
  const preselected = SERVICE_OPTIONS[query.service || ""] || "Concept to launch";

  return (
    <SiteChrome>
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 sm:py-14 lg:grid-cols-[0.8fr_1.1fr] lg:gap-12">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-moss">Contact</p>
          <h1 className="display mt-4 text-4xl sm:text-6xl">Tell us where you are.</h1>
          <p className="mt-6 text-lg leading-relaxed text-ink/75">
            A concept, a half-built product, or a business that needs search, ads, and a cleaner operation.
            Write what you have. We reply from info@ux4u.site.
          </p>
          {RESPONSE_TIME ? <p className="mt-4 text-sm text-ink/70">{RESPONSE_TIME}</p> : null}
          <dl className="mt-8 space-y-4 text-sm">
            <div>
              <dt className="text-ink/45">Email</dt>
              <dd>
                <a className="underline" href="mailto:info@ux4u.site">
                  info@ux4u.site
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-ink/45">WhatsApp</dt>
              <dd>
                <WhatsAppLink className="underline" />
              </dd>
            </div>
            <div>
              <dt className="text-ink/45">Studio</dt>
              <dd>{COMPANY_ADDRESS}</dd>
            </div>
            <div>
              <dt className="text-ink/45">Company</dt>
              <dd>
                {COMPANY_LEGAL_NAME} · SECP Inc. No. {SECP_INCORPORATION_NO}
              </dd>
            </div>
          </dl>
          <p className="mt-8 text-sm leading-relaxed text-ink/70">
            See related projects:{" "}
            {relatedWork.map(([label, href], index) => (
              <span key={href}>
                {index > 0 ? ", " : ""}
                <Link href={href} className="underline">
                  {label}
                </Link>
              </span>
            ))}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5 sm:p-8">
          {query.sent ? (
            <p className="text-lg">
              Thanks. We have your message and will reply from info@ux4u.site.
              {RESPONSE_TIME ? ` ${RESPONSE_TIME}` : ""}
            </p>
          ) : (
            <form action={sendInquiry} className="relative grid gap-4">
              <SpamGuard />
              {query.error ? (
                <p className="border border-red-900/20 bg-red-50 px-3 py-2 text-sm">
                  Add your name, a valid email or phone number, and a short note. If it still fails, email info@ux4u.site.
                </p>
              ) : null}
              <label className="text-sm">
                Name
                <input className={field} name="name" required />
              </label>
              <InquiryContactFields inputClassName={field} />
              <label className="text-sm">
                Company
                <input className={field} name="company" />
              </label>
              <label className="text-sm">
                What do you need
                <select className={field} name="service" defaultValue={preselected}>
                  <option>Concept to launch</option>
                  <option>AI agents and LLM apps</option>
                  <option>Computer vision</option>
                  <option>Joint venture</option>
                  <option>Product build</option>
                  <option>Web development</option>
                  <option>SEO</option>
                  <option>Lead generation</option>
                  <option>Marketing and Meta ads</option>
                  <option>Business automation</option>
                </select>
              </label>
              <label className="text-sm">
                The situation
                <textarea className={field} name="message" rows={6} required placeholder="What exists today, and what should be running in three months." />
              </label>
              <p className="text-xs leading-relaxed text-ink/55">
                By sending, you agree to our{" "}
                <Link href="/privacy" className="underline">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/terms" className="underline">
                  Terms
                </Link>
                .
              </p>
              <SubmitButton label="Send" pendingLabel="Sending" dark />
            </form>
          )}
        </div>
      </main>
    </SiteChrome>
  );
}
