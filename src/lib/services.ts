export type Service = {
  slug: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  whatYouGet: string[];
  relatedWork: string[];
  relatedPost?: { slug: string; label: string };
  /** Who the service suits, one short paragraph. */
  forWho: string;
  /** How an engagement runs, in order. */
  steps: { title: string; text: string }[];
  /** Real questions buyers ask; also published as FAQPage structured data. */
  faqs: { q: string; a: string }[];
  /** Thin pages stay noindex until owner supplies substance or related work. */
  indexed: boolean;
};

export const servicesCatalog: Service[] = [
  {
    slug: "ai-agents",
    title: "AI Agent Development and LLM Apps",
    description:
      "UX4U builds AI agents and LLM apps that answer, draft, research and act inside your tools — with guardrails, logs and a human in the loop.",
    h1: "AI agents and LLM apps that do real work",
    intro:
      "We build assistants and agents on large language models that read your documents, use your tools and finish tasks — support replies, research, data entry, reports — with checks so you can trust the output.",
    whatYouGet: [
      "Use-case scoping and a cost per task estimate",
      "Chat assistants trained on your documents (RAG)",
      "Agents that call your APIs, CRM, email and sheets",
      "Model choice across OpenAI, Gemini, Claude and open models",
      "Guardrails, evaluation tests and human approval steps",
      "Admin panel with logs, usage and feedback",
      "Deployment on your cloud or ours"
    ],
    forWho:
      "Teams drowning in repetitive questions, documents or admin, and founders building an AI-first product who need it to work in production, not just in a demo.",
    steps: [
      { title: "Pick the job", text: "We choose one task worth automating, define what a good answer looks like, and estimate cost and accuracy." },
      { title: "Prototype", text: "A working agent on your real data within weeks, tested against examples your team writes." },
      { title: "Harden", text: "Guardrails, fallbacks, permissions, logging and an approval step wherever a mistake would be costly." },
      { title: "Launch and tune", text: "We ship it to your team or customers, watch the logs, and improve prompts, tools and data every month." }
    ],
    faqs: [
      { q: "Which AI models do you use?", a: "Whichever fits the task and budget: OpenAI, Google Gemini, Anthropic Claude, or open models such as Llama and Mistral that can run on your own servers." },
      { q: "Is our data used to train the models?", a: "No. We use business API terms that exclude your data from training, and can keep sensitive data on your own infrastructure." },
      { q: "How do you stop an agent making things up?", a: "Answers are grounded in your documents with sources, risky actions need approval, and every change is tested against a set of real examples before release." }
    ],
    relatedWork: [],
    relatedPost: {
      slug: "launch-is-the-start",
      label: "Launch is the start of the operating work"
    },
    indexed: true
  },
  {
    slug: "computer-vision",
    title: "Computer Vision Development Services",
    description:
      "UX4U builds computer vision systems that detect, count, read and inspect from cameras and images — from prototype to edge deployment.",
    h1: "Computer vision that sees what your team checks by hand",
    intro:
      "We turn cameras and images into data: detecting objects and people, counting stock, reading documents and number plates, and spotting defects — running in the cloud or on devices on site. That includes CCTV you already have: we add AI to existing Hikvision, Dahua and ONVIF systems instead of replacing the cameras.",
    whatYouGet: [
      "Feasibility check on your images or video",
      "Object detection, tracking and counting",
      "AI for existing CCTV: person and vehicle alerts, intrusion zones and number plate recognition on Hikvision, Dahua and ONVIF recorders",
      "Camera health monitoring: alerts when a camera goes offline, is covered, moved or out of focus, or stops recording",
      "OCR for documents, receipts, IDs and plates",
      "Defect and quality inspection",
      "Dataset labelling and model training",
      "Edge deployment on cameras, Jetson or mobile",
      "Dashboard and alerts for what the cameras see"
    ],
    forWho:
      "Retail, manufacturing, logistics, agriculture, security and healthcare teams with cameras or images and a check that people currently do by eye.",
    steps: [
      { title: "Feasibility", text: "We test your real footage or photos and tell you what accuracy is realistic before you commit." },
      { title: "Data and training", text: "We label a dataset, train and benchmark models, and agree the accuracy target." },
      { title: "Deploy", text: "The model runs in the cloud, on site or on devices, connected to your systems and alerts." },
      { title: "Monitor", text: "We track accuracy in the field and retrain as conditions, products or cameras change." }
    ],
    faqs: [
      { q: "Do we need new cameras?", a: "Often not. Many projects work with existing CCTV or phone cameras; we confirm in the feasibility check." },
      {
        q: "Can you add AI to our existing CCTV system?",
        a: "Usually, yes. A small computer on site, or a cloud service, reads the video from your current Hikvision, Dahua or ONVIF recorder and adds person and vehicle alerts, number plate recognition and camera health checks. The cameras and recorder stay as they are; we check your models and footage first."
      },
      { q: "How much data do you need?", a: "It depends on the task. Some problems start with a few hundred labelled images using pre-trained models; harder ones need more, which we help collect and label." },
      { q: "Can it run without the internet?", a: "Yes. Models can run on edge devices on site and sync results when a connection is available." }
    ],
    relatedWork: [],
    indexed: true
  },
  {
    slug: "product-development",
    title: "Custom Product Development for Startups",
    description:
      "UX4U builds full-stack products with accounts, roles, billing and a handover your team can run. Based in Islamabad.",
    h1: "Product development: from a concept to a working system",
    intro:
      "Most products stall between an idea and something a team opens every day. We scope the offer, build the product, and hand over a system your team can run.",
    whatYouGet: [
      "Scope and offer",
      "Name, pages, and brand",
      "Build through a usable launch",
      "Full-stack product",
      "Roles and permissions",
      "Billing or operations built in",
      "Handover a team can run"
    ],
    forWho:
      "Founders with a concept or a half-built product, and businesses replacing spreadsheets with a system their team opens every day.",
    steps: [
      { title: "Scope", text: "We agree who it is for, what they pay for, and the smallest version worth launching." },
      { title: "Design and build", text: "Screens, data, accounts and roles are built together, with a working preview you can click through every week." },
      { title: "Launch", text: "We set up hosting, email, payments or operations, and move your first real users in." },
      { title: "Handover and support", text: "Your team gets admin access and a written guide. We stay on for fixes and the next round of features." }
    ],
    faqs: [
      { q: "How long does a first version take?", a: "Most first versions take six to twelve weeks, depending on how many roles, payments and integrations it needs. We agree the scope and timeline before work starts." },
      { q: "Do we own the code?", a: "Yes. The code, the data and the accounts are yours, and we hand over access at launch." },
      { q: "Can you take over a product someone else started?", a: "Yes. We review what exists first, then tell you plainly what to keep, fix or rebuild." }
    ],
    relatedWork: ["restromanage", "vakeel-diary"],
    relatedPost: {
      slug: "concept-is-not-a-business",
      label: "A concept is not a business yet"
    },
    indexed: true
  },
  {
    slug: "web-development",
    title: "Web Development Company in Islamabad",
    description:
      "UX4U designs and builds websites and storefronts that are structured for search and ready for ads. See live projects.",
    h1: "Websites and storefronts built to be found",
    intro:
      "We build the pages, the brand and the checkout together, so the site is ready for search and ads on day one.",
    whatYouGet: [
      "Pages and brand",
      "Product or program pages",
      "Account, order and support paths",
      "Structure ready for ads and search"
    ],
    forWho:
      "Businesses that need a site or storefront that brings in enquiries or orders, not just a page that looks finished.",
    steps: [
      { title: "Plan the pages", text: "We map the pages people search for and the path from a visit to an enquiry or order." },
      { title: "Design and build", text: "Brand, layout and copy are built together, fast on phones and structured for search." },
      { title: "Connect", text: "Forms, checkout, WhatsApp, analytics and email go live and are tested end to end." },
      { title: "Launch and improve", text: "We launch, submit the site to Google, and adjust pages based on what visitors actually do." }
    ],
    faqs: [
      { q: "Will the site work well on phones?", a: "Yes. Most visitors arrive on a phone, so every page is designed and tested at phone size first." },
      { q: "Can I edit the content myself?", a: "Yes. You get an editor for pages and posts, so routine changes do not need a developer." },
      { q: "Do you build online stores?", a: "Yes. We build storefronts with product pages, checkout, order emails and the admin your team needs to run them." }
    ],
    relatedWork: ["unimondo", "usa-peptide-depot", "peptide-costa-rica", "battle-born"],
    relatedPost: {
      slug: "launch-is-the-start",
      label: "Launch is the start of the operating work"
    },
    indexed: true
  },
  {
    slug: "seo",
    title: "SEO Services in Islamabad and Pakistan",
    description:
      "SEO on pages that can rank, plus a monthly read on what to change. Technical fixes, page structure and content from UX4U.",
    h1: "SEO for pages that can actually rank",
    intro:
      "Search only works when the pages exist and can be found. We fix the structure first, then build the pages worth ranking.",
    whatYouGet: ["SEO on pages that can rank", "A monthly read on what to change"],
    forWho:
      "Businesses with a site that gets little search traffic, or that rank for the wrong searches and get the wrong enquiries.",
    steps: [
      { title: "Audit", text: "We check indexing, speed, page structure and which searches your pages can realistically win." },
      { title: "Fix the foundations", text: "Technical issues, titles, headings, internal links and structured data are fixed first." },
      { title: "Build pages worth ranking", text: "We write and publish the service, location and answer pages your buyers search for." },
      { title: "Monthly read", text: "Each month you get a short report on rankings, traffic and enquiries, and what we will change next." }
    ],
    faqs: [
      { q: "How soon will we see results?", a: "Technical fixes can show within weeks. New pages usually take three to six months to rank, depending on competition." },
      { q: "Do you guarantee first place on Google?", a: "No. Nobody can honestly guarantee a ranking. We commit to the work, the reporting, and changes based on the data." },
      { q: "Do you also optimise for AI search answers?", a: "Yes. Clear answers, structured data and well-organised pages help both Google and AI assistants cite your site." }
    ],
    relatedWork: ["restromanage", "usa-peptide-depot"],
    indexed: true
  },
  {
    slug: "meta-ads",
    title: "Meta Ads Management",
    description:
      "UX4U runs Meta campaigns and builds the creative around them, pointed at an offer and a page that can convert.",
    h1: "Meta ads built around your offer",
    intro:
      "We build campaigns and creative around one offer, then tune them against what the leads do.",
    whatYouGet: [
      "Meta campaigns and creative around them",
      "A monthly read on what to change"
    ],
    forWho:
      "Businesses with a clear offer that want more enquiries or sales from Facebook and Instagram, and want to know what each one costs.",
    steps: [
      { title: "Offer and tracking", text: "We sharpen the offer, set up the pixel and conversion tracking, and check the landing page." },
      { title: "Creative", text: "We make the images, videos and copy, with several angles to test." },
      { title: "Launch and test", text: "Campaigns start on a set budget; we cut what does not work and scale what does." },
      { title: "Monthly read", text: "You see spend, cost per lead or sale, and what we are changing next." }
    ],
    faqs: [
      { q: "What budget do we need?", a: "It depends on your market and goal. We suggest a starting test budget after the first call, and you pay Meta directly." },
      { q: "Do you make the ad creative?", a: "Yes. Creative is the biggest lever on results, so we make and refresh it as part of the work." },
      { q: "Can you send leads to WhatsApp?", a: "Yes. We can run click-to-WhatsApp, lead forms or landing page campaigns, whichever suits how you sell." }
    ],
    relatedWork: ["unimondo"],
    indexed: true
  },
  {
    slug: "lead-generation",
    title: "B2B Lead Generation Services",
    description:
      "A cleaned list of businesses to contact, built from public business pages, with outreach that says who you are.",
    h1: "Lead lists that become campaigns",
    intro:
      "A list of public emails is not a campaign. It is the raw material for one, and only if you say who you are.",
    whatYouGet: [
      "A cleaned list of businesses to contact, built from public business pages",
      "A monthly read on what to change"
    ],
    forWho:
      "B2B businesses that sell to a defined type of company and need a steady list of the right people to contact.",
    steps: [
      { title: "Define the target", text: "We agree the industry, location and size of the businesses you want to reach." },
      { title: "Build the list", text: "We collect public business details and clean them so you are not writing to dead or duplicate contacts." },
      { title: "Write the outreach", text: "Short, honest messages that say who you are and why you are writing." },
      { title: "Review", text: "Each month we look at replies and meetings, and adjust the target and the message." }
    ],
    faqs: [
      { q: "Where do the contacts come from?", a: "From public business listings and company websites. We do not buy personal data or scrape private profiles." },
      { q: "Is cold outreach allowed?", a: "Rules differ by country. Messages identify you clearly and include a way to opt out, and we follow the rules where your buyers are." },
      { q: "Do you send the emails for us?", a: "We can set up and run the sending, or hand you the list and messages to send from your own tools." }
    ],
    relatedWork: [],
    relatedPost: {
      slug: "what-a-lead-list-is-for",
      label: "What a lead list is for"
    },
    indexed: false
  },
  {
    slug: "business-automation",
    title: "Business Process Automation Services",
    description:
      "UX4U connects the tools you already pay for and removes repeated manual steps: follow-ups, handoffs and reports.",
    h1: "Automation that removes repeated handoffs",
    intro:
      "Work that should not need a person every time: follow-ups, handoffs, reports and tools talking to one another.",
    whatYouGet: [
      "Map repeated steps",
      "Connect tools you already pay for",
      "A quiet system instead of one more spreadsheet"
    ],
    forWho:
      "Teams that copy data between tools, chase follow-ups by hand, or build the same report every week.",
    steps: [
      { title: "Map the work", text: "We list the steps your team repeats and pick the ones that cost the most time." },
      { title: "Connect the tools", text: "Forms, CRM, email, WhatsApp, spreadsheets and payments are connected so data moves on its own." },
      { title: "Add a dashboard", text: "One place to see leads, tasks and numbers, instead of five tabs and a spreadsheet." },
      { title: "Hand over", text: "Your team gets a guide, alerts when something fails, and support when the business changes." }
    ],
    faqs: [
      { q: "Do we need to change the tools we use?", a: "Usually not. We start by connecting what you already pay for and only suggest a change when it saves real time." },
      { q: "What kind of tasks can be automated?", a: "Lead follow-ups, order and invoice emails, reminders, reports, data entry between tools, and team notifications are common examples." },
      { q: "What happens when an automation breaks?", a: "Failures send an alert, and we fix them as part of support." }
    ],
    relatedWork: [],
    relatedPost: {
      slug: "launch-is-the-start",
      label: "Launch is the start of the operating work"
    },
    indexed: true
  }
];

export function getService(slug: string) {
  return servicesCatalog.find((service) => service.slug === slug) || null;
}

export function indexedServices() {
  return servicesCatalog.filter((service) => service.indexed);
}

const SHORT_NAMES: Record<string, string> = {
  "ai-agents": "AI agents & LLM apps",
  "computer-vision": "Computer vision",
  "product-development": "Product development",
  "web-development": "Web development",
  seo: "SEO",
  "meta-ads": "Meta ads",
  "lead-generation": "Lead generation",
  "business-automation": "Business automation"
};

/** Short display name for cards, menus and the footer. */
export function serviceName(service: Pick<Service, "slug" | "title">) {
  return SHORT_NAMES[service.slug] || service.title;
}

/** The meta description without the leading brand name, for card blurbs. */
export function serviceBlurb(service: Pick<Service, "description">) {
  const text = service.description.replace(/^UX4U\s+/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
