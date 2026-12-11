import type { Metadata } from "next";
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { CookieConsent } from "@/components/CookieConsent";
import { JsonLd } from "@/components/JsonLd";
import { AREA_SERVED } from "@/lib/regions";
import { PublicOnly } from "@/components/PublicOnly";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { WhatsAppFab } from "@/components/WhatsAppButton";
import {
  COMPANY_CITY,
  COMPANY_EMAIL,
  COMPANY_LEGAL_NAME,
  COMPANY_SECTOR,
  FBR_REGISTRATION_NO,
  FOUNDING_DATE,
  SECP_INCORPORATION_NO,
  SITE_NAME,
  SITE_URL,
  SOCIAL_PROFILES,
  WHATSAPP
} from "@/lib/site";
import "./globals.css";

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans"
});

// Public site: geometric display face and a mono for technical labels.
const display = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-display"
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono"
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-serif"
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "UX4U | Software and Growth Studio in Islamabad",
    template: "%s | UX4U"
  },
  description:
    "UX4U is an Islamabad studio that builds your product and website, then runs the search, ads and automations that bring in customers.",
  keywords: [
    "UX4U",
    "web development Islamabad",
    "product software Pakistan",
    "SEO Islamabad",
    "lead generation agency",
    "Meta ads Pakistan",
    "business automation",
    "growth studio"
  ],
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "technology",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: SITE_NAME,
    title: "UX4U | Software and Growth Studio in Islamabad",
    description:
      "From a concept to a business that runs. Product software, web development, SEO, lead generation and automation from Islamabad.",
    url: SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "UX4U | Software and Growth Studio in Islamabad",
    description:
      "Product software, web development, SEO, lead generation and automation from Islamabad."
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 }
  },
  alternates: { canonical: "/" },
  // Google Search Console ownership check: renders <meta name="google-site-verification"> on every page.
  verification: { google: "IJkD8E186sKeXmV7wTW4yMAxAp88qJhGySQ0djkbuPU" }
};

const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "UX4U",
  legalName: COMPANY_LEGAL_NAME,
  foundingDate: FOUNDING_DATE,
  url: SITE_URL,
  description:
    "UX4U is a software and growth studio in Islamabad, Pakistan. It builds AI agents, LLM apps, computer vision systems, product software and websites, and runs SEO, Meta ads and business automation for clients in Pakistan, the UAE, Saudi Arabia and the Gulf, the United States and Canada.",
  areaServed: AREA_SERVED,
  knowsAbout: [
    "AI agents",
    "Large language models",
    "Retrieval-augmented generation",
    "Computer vision",
    "Product development",
    "Web development",
    "Arabic and right-to-left websites",
    "Search engine optimization",
    "Meta ads",
    "Business automation"
  ],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "sales",
    email: COMPANY_EMAIL,
    areaServed: AREA_SERVED,
    availableLanguage: ["English"]
  },
  // Square mark: Google wants a square logo (112px or larger) that reads on white.
  logo: {
    "@type": "ImageObject",
    url: `${SITE_URL}/logo-square.png`,
    width: 512,
    height: 512
  },
  image: `${SITE_URL}/logo-square.png`,
  email: COMPANY_EMAIL,
  ...(WHATSAPP ? { telephone: `+${WHATSAPP.replace(/\D/g, "")}` } : {}),
  // Sector only: the street address is deliberately not published.
  address: {
    "@type": "PostalAddress",
    streetAddress: `Sector ${COMPANY_SECTOR}`,
    addressLocality: COMPANY_CITY,
    addressRegion: "Islamabad Capital Territory",
    addressCountry: "PK"
  },
  identifier: [
    { "@type": "PropertyValue", propertyID: "SECP incorporation number", value: SECP_INCORPORATION_NO },
    { "@type": "PropertyValue", propertyID: "FBR registration number", value: FBR_REGISTRATION_NO }
  ],
  ...(SOCIAL_PROFILES.length ? { sameAs: SOCIAL_PROFILES } : {})
};

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "UX4U",
  url: SITE_URL,
  inLanguage: "en",
  publisher: { "@type": "Organization", name: "UX4U", url: SITE_URL }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${serif.variable} ${display.variable} ${mono.variable} font-sans antialiased`}>
        <JsonLd data={organization} />
        <JsonLd data={website} />
        {children}
        <PublicOnly>
          <WhatsAppFab />
          <CookieConsent />
        </PublicOnly>
        <SiteAnalytics />
      </body>
    </html>
  );
}
