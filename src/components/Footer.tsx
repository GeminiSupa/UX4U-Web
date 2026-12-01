import Link from "next/link";
import { WhatsAppLink } from "@/components/WhatsAppButton";
import { indexedServices } from "@/lib/services";
import { COMPANY_EMAIL, SOCIAL_PROFILES } from "@/lib/site";

const nav = [
  ["Projects", "/work"],
  ["Journal", "/blog"],
  ["Services", "/services"],
  ["Contact", "/contact"],
  ["Privacy", "/privacy"],
  ["Terms", "/terms"]
];

const LABELS: Record<string, string> = {
  "product-development": "Product development",
  "web-development": "Web development",
  seo: "SEO",
  "meta-ads": "Meta ads",
  "lead-generation": "Lead generation",
  "business-automation": "Business automation"
};

const link = "inline-block py-1.5 text-ink/70 hover:text-ink hover:underline";

export function Footer() {
  return (
    <footer className="border-t border-ink/10 bg-white/25 backdrop-blur-sm">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <img src="/logo.png" alt="UX4U" className="h-8 w-auto" />
          <p className="mt-3 max-w-sm text-sm text-ink/70">
            Software, search, marketing, and the operations that keep a business running after the launch. Product
            design, web development, SEO and automation from Islamabad.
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
                  {LABELS[service.slug] || service.title}
                </Link>
              </li>
            ))}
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
        © {new Date().getFullYear()} UX4U · Registered in Islamabad, Pakistan
      </p>
    </footer>
  );
}
