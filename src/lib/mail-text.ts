// Emails come from strangers, so every step here must stay fast on hostile input: no nested or open-ended repeats.

/** Splits an email answer into what the person wrote and the older conversation quoted under it. */
export function splitQuoted(body: string): { text: string; quoted: string } {
  const marks = [
    /^On [^\n]{4,200}(\n[^\n]{0,200})?wrote:[ \t]{0,20}$/m,
    /^-{2,10} ?(Original Message|Forwarded message) ?-{2,10}/im,
    /^_{10,80}\n{1,3}From:/m,
    /^From: [^\n]{1,300}\n(Sent|Date): /m,
    /^>/m
  ];
  const starts = marks.map((mark) => body.search(mark)).filter((index) => index >= 0);
  const cut = starts.length ? Math.min(...starts) : -1;
  if (cut < 0) return { text: body.trim(), quoted: "" };
  const text = body.slice(0, cut).trim();
  // Written below the quote: show everything rather than hide the answer.
  return text ? { text, quoted: body.slice(cut).trim() } : { text: body.trim(), quoted: "" };
}

function withoutElement(html: string, tag: string) {
  const lower = html.toLowerCase();
  let result = "";
  let from = 0;
  for (;;) {
    const open = lower.indexOf(`<${tag}`, from);
    if (open < 0) return result + html.slice(from);
    result += html.slice(from, open);
    const close = lower.indexOf(`</${tag}`, open);
    if (close < 0) return result;
    from = close;
  }
}

/** Readable text from an email that only has an HTML version. The result is always shown as plain text. */
export function htmlToText(html: string) {
  const entities: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
  return ["head", "style", "script"]
    .reduce(withoutElement, html.slice(0, 500_000))
    .replace(/[ \t\r\n]+/g, " ")
    .replace(/<br ?\/?>|<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^<>]*>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => entities[name])
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
