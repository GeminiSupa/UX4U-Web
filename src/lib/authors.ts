import { SITE_URL } from "./site";

export type Author = {
  slug: string;
  name: string;
  jobTitle: string;
  bio: string;
  /** Public profiles that confirm who the author is (schema.org sameAs). */
  profiles: { label: string; url: string }[];
  knowsAbout: string[];
};

// Journal authors with a public profile page. Facts only; add a photo or more profiles when the author supplies them.
export const authors: Author[] = [
  {
    slug: "omer-farooq",
    name: "Omer Farooq",
    jobTitle: "CEO and full-stack developer at UX4U",
    bio: "Omer Farooq leads UX4U and stays in the code. He sets product scope and architecture and takes ideas from a rough concept to something a customer can use, and writes about usability, product design and building software that people actually use.",
    profiles: [{ label: "LinkedIn", url: "https://www.linkedin.com/in/omer92/" }],
    knowsAbout: ["Website usability", "Mobile app usability", "UX design", "Product development", "Full-stack development", "AI agents"]
  }
];

export function getAuthor(slug: string) {
  return authors.find((author) => author.slug === slug) || null;
}

export function authorByName(name: string) {
  return authors.find((author) => author.name.toLowerCase() === name.trim().toLowerCase()) || null;
}

export const authorUrl = (author: Author) => `${SITE_URL}/authors/${author.slug}`;

/** schema.org Person for bylines and the profile page. */
export function authorPerson(author: Author) {
  return {
    "@type": "Person",
    "@id": `${authorUrl(author)}#person`,
    name: author.name,
    url: authorUrl(author),
    jobTitle: author.jobTitle,
    description: author.bio,
    sameAs: author.profiles.map((profile) => profile.url),
    knowsAbout: author.knowsAbout,
    worksFor: { "@type": "Organization", name: "UX4U", url: SITE_URL }
  };
}
