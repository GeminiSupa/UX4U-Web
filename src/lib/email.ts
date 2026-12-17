import "server-only";

/** Sends one email through Resend. Returns false (without throwing) when email is not configured or fails. */
export async function sendEmail({ to, subject, text, idempotencyKey }: { to: string; subject: string; text: string; idempotencyKey?: string }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!key || !from || !to.includes("@")) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 256) } : {})
      },
      body: JSON.stringify({ from, to: [to], subject: subject.slice(0, 200), text }),
      signal: AbortSignal.timeout(15000)
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}
