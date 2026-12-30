/**
 * Scores a contact form message. Three points or more goes to the Spam tab, where a person can still find it.
 * Nothing is refused, so a mistake here never loses a customer.
 * The studio sells SEO and builds finance apps, so those words alone never count against anyone.
 */
export type SpamInput = {
  name: string;
  email: string;
  company: string;
  message: string;
  /** Hidden field that people never see. */
  trap: string;
  /** Milliseconds between opening the page and sending; null when the browser did not say. */
  elapsed: number | null;
};

const FRAUD: [RegExp, string][] = [
  [/\b(next of kin|unclaimed (funds?|inheritance|estate)|dormant account|late (client|husband)'?s? (estate|funds?|deposit))\b/i, "inheritance scam wording"],
  [/\b(low[- ]interest loans?|loan offers?|offer(ing)? (you )?(a )?(business |personal )?loans?)\b/i, "loan offer"],
  [/\b(guaranteed (profits?|returns?|income)|double your (money|bitcoin|investment)|(daily|weekly) (profits?|returns?) of)\b/i, "guaranteed profit claim"],
  [/\b(recover (your )?(lost|stolen) (crypto|bitcoin|funds|money)|(crypto|bitcoin|funds) recovery (expert|agent|service))\b/i, "money recovery scam wording"],
  [/\b(buy|cheap|real) (instagram |facebook |tiktok |youtube )?(followers|likes|viagra|cialis)\b/i, "selling followers or pills"]
];

/** Someone selling to the studio. Weak signs need company: customers also write "I found your website". */
const PITCHES: [RegExp, number, string][] = [
  [/\b(we|i) (can|will|could) (help you )?(to )?(rank|boost|increase|improve|grow) your (website|site|traffic|rankings?|google|online)/i, 3, "sales pitch to us"],
  [/\b(guest posts?|link insertions?|sponsored (posts?|articles?)|(targeted|verified) email lists?)\b/i, 2, "guest post or list selling"],
  [/\bdear (webmaster|website owner|site owner|business owner)\b/i, 2, "addressed to the website owner"],
  [/\b((visited|came across|checked|reviewed|reviewing|looking at|found) your (website|site)|ux4u\.(site|online))\b/i, 1, "mentions our website"]
];

const SHORT_LINKS = /\b(bit\.ly|tinyurl\.com|t\.me|cutt\.ly|is\.gd|rb\.gy|shorturl\.at|goo\.su|telegra\.ph)\b/i;

/** Machine-made names such as "WhKqTzRbLmXp": capitals scattered inside one long word. */
function gibberish(value: string) {
  return value.split(/\s+/).some((word) => /^[A-Za-z]{10,}$/.test(word) && (word.match(/[a-z][A-Z]/g) || []).length >= 3);
}

export function spamCheck(input: SpamInput): { spam: boolean; reason: string } {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(reason);
  };
  const { message } = input;

  if (input.trap) add(3, "filled in a hidden field");
  if (input.elapsed === null) add(1, "no page timing");
  else if (input.elapsed < 3000) add(2, "sent within 3 seconds");

  if (/https?:|www\./i.test(input.name)) add(3, "link in the name");
  if (gibberish(input.name) || gibberish(message)) add(3, "random letters");
  if (/<a\s|\[url[=\]]/i.test(message)) add(3, "link code in the message");

  const links = (message.match(/https?:\/\/|www\./gi) || []).length;
  if (links >= 3) add(2, `${links} links`);
  if (SHORT_LINKS.test(message)) add(2, "shortened or Telegram link");

  for (const [pattern, reason] of FRAUD) if (pattern.test(message)) add(3, reason);
  for (const [pattern, points, reason] of PITCHES) if (pattern.test(message)) add(points, reason);

  return { spam: score >= 3, reason: reasons.join(", ").slice(0, 200) };
}

/** Why an email belongs in the Spam tab, or "". Only used for people who never wrote before. `headers` is the raw header text. */
export function mailSpamReason(name: string, email: string, text: string, headers: string) {
  if (/^x-spam-(flag|status):[ \t]*yes/im.test(headers)) return "marked by the mail provider";
  // Signatures are full of links, so in an email they count for nothing. The form's timing check does not apply either.
  const message = text.replace(/\b(https?:\/\/|www\.)\S+/gi, "");
  const check = spamCheck({ name, email, company: "", message, trap: "", elapsed: Infinity });
  return check.spam ? check.reason : "";
}
