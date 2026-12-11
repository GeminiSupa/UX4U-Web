import Link from "next/link";
import { WhatsAppLink } from "@/components/WhatsAppButton";
import { regions } from "@/lib/regions";
import { indexedServices, serviceName } from "@/lib/services";
import { COMPANY_ADDRESS, COMPANY_EMAIL, COMPANY_LEGAL_NAME, COMPANY_REGISTRATION_LINE, SOCIAL_PROFILES } from "@/lib/site";

const nav = [
  ["Projects", "/work"],
  ["Journal", "/blog"],
  ["Services", "/services"],
  ["Joint ventures", "/partners"],
  ["Careers", "/careers"],
  ["Free app: Privacy Blur", "/downloads/privacy-blur"],
  ["Contact", "/contact"],
  ["Privacy", "/privacy"],
  ["Terms", "/terms"]
];


const link = "inline-block py-1.5 text-ink/70 hover:text-ink hover:underline";

export function Footer() {
  return (
    <footer className="border-t border-ink/10 bg-paper/60 backdrop-blur-sm">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <img src="/logo-on-dark.png" alt="UX4U" className="h-8 w-auto" />
          <p className="mt-3 max-w-sm text-sm text-ink/70">
            AI agents, LLM apps and computer vision, plus the product, website, search and automation around them. Open
            to joint ventures. Islamabad, Pakistan.
          </p>
          <div className="mt-4 space-y-1 text-sm">
            <a className="inline-block py-1.5 hover:underline" href={`mailto:${COMPANY_EMAIL}`}>
              {COMPANY_EMAIL}
            </a>
            <div>
              <WhatsAppLink className="py-1.5 text-ink/80 hover:text-ink" />
            </div>
          </div>
          {SOCIAL_PROFILES.length ? (
            <div className="mt-3 flex flex-col gap-1 text-sm">
              {SOCIAL_PROFILES.map((url) => (
                <a key={url} href={url} className={link} target="_blank" rel="noopener noreferrer me">
                  {url.replace(/^https?:\/\//, "")}
                </a>
              ))}
            </div>
          ) : null}
        </div>
        <nav aria-label="Services">
          <h2 className="text-xs uppercase tracking-[0.16em] text-ink/45">Services</h2>
          <ul className="mt-2 text-sm">
            {indexedServices().map((service) => (
              <li key={service.slug}>
                <Link href={`/services/${service.slug}`} className={link}>
                  {serviceName(service)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Where we work">
          <h2 className="text-xs uppercase tracking-[0.16em] text-ink/45">Where we work</h2>
          <ul className="mt-2 text-sm">
            {regions.map((region) => (
              <li key={region.slug}>
                <Link href={`/regions/${region.slug}`} className={link}>
                  {region.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/regions" className={link}>
                All regions
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Studio">
          <h2 className="text-xs uppercase tracking-[0.16em] text-ink/45">Studio</h2>
          <ul className="mt-2 text-sm">
            {nav.map(([label, href]) => (
              <li key={href}>
                <Link href={href} className={link}>
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/dashboard/login" rel="nofollow" className={link}>
                Team login
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <p className="mx-auto max-w-6xl border-t border-ink/10 px-4 py-4 text-xs text-ink/50 sm:px-5">
        © {new Date().getFullYear()} {COMPANY_LEGAL_NAME} · {COMPANY_REGISTRATION_LINE} · {COMPANY_ADDRESS}
      </p>
    </footer>
  );
}
