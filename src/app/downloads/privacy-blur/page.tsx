import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { SiteChrome } from "@/components/SiteChrome";
import { WhatsAppLink } from "@/components/WhatsAppButton";
import { downloadUrl, privacyBlur as app } from "@/lib/downloads";
import { pageMeta } from "@/lib/seo";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata = pageMeta({
  title: "Privacy Blur: Free App to Blur Faces in Photos and Videos",
  description:
    "Free Windows app from UX4U that finds faces in photos and videos and blurs, pixelates or blocks them. Works offline: nothing is uploaded.",
  path: "/downloads/privacy-blur"
});

const features = [
  "Finds every face automatically, including small faces in group photos",
  "Blur, pixelate or black box, as an oval or a rectangle",
  "Photos and videos, one file or a whole folder at once",
  "Live preview before you save, with outlines of what will be hidden",
  "Runs offline on your PC. Nothing is uploaded, no account needed",
  "Removes GPS location and camera details from saved photos"
];

const steps = [
  { title: "Download and open", text: "Unzip the file and double-click UX4U-Privacy-Blur.exe. No installation." },
  { title: "Add photos or videos", text: "Pick files or a whole folder. The preview shows the faces it found." },
  { title: "Hide faces", text: "Choose a style and click Hide faces. New copies are saved with _blurred in the name." }
];

const faqs = [
  { q: "Is it really free?", a: "Yes. Version 1 is free to download and use, with no watermark, account or time limit." },
  {
    q: "Windows says “Windows protected your PC”. Is it safe?",
    a: "That message appears for new apps that are not yet code-signed. Click More info, then Run anyway. If your PC has Smart App Control turned on, Windows may block the app completely until it is signed; we are working on signing it."
  },
  { q: "Are my photos uploaded anywhere?", a: "No. Face detection runs on your own computer and the app works without an internet connection." },
  { q: "Does the blurred video keep its sound?", a: "Not in version 1: saved videos are silent MP4 files. Sound support is planned for a later version." },
  {
    q: "Can it blur number plates or work on live CCTV?",
    a: "Not in the free app. We build custom versions for number plates, CCTV, bulk processing and on-site cameras. Tell us what you need."
  },
  { q: "Which files does it support?", a: "JPG, PNG, WEBP, BMP and TIFF photos, and MP4, MOV, AVI, MKV, M4V, WMV and WEBM videos. Windows 10 and 11, 64-bit." }
];

function BeforeAfter() {
  const head = (blur: boolean) => (
    <g filter={blur ? "url(#pb-blur)" : undefined}>
      <ellipse cx="0" cy="-6" rx="34" ry="42" fill="#e9b892" />
      <path d="M-36 -18 C-34 -58 34 -62 36 -18 C30 -40 -28 -42 -36 -18Z" fill="#2b2420" />
      <circle cx="-12" cy="-8" r="4" fill="#2b2420" />
      <circle cx="12" cy="-8" r="4" fill="#2b2420" />
      <path d="M-12 14 Q0 22 12 14" stroke="#9b5a48" strokeWidth="3" fill="none" strokeLinecap="round" />
    </g>
  );
  return (
    <svg viewBox="0 0 520 240" role="img" aria-label="A face before and after Privacy Blur" className="h-auto w-full">
      <defs>
        <filter id="pb-blur" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <rect width="520" height="240" rx="18" fill="rgb(11 18 20)" />
      <rect x="16" y="16" width="232" height="208" rx="12" fill="rgb(34 46 46)" />
      <rect x="272" y="16" width="232" height="208" rx="12" fill="rgb(34 46 46)" />
      <g transform="translate(132 124)">
        <path d="M-70 100 C-60 40 60 40 70 100Z" fill="#38e2d6" opacity="0.8" />
        {head(false)}
        <rect x="-44" y="-58" width="88" height="104" rx="6" fill="none" stroke="#c8f04a" strokeWidth="3" />
      </g>
      <g transform="translate(388 124)">
        <path d="M-70 100 C-60 40 60 40 70 100Z" fill="#38e2d6" opacity="0.8" />
        {head(true)}
      </g>
      <text x="32" y="44" fill="#e4efea" fontSize="14" fontFamily="ui-monospace, monospace">BEFORE · face found</text>
      <text x="288" y="44" fill="#c8f04a" fontSize="14" fontFamily="ui-monospace, monospace">AFTER · hidden</text>
    </svg>
  );
}

