/** Reading phone numbers the way people type them. No server dependencies, so the page and the tests use it too. */

export type Channel = "sms" | "whatsapp";

const digitsOf = (text: string) => text.replace(/\D/g, "");

/** The numbers in a free text field such as "0300 1234567, 0321 7654321", as they were typed. */
export function numbersIn(text: string): string[] {
  const found: string[] = [];
  for (const part of String(text || "").split(/[;,|&\n]+|\s(?:or|and)\s/i)) {
    // "0300/1234567" is one number, "0300 1234567 / 0321 7654321" is two: a short start belongs to what follows.
    let start = "";
    for (const piece of part.split("/")) {
      const whole = `${start} ${piece}`.trim();
      if (digitsOf(whole).length < 7) {
        start = whole;
        continue;
      }
      start = "";
      // Two numbers with only a space between them.
      const spaced = digitsOf(whole).length > 15 ? whole.split(/[\s-]+(?=\+|0)/) : [];
      if (spaced.length > 1 && spaced.every((item) => digitsOf(item).length >= 9)) found.push(...spaced);
      else found.push(whole);
    }
  }
  return found;
}

/**
 * One number, ready for the phone. Null when it cannot be right, or when the field holds several.
 * WhatsApp needs the country code: a number starting with 0 is taken as Pakistani. SMS can stay local.
 */
export function cleanNumber(channel: Channel, raw: string): string | null {
  const numbers = numbersIn(raw);
  if (numbers.length !== 1) return null;
  let value = numbers[0].trim();
  const abroad = /^\D*(\+|00)/.test(value);
  // The 0 in "+92 (0)300 1234567" is only dialled inside the country.
  if (abroad) value = value.replace(/\(0\)/, "");
  const digits = digitsOf(value).replace(/^00/, "").replace(/^920+(?=[1-9]\d{8,9}$)/, "92");

  if (channel === "whatsapp") {
    const full = digits.replace(/^0/, "92");
    if (full.startsWith("92") && !/^92[1-9]\d{8,9}$/.test(full)) return null;
    return /^[1-9]\d{7,14}$/.test(full) ? full : null;
  }
  if (digits.length < 7 || digits.length > 15) return null;
  // Without the plus, a phone would dial 92300… as a local number.
  return abroad || /^923\d{9}$/.test(digits) ? `+${digits}` : digits;
}

/** What to tell the person when cleanNumber says no. */
export function numberProblem(channel: Channel, raw: string): string {
  if (numbersIn(raw).length > 1) return "Write one number only. To message several people, send one message at a time.";
  return channel === "whatsapp"
    ? "That WhatsApp number does not look right. Write it like 0300 1234567, or with the country code for another country."
    : "That phone number does not look right.";
}

/** The same phone, whether it was written as 0300…, 92300… or +92300…. */
export function sameNumber(a: string, b: string) {
  const key = (text: string) => cleanNumber("whatsapp", text) ?? cleanNumber("sms", text);
  return key(a) !== null && key(a) === key(b);
}

/** Every usable number in these fields, each once and ready to put in the "To" box. The first field comes first. */
export function numberChoices(channel: Channel, ...fields: string[]): string[] {
  const choices: string[] = [];
  for (const typed of fields.flatMap(numbersIn)) {
    const clean = cleanNumber(channel, typed);
    if (!clean || choices.some((choice) => sameNumber(choice, clean))) continue;
    choices.push(channel === "whatsapp" ? `+${clean}` : clean);
  }
  return choices;
}

/** Digits for a wa.me link, from the first usable number. Empty when there is none. */
export const whatsappDigits = (text: string) => (numberChoices("whatsapp", text)[0] || "").slice(1);
