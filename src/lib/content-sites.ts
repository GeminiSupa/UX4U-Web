/** Other websites whose articles are written in this dashboard. Shared with the browser, so no keys here. */

export type ContentSite = {
  id: string;
  name: string;
  url: string;
  languages: { id: string; label: string; rtl?: boolean }[];
  topics: { id: string; label: string }[];
  /** Shown in the SEO tips as an example of a link that works on that site. */
  linkExample: string;
  /** What a person must check before publishing. */
  review: string;
};

export const CONTENT_SITES: ContentSite[] = [
  {
    id: "mindease",
    name: "MindEase",
    url: "https://www.mindeasetherapy.online",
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
    review: "This is legal content. Have an advocate check the law, fees and time limits before you publish."
  }
];

export function contentSite(id: unknown): ContentSite | null {
  return CONTENT_SITES.find((site) => site.id === id) || null;
}