export default function PrivacyBlurPage() {
  const url = `${SITE_URL}/downloads/${app.slug}`;
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: app.name,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Windows 10, Windows 11",
      softwareVersion: app.version,
      fileSize: `${app.sizeMb} MB`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      url,
      ...(app.live ? { downloadUrl: downloadUrl(app) } : {})
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.q, acceptedAnswer: { "@type": "Answer", text: faq.a } }))
    }
  ];

  return (
    <SiteChrome>
      <main className="relative">
        <JsonLd data={structured} />
        <div aria-hidden className="absolute -right-40 top-0 h-96 w-96 rounded-full bg-lime/10 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-4 py-10 sm:px-5 sm:py-14">
          <nav aria-label="Breadcrumb" className="text-sm text-ink/50">
            <Link href="/" className="inline-block py-2 hover:text-ink">Home</Link>
            <span aria-hidden className="px-2">/</span>
            <Link href="/services/computer-vision" className="inline-block py-2 hover:text-ink">Computer vision</Link>
          </nav>

          <div className="mt-4 grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <span className="chip text-lime">Free Windows app</span>
              <h1 className="display mt-5 text-4xl sm:text-6xl">
                Blur faces in photos and videos, <span className="text-glow">on your own PC.</span>
              </h1>
              <p className="mt-6 text-lg leading-relaxed text-ink/75">
                Privacy Blur finds every face and hides it with a blur, pixelation or black box. Nothing is uploaded, so
                it is safe for private photos, client footage and CCTV clips.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {app.live ? (
                  <a
                    href={downloadUrl(app)}
                    className="inline-flex min-h-12 items-center rounded-full bg-lime px-6 text-sm font-semibold shadow-[0_0_30px_-8px_rgba(200,240,74,0.7)] hover:brightness-110"
                  >
                    Download free for Windows
                  </a>
                ) : (
                  <span className="inline-flex min-h-12 items-center rounded-full border border-lime/50 px-6 text-sm font-semibold text-lime">
                    Download available soon
                  </span>
                )}
                <Link
                  href="/contact?service=computer-vision"
                  className="inline-flex min-h-12 items-center rounded-full border border-ink/15 px-6 text-sm text-ink/80 hover:border-ink/40"
                >
                  Need a custom version?
                </Link>
              </div>
              <p className="mt-3 font-mono text-xs text-ink/50">
                Version {app.version} · Windows 10 and 11 (64-bit) · {app.sizeMb} MB zip
              </p>
            </div>
            <div className="neo-card p-3">
              <BeforeAfter />
            </div>
          </div>

          <section className="mt-16">
            <h2 className="font-serif text-3xl">What it does</h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {features.map((item) => (
                <li key={item} className="flex gap-3 rounded-xl border border-ink/10 bg-ink/[0.03] px-4 py-3 text-sm leading-relaxed text-ink/80">
                  <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cyan shadow-[0_0_10px_rgba(56,226,214,0.9)]" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-14">
            <h2 className="font-serif text-3xl">How to use it</h2>
            <ol className="mt-5 grid gap-4 sm:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="slab rounded-2xl p-5">
                  <p className="font-mono text-xs uppercase tracking-[0.16em] text-lime">Step 0{index + 1}</p>
                  <h3 className="mt-2 font-serif text-2xl">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/70">{step.text}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-ink/60">
              Always check the result before sharing. Very small, blurry or side-on faces can be missed; raise Detection
              sensitivity for those.
            </p>
          </section>

          <section className="mt-14">
            <h2 className="font-serif text-3xl">Questions</h2>
            <div className="mt-5 divide-y divide-ink/10 border-y border-ink/10">
              {faqs.map((faq) => (
                <details key={faq.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                    {faq.q}
                    <span aria-hidden className="text-xl text-cyan transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-ink/70">{faq.a}</p>
                </details>
              ))}
            </div>
          </section>

          {app.live ? (
            <p className="mt-8 break-all font-mono text-[11px] text-ink/45">
              SHA-256 of {app.fileName}: {app.sha256}
            </p>
          ) : null}

          <section className="slab mt-14 flex flex-col items-start justify-between gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-lime">Custom computer vision</p>
              <p className="mt-2 max-w-xl font-display text-2xl font-semibold">
                Need number plates, live CCTV or counting people and stock? We build it for your cameras.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link href="/services/computer-vision" className="inline-flex min-h-12 items-center rounded-full bg-lime px-6 text-sm font-semibold hover:brightness-110">
                See what we build
              </Link>
              <WhatsAppLink className="inline-flex min-h-12 items-center rounded-full border border-ink/15 px-5 text-sm text-ink/80 hover:border-ink/40" />
            </div>
          </section>
        </div>
      </main>
    </SiteChrome>
  );
}
