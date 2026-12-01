// Must be the domain that actually serves this app in production.
// Production domain for canonical URLs, sitemap, Open Graph and email links.
// Vercel serves the site on www (ux4u.site redirects there), so canonicals must use www too.
export const SITE_URL = "https://www.ux4u.site";
export const SITE_NAME = "UX4U";
/** IndexNow ownership key (public by design; must match public/<key>.txt). */
export const INDEXNOW_KEY = "43c09659ea1aceb1e47a02cdbb103cb8";
export const COMPANY_NAME = "UX4U";
export const COMPANY_CITY = "Islamabad";
export const COMPANY_COUNTRY = "Pakistan";
export const COMPANY_JURISDICTION = "Islamabad, Pakistan";
export const COMPANY_EMAIL = "info@ux4u.site";
// TODO(owner): real profile URLs only (LinkedIn, GitHub, X, Google Business Profile).
export const SOCIAL_PROFILES: string[] = [];
export const RESPONSE_TIME: string = "We reply within one working day.";
/** Digits for wa.me (Pakistan mobile 0349… → 92349…). */
export const WHATSAPP: string = "923490554719";
export const WHATSAPP_DISPLAY: string = "0349 0554719";
// TODO(owner): journal bylines — author name + YYYY-MM-DD per slug.
export const POST_BYLINES: Record<string, { author: string; date: string }> = {};
