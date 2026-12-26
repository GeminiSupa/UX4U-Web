import "server-only";

/**
 * WhatsApp alerts for the team through Meta's WhatsApp Cloud API. See WHATSAPP.md.
 * Meta only lets a business start a chat with a template it has approved, so the wording lives there:
 * {{1}} is who wrote and {{2}} is what it is about.
 */
const GRAPH = "https://graph.facebook.com/v27.0";
const MOST_NUMBERS = 5;

function settings() {
  return {
    phoneId: (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
    token: (process.env.WHATSAPP_TOKEN || "").trim(),
    template: (process.env.WHATSAPP_TEMPLATE || "new_inquiry").trim(),
    lang: (process.env.WHATSAPP_TEMPLATE_LANG || "en").trim(),
    to: (process.env.WHATSAPP_ALERT_TO || "")
      .split(",")
      .map((number) => number.replace(/\D/g, "").replace(/^00/, ""))
      .filter(Boolean)
      .slice(0, MOST_NUMBERS)
  };
}

const ending = (number: string) => `the number ending ${number.slice(-4)}`;

/** What an owner needs to know: whether alerts can be sent, to whom, and what is missing. */
export function whatsappStatus() {
  const { phoneId, token, to } = settings();
  const missing = [
    phoneId ? "" : "WHATSAPP_PHONE_NUMBER_ID",
    token ? "" : "WHATSAPP_TOKEN",
    to.length ? "" : "WHATSAPP_ALERT_TO"
  ].filter(Boolean);
  return { connected: !missing.length, missing, to: to.map(ending) };
}

function reason(code: number | undefined, message: string | undefined, status: number) {
  const { template, lang } = settings();
  if (code === 190) return "The WhatsApp key has expired or was removed. Create a new one and replace WHATSAPP_TOKEN.";
  if (code === 10 || code === 200) return "The WhatsApp key is not allowed to send messages. It needs the whatsapp_business_messaging permission.";
  if (code === 131030) return "The test number may only write to numbers added in the Meta app. Add this one under API Setup.";
  if (code === 131026) return "WhatsApp could not deliver to this number. Check that it uses WhatsApp.";
  if (code === 131042) return "Meta reports a payment problem. Check billing in WhatsApp Manager.";
  if (code === 132000) return `The template "${template}" needs exactly two variables, {{1}} and {{2}}.`;
  if (code === 132001) return `Meta has no approved template "${template}" in the language "${lang}".`;
  if (code === 132015) return `Meta paused the template "${template}".`;
  return `WhatsApp refused it: ${String(message || `error ${status}`).slice(0, 200)}`;
}

/** Visitors write these words. One line each, so they always fit the template. */
const line = (value: string, fallback: string) => value.replace(/\s+/g, " ").trim().slice(0, 100) || fallback;

async function sendTo(number: string, who: string, about: string): Promise<string> {
  const { phoneId, token, template, lang } = settings();
  // A local number such as 0300... would reach nobody, or a stranger in another country.
  if (!/^[1-9]\d{7,14}$/.test(number)) return "Write it with the country code, for example 923001234567.";
  try {
    const response = await fetch(`${GRAPH}/${encodeURIComponent(phoneId)}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: number,
        type: "template",
        template: {
          name: template,
          language: { code: lang },
          components: [{ type: "body", parameters: [line(who, "Someone"), line(about, "a project")].map((text) => ({ type: "text", text })) }]
        }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const reply = (await response.json().catch(() => null)) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } } | null;
    return response.ok && reply?.messages?.[0]?.id ? "" : reason(reply?.error?.code, reply?.error?.message, response.status);
  } catch {
    return "WhatsApp did not answer.";
  }
}

/** Sends the alert to every number in WHATSAPP_ALERT_TO. Does nothing until it is set up. */
export async function sendWhatsAppAlert(who: string, about: string): Promise<{ sent: number; problems: string[] }> {
  if (!whatsappStatus().connected) return { sent: 0, problems: [] };
  const { to } = settings();
  const replies = await Promise.all(to.map(async (number) => ({ number, problem: await sendTo(number, who, about) })));
  const problems = replies.filter((reply) => reply.problem).map((reply) => `${ending(reply.number)}: ${reply.problem}`);
  return { sent: replies.length - problems.length, problems };
}
