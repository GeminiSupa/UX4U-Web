import { COMPANY_ADDRESS, COMPANY_EMAIL, COMPANY_LEGAL_NAME, COMPANY_NAME, COMPANY_REGISTRATION_LINE, SITE_URL } from "./site";

/** Who signs every email to a job applicant. */
export const HR_SIGNER = { name: "Ayesha Siddiqua", title: "HR Manager" } as const;
export const HR_FROM_NAME = `${HR_SIGNER.name}, ${COMPANY_NAME}`;
export const HR_SIGNATURE = `Kind regards,\n${HR_SIGNER.name}\n${HR_SIGNER.title}, ${COMPANY_NAME}\n${COMPANY_EMAIL}`;

/** A gap a template leaves for the sender, such as [Add date]. Emails with one left in are not sent. */
export function unfilledGap(text: string) {
  return text.match(/\[Add [^\]\n]{1,80}\]/i)?.[0] || "";
}

function escape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Escapes text and turns web addresses into links. */
function inline(text: string) {
  return text
    .split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/)
    .map((part, index) => (index % 2 ? `<a href="${escape(part)}" style="color:#0f7a56;text-decoration:underline">${escape(part)}</a>` : escape(part)))
    .join("");
}

const DETAIL = /^([A-Z][A-Za-z ]{1,24}): (\S.*)$/;
const TEXT = "margin:0 0 16px;font-size:16px;line-height:1.6;color:#26302c";

/** One paragraph of the message: a details table, a bullet list, or text. */
function block(paragraph: string) {
  const lines = paragraph.split("\n").map((line) => line.trim());
  const details = lines.map((line) => line.match(DETAIL));
  if (lines.length > 1 && details.every(Boolean)) {
    const rows = details
      .map((match, index) => {
        const line = index ? "border-top:1px solid #dde3e0;" : "";
        return `<tr><td style="${line}padding:10px 16px;font-size:14px;line-height:1.5;color:#5c6863;width:34%;vertical-align:top">${escape(match![1])}</td><td style="${line}padding:10px 16px 10px 0;font-size:15px;line-height:1.5;color:#0b1210;font-weight:600;vertical-align:top;overflow-wrap:anywhere;word-break:break-word">${inline(match![2])}</td></tr>`;
      })
      .join("");
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#f3f6f5;border-radius:10px">${rows}</table>`;
  }
  if (lines.every((line) => line.startsWith("- "))) {
    return `<ul style="margin:0 0 16px;padding:0 0 0 22px;color:#26302c">${lines.map((line) => `<li style="margin:0 0 6px;font-size:16px;line-height:1.6">${inline(line.slice(2))}</li>`).join("")}</ul>`;
  }
  return `<p style="${TEXT}">${lines.map(inline).join("<br>")}</p>`;
}

/** The studio's HR email: logo, message, signature and company details. Tables and inline styles, because mail apps need them. */
export function hrEmailHtml(body: string) {
  const content = body.replace(/\r\n/g, "\n").trim().split(/\n\s*\n/).filter(Boolean).map(block).join("");
  const host = SITE_URL.replace(/^https?:\/\//, "");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#e9edeb">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9edeb"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:'Segoe UI',Helvetica,Arial,sans-serif">
<tr><td style="background:#0b1210;padding:22px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td><a href="${SITE_URL}" style="text-decoration:none;color:#ffffff;font-size:22px;font-weight:700"><img src="${SITE_URL}/logo-on-dark.png" width="112" height="34" alt="${COMPANY_NAME}" style="display:block;border:0;width:112px;height:34px;color:#ffffff"></a></td>
<td align="right" style="font-size:13px;color:#b9c5c0">Careers</td>
</tr></table></td></tr>
<tr><td style="padding:32px 28px 12px">${content}</td></tr>
<tr><td style="padding:0 28px 32px;font-size:15px;line-height:1.5;color:#26302c">
<p style="margin:0 0 14px;font-size:16px">Kind regards,</p>
<p style="margin:0;font-size:17px;font-weight:700;color:#0b1210">${HR_SIGNER.name}</p>
<p style="margin:2px 0 8px;color:#5c6863">${HR_SIGNER.title}, ${COMPANY_NAME}</p>
<p style="margin:0;font-size:14px"><a href="mailto:${COMPANY_EMAIL}" style="color:#0f7a56;text-decoration:none">${COMPANY_EMAIL}</a> &nbsp;·&nbsp; <a href="${SITE_URL}" style="color:#0f7a56;text-decoration:none">${host}</a></p>
</td></tr>
<tr><td style="border-top:1px solid #e3e8e6;padding:18px 28px;font-size:12px;line-height:1.6;color:#6a7571">${COMPANY_LEGAL_NAME} · ${COMPANY_ADDRESS}<br>${COMPANY_REGISTRATION_LINE}<br>You are receiving this because you applied for a role at ${COMPANY_NAME}.</td></tr>
</table></td></tr></table>
</body></html>`;
}

export function hrEmailText(body: string) {
  return `${body.replace(/\r\n/g, "\n").trim()}\n\n${HR_SIGNATURE}`;
}
