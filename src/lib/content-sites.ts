/** Other websites whose articles are written in this dashboard. Shared with the browser, so no keys here. */

export type ContentSite = {
  id: string;
  name: string;
  url: string;
  /** Tile that marks the website in the dashboard. */
  initials: string;
  color: string;
  text: string;
  languages: { id: string; label: string; rtl?: boolean }[];
  topics: { id: string; label: string }[];
  /** Shown in the SEO tips as an example of a link that works on that site. */
  linkExample: string;
  /** The website shows the summary at the top and refuses an article without one. */
  needsSummary?: boolean;
  /** What a person must check before publishing. */
  review: string;
};

export const CONTENT_SITES: ContentSite[] = [
  {
    id: "mindease",
    name: "MindEase",
    url: "https://www.mindeasetherapy.online",
    initials: "ME",
    color: "#0f766e",
    text: "#ffffff",
    // Languages and topics must match app/blog/languages.ts and app/therapy/topics.ts in MindEase.
    languages: [
      { id: "en", label: "English" },
      { id: "ur", label: "Urdu", rtl: true },
      { id: "ur-Latn", label: "Roman Urdu" },
      { id: "zh-Hans", label: "Chinese" },
      { id: "ja", label: "Japanese" }
    ],
    topics: [
      { id: "anxiety", label: "Anxiety and panic" },
      { id: "depression", label: "Depression and low mood" },
      { id: "relationships", label: "Relationships and marriage" },
      { id: "child-and-family", label: "Children, teens and families" },
      { id: "stress-and-burnout", label: "Stress and burnout" },
      { id: "trauma-and-grief", label: "Trauma and grief" },
      { id: "ocd", label: "OCD and unwanted thoughts" },
      { id: "anger-management", label: "Anger management" },
      { id: "postnatal-depression", label: "Depression after having a baby" },
      { id: "sexual-health", label: "Sexual and intimacy problems" },
      { id: "porn-addiction", label: "Pornography and compulsive habits" }
    ],
    linkExample: "[online therapists](/therapists)",
    review: "This is health content. Have a clinician check it before you publish."
  },
  {
    id: "vakeeldiary",
    name: "Vakeel Diary",
    // With www: the address without it redirects, and a redirect would drop the key.
    url: "https://www.vakeeldiary.com",
    initials: "VD",
    color: "#1b3a6b",
    text: "#ffb454",
    // Languages and topics must match lib/blog-topics.ts and the content endpoint in Vakeel Diary.
    languages: [
      { id: "en", label: "English" },
      { id: "ur", label: "Urdu", rtl: true }
    ],
    // Without a topic an article is listed under "Running a law practice".
    topics: [
      { id: "courts", label: "Courts and procedure" },
      { id: "rights", label: "Legal guides for everyone" },
      { id: "diary", label: "Vakeel Diary" },
      { id: "practice", label: "Running a law practice" },
      { id: "opinion", label: "Opinion and essays" }
    ],
    linkExample: "[find a lawyer](/lawyers)",
    needsSummary: true,
    review: "This is legal content. Have an advocate check the law, fees and time limits before you publish."
  }
];

export function contentSite(id: unknown): ContentSite | null {
  return CONTENT_SITES.find((site) => site.id === id) || null;
}

/** UX4U's own blog. Its posts live in another table and need no key, so it is not a ContentSite. */
export const HOME_SITE = { id: "ux4u", name: "UX4U", url: "https://www.ux4u.site", initials: "UX", color: "#0b1210", text: "#c8f04a" };

/** Every website this dashboard writes for, in the order they are shown. */
export const POST_SITES = [HOME_SITE, ...CONTENT_SITES].map(({ id, name, url, initials, color, text }) => ({
  id,
  name,
  url,
  host: url.replace(/^https?:\/\/(www\.)?/, ""),
  initials,
  color,
  text
}));

/** Name and colours of a website. An empty id means UX4U. */
export const siteFace = (id: string) => POST_SITES.find((site) => site.id === (id || HOME_SITE.id)) || POST_SITES[0];
