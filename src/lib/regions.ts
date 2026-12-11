// Market pages for clients abroad. Facts only: time zones, the rules each market has, and services UX4U already sells.
// No client names, numbers or quotes here unless the owner supplies real ones.

export type Region = {
  slug: string;
  /** Short name for cards, menus and the footer. */
  name: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  /** Countries for schema.org areaServed. */
  countries: string[];
  /** Local time against Islamabad (PKT, UTC+5, no daylight saving). */
  clock: { place: string; zone: string; gap: string }[];
  clockNote: string;
  /** How a remote engagement runs from this market. */
  howWeWork: { title: string; text: string }[];
  /** What a build for this market has to get right. */
  localNeeds: { title: string; text: string }[];
  /** Service slug and why it matters here. */
  services: { slug: string; text: string }[];
  faqs: { q: string; a: string }[];
  /** Optional short summary in the market's own language. */
  localSummary?: { lang: string; dir: "rtl" | "ltr"; heading: string; text: string };
};

export const regions: Region[] = [
  {
    slug: "middle-east",
    name: "UAE, Saudi Arabia & the Gulf",
    title: "AI & Software Development in the UAE, Saudi Arabia & Gulf",
    description:
      "UX4U builds AI agents, computer vision, Arabic and English websites and apps, SEO and automation for companies in the UAE, Saudi Arabia, Qatar, Kuwait, Bahrain and Oman.",
    h1: "AI and software for companies in the UAE, Saudi Arabia and the Gulf",
    intro:
      "UX4U is an Islamabad studio one to two hours ahead of the Gulf. We build AI agents, computer vision systems, bilingual Arabic and English websites and apps, and run the SEO and automation around them, for teams in Dubai, Abu Dhabi, Riyadh, Jeddah, Doha, Kuwait City, Manama and Muscat.",
    countries: ["United Arab Emirates", "Saudi Arabia", "Qatar", "Kuwait", "Bahrain", "Oman"],
    clock: [
      { place: "Dubai, Abu Dhabi, Muscat", zone: "UTC+4", gap: "Islamabad is 1 hour ahead" },
      { place: "Riyadh, Jeddah, Doha, Kuwait City, Manama", zone: "UTC+3", gap: "Islamabad is 2 hours ahead" }
    ],
    clockNote: "Almost the whole Gulf working day overlaps with ours, so calls, reviews and fixes happen the same day.",
    howWeWork: [
      { title: "Same-day working hours", text: "With a one to two hour gap, your team and ours are online together for most of the day." },
      { title: "WhatsApp and email", text: "Quick questions on WhatsApp, decisions and documents by email, and video calls for reviews." },
      { title: "Fixed scope first", text: "A short paid discovery or pilot sets the scope, cost and timeline before a larger build." },
      { title: "You own it", text: "Code, accounts, domains and data are in your name, with a handover your team can run." }
    ],
    localNeeds: [
      { title: "Arabic and right-to-left", text: "Bilingual Arabic and English sites and apps with true right-to-left layouts, Arabic fonts and mirrored navigation, not a translated afterthought. Arabic copy comes from your team or a native writer." },
      { title: "Arabic search", text: "Arabic and English keyword research, separate pages per language with hreflang, and local listings, so you are found on Google in both languages." },
      { title: "AI that answers in Arabic", text: "Assistants and agents that read Arabic and English documents and reply in the customer's language, on your website or WhatsApp Business." },
      { title: "Data protection rules", text: "We design for the UAE and Saudi personal data protection laws (PDPL): consent, data minimisation, access controls and hosting in-region when you need it. Your counsel signs off; we build the controls." }
    ],
    services: [
      { slug: "ai-agents", text: "Arabic and English assistants for support, sales and internal knowledge, connected to your CRM and WhatsApp." },
      { slug: "computer-vision", text: "Retail counting, site safety, number plate reading and AI on existing CCTV for malls, warehouses and compounds." },
      { slug: "web-development", text: "Bilingual company sites and landing pages that load fast on mobile and convert visitors into enquiries." },
      { slug: "product-development", text: "Customer portals, booking systems and internal tools with Arabic interfaces and roles for your team." },
      { slug: "seo", text: "Arabic and English SEO for google.ae, google.com.sa and the rest of the region." },
      { slug: "business-automation", text: "Lead follow-ups, WhatsApp notifications and reports that run without someone copying data by hand." }
    ],
    faqs: [
      { q: "Do you build Arabic websites and apps?", a: "Yes. We build bilingual Arabic and English sites and apps with right-to-left layouts, Arabic typography and separate, indexable pages per language. Arabic copy is written by your team or a native writer and we lay it out." },
      { q: "What is the time difference with the Gulf?", a: "Islamabad (UTC+5) is one hour ahead of the UAE and Oman and two hours ahead of Saudi Arabia, Qatar, Kuwait and Bahrain, so most of the working day overlaps." },
      { q: "Can your AI assistants reply in Arabic?", a: "Yes. The language models we use read and write Arabic, so an assistant can answer customers in Arabic or English, grounded in your own documents, with sources and human approval where needed." },
      { q: "Can data stay inside the UAE or Saudi Arabia?", a: "Yes. When your rules require it we deploy on cloud regions in the Gulf or on your own servers, and choose AI models that can run there." },
      { q: "How do we start?", a: "Send a short brief through the contact form, email or WhatsApp. We reply within one working day and usually propose a small paid discovery or pilot before a full build." }
    ],
    localSummary: {
      lang: "ar",
      dir: "rtl",
      heading: "نبذة بالعربية",
      text: "UX4U استوديو برمجيات ونمو مقره إسلام آباد. نطوّر وكلاء الذكاء الاصطناعي وتطبيقات النماذج اللغوية وأنظمة الرؤية الحاسوبية، ونبني مواقع وتطبيقات باللغتين العربية والإنجليزية، ونتولى تحسين محركات البحث وأتمتة الأعمال. نعمل مع شركات في الإمارات والسعودية وقطر والكويت والبحرين وعُمان، وفارق التوقيت معكم ساعة إلى ساعتين فقط."
    }
  },
  {
    slug: "usa",
    name: "United States",
    title: "AI Agent & Software Development for US Companies",
    description:
      "UX4U builds AI agents, LLM apps, computer vision, product software and websites for US startups and businesses, with SEO, Meta ads and automation, from an Islamabad studio.",
    h1: "An AI and software team for US startups and businesses",
    intro:
      "UX4U builds AI agents, LLM apps, computer vision systems and full products for founders and companies across the United States, then runs the website, SEO, ads and automation that bring customers in. One team builds the AI, the product and the growth, so there are fewer handoffs and one place to ask.",
    countries: ["United States"],
    clock: [
      { place: "New York, Miami, Atlanta (Eastern)", zone: "UTC−5 / −4", gap: "Islamabad is 10 hours ahead (9 in summer)" },
      { place: "Chicago, Dallas, Austin (Central)", zone: "UTC−6 / −5", gap: "Islamabad is 11 hours ahead (10 in summer)" },
      { place: "Los Angeles, San Francisco, Seattle (Pacific)", zone: "UTC−8 / −7", gap: "Islamabad is 13 hours ahead (12 in summer)" }
    ],
    clockNote: "Your morning is our evening: we review together at the start of your day, then the work moves while you sleep.",
    howWeWork: [
      { title: "Overlap for calls", text: "Reviews and planning sit in your morning, which is our evening. Written updates land before your day starts." },
      { title: "Async by default", text: "Shared boards, recorded demos and written decisions, so nothing waits on a meeting." },
      { title: "Pilot before scale", text: "A short paid pilot proves the AI or product works on your real data before you commit to a full build." },
      { title: "You own everything", text: "Code in your repository, accounts in your name, and a handover your team or next vendor can run." }
    ],
    localNeeds: [
      { title: "Privacy and health data", text: "When a product touches health records or Californian users, we design for HIPAA and CCPA/CPRA: access controls, audit logs, encryption and business API terms that keep your data out of model training. Your counsel signs off; we build the controls." },
      { title: "Accessibility", text: "Sites and apps built to WCAG 2.1 AA, with keyboard navigation, contrast and screen-reader labels, which lowers ADA risk and helps SEO." },
      { title: "AI you can trust in production", text: "Agents grounded in your documents with sources, evaluation tests before every release, and human approval wherever a mistake costs money." },
      { title: "Search in a crowded market", text: "Technical SEO, content and local landing pages aimed at the cities you sell in, plus structured data so AI assistants can cite you." }
    ],
    services: [
      { slug: "ai-agents", text: "Support, sales and operations agents, RAG assistants on your docs, and AI features inside your SaaS." },
      { slug: "computer-vision", text: "Detection, counting, OCR and inspection for retail, logistics, manufacturing and security, in the cloud or on edge devices." },
      { slug: "product-development", text: "MVPs and full-stack products with accounts, roles and billing, built to hand over to an in-house team." },
      { slug: "web-development", text: "Fast marketing sites and landing pages that rank and convert." },
      { slug: "seo", text: "Technical SEO, content and local pages for US cities, built to be cited by AI search too." },
      { slug: "meta-ads", text: "Facebook and Instagram campaigns with the creative and landing page to match." }
    ],
    faqs: [
      { q: "How do you work with US clients across a 10 to 13 hour time difference?", a: "Calls sit in your morning, which is our evening. The rest runs async on a shared board with recorded demos and written updates that arrive before your day starts, so work moves while you sleep." },
      { q: "Why work with a studio outside the US?", a: "One team builds the AI, the product and the growth around it, so there are fewer handoffs. Code and accounts stay in your name, so you are never locked in." },
      { q: "Can you build HIPAA-ready software?", a: "We build the technical controls HIPAA expects, such as access control, audit logs, encryption and vendors that sign a BAA. Compliance itself is confirmed with your counsel; we do not certify it." },
      { q: "Who owns the code and the AI models?", a: "You do. Code lives in your repository, cloud and AI accounts are in your name, and prompts, data and fine-tuned models are handed over." },
      { q: "How do we start?", a: "Send a short brief through the contact form or email. We reply within one working day and usually propose a small paid pilot before a full build." }
    ]
  },
  {
    slug: "canada",
    name: "Canada",
    title: "AI & Software Development for Canadian Businesses",
    description:
      "UX4U builds AI agents, computer vision, product software and bilingual English and French websites for Canadian businesses, with SEO and automation, from an Islamabad studio.",
    h1: "AI and software for Canadian businesses, in English and French",
    intro:
      "UX4U builds AI agents, computer vision systems, product software and websites for companies in Toronto, Vancouver, Montreal, Calgary, Ottawa and across Canada, and runs the SEO and automation around them. Bilingual English and French builds and Canadian privacy rules are part of the plan from day one.",
    countries: ["Canada"],
    clock: [
      { place: "Toronto, Montreal, Ottawa (Eastern)", zone: "UTC−5 / −4", gap: "Islamabad is 10 hours ahead (9 in summer)" },
      { place: "Calgary, Edmonton (Mountain)", zone: "UTC−7 / −6", gap: "Islamabad is 12 hours ahead (11 in summer)" },
      { place: "Vancouver (Pacific)", zone: "UTC−8 / −7", gap: "Islamabad is 13 hours ahead (12 in summer)" }
    ],
    clockNote: "Your morning is our evening: we review together at the start of your day, then the work moves overnight.",
    howWeWork: [
      { title: "Overlap for calls", text: "Reviews and planning sit in your morning. Written updates land before your day starts." },
      { title: "Async by default", text: "Shared boards, recorded demos and written decisions keep the project moving between calls." },
      { title: "Pilot before scale", text: "A short paid pilot proves the idea on your real data before a larger commitment." },
      { title: "You own everything", text: "Code, accounts, domains and data are in your name, with a handover your team can run." }
    ],
    localNeeds: [
      { title: "English and French", text: "Bilingual sites and apps with a proper language switch, separate indexable pages per language and hreflang, which matters for Quebec under Bill 96. French copy comes from your team or a professional translator." },
      { title: "Privacy law", text: "We design for PIPEDA and Quebec's Law 25: consent, data minimisation, retention rules and Canadian hosting when you need it. Your counsel signs off; we build the controls." },
      { title: "Accessibility", text: "WCAG 2.1 AA builds that meet Ontario's AODA website requirements and make the site easier for everyone to use." },
      { title: "AI with guardrails", text: "Agents grounded in your documents with sources, tests before every release and human approval for risky actions." }
    ],
    services: [
      { slug: "ai-agents", text: "Assistants and agents for support, sales and internal knowledge, in English and French." },
      { slug: "computer-vision", text: "Detection, counting, OCR and inspection for retail, logistics, agriculture and manufacturing." },
      { slug: "product-development", text: "MVPs, portals and internal tools built to hand over to your team." },
      { slug: "web-development", text: "Bilingual company sites and landing pages that load fast and convert." },
      { slug: "seo", text: "English and French SEO and local pages for the Canadian cities you sell in." },
      { slug: "business-automation", text: "Follow-ups, reports and data moving between your tools without manual copying." }
    ],
    faqs: [
      { q: "Do you build bilingual English and French websites?", a: "Yes. We build sites with separate, indexable English and French pages, a clear language switch and hreflang tags. French copy comes from your team or a professional translator, and we build it in." },
      { q: "Can you work within PIPEDA and Quebec Law 25?", a: "We build the controls those laws expect: consent, data minimisation, retention, access logs and Canadian hosting when needed. Your counsel confirms compliance; we do not certify it." },
      { q: "What is the time difference with Canada?", a: "Islamabad (UTC+5) is 9 to 13 hours ahead depending on the province and season. Calls sit in your morning and the rest runs async with written updates." },
      { q: "Who owns the code and data?", a: "You do. Code, cloud accounts, domains and data are in your name, and we hand over everything at the end." },
      { q: "How do we start?", a: "Send a short brief through the contact form or email. We reply within one working day and usually propose a small paid pilot before a full build." }
    ]
  }
];

export function getRegion(slug: string) {
  return regions.find((region) => region.slug === slug) || null;
}

/** Every market UX4U serves, for schema.org areaServed. */
export const AREA_SERVED = ["Pakistan", ...regions.flatMap((region) => region.countries), "United Kingdom", "Worldwide"];
