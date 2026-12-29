import "server-only";
import nodemailer from "nodemailer";
import { COMPANY_EMAIL, COMPANY_NAME } from "./site";

/**
 * Outgoing email. Two ways to connect it, first match wins:
 * 1. SMTP_USER + SMTP_PASS: the studio's own mailbox (Namecheap Private Email unless SMTP_HOST says otherwise).
 * 2. RESEND_API_KEY + RESEND_FROM: Resend, which needs the domain verified there first.
 */
/** `uncertain`: the connection broke after the message was handed over, so it may have arrived. `refused`: the address itself was turned down. */
export type Delivery = { ok: true; id: string } | { ok: false; error: string; uncertain?: boolean; refused?: boolean };
export type Email = {
  to: string;
  subject: string;
  text: string;
  /** Designed version. Mail apps that cannot show it use `text`. */
  html?: string;
  /** Name shown as the sender. The address stays the studio mailbox. */
  fromName?: string;
  replyTo?: string;
  /** Message-ID of the email being answered, so mail apps keep the conversation together. */
  inReplyTo?: string;
  idempotencyKey?: string;
  /** The rest is only used for SMTP. */
  messageId?: string;
  references?: string[];
  headers?: Record<string, string>;
};
export type SmtpSettings = { host: string; port: number; user: string; pass: string; from: string };

const ADDRESS = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export function isEmailAddress(value: string) {
  return ADDRESS.test(value);
}

function smtpSettings(): SmtpSettings | null {
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  if (!user || !pass) return null;
  const host = (process.env.SMTP_HOST || "mail.privateemail.com").trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  return { host, port, user, pass, from: process.env.SMTP_FROM || `${COMPANY_NAME} <${user}>` };
}

function resendSettings() {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  return key && from ? { key, from } : null;
}

export function emailConfigured() {
  return Boolean(smtpSettings() || resendSettings());
}

/** What the dashboard shows about the connection. Never includes a secret. */
export function emailStatus(): { connected: boolean; from: string; missing: string[] } {
  const active = smtpSettings() || resendSettings();
  if (active) return { connected: true, from: active.from, missing: [] };
  return { connected: false, from: COMPANY_EMAIL, missing: ["SMTP_USER", "SMTP_PASS"].filter((name) => !process.env[name]) };
}

/** The sender with another display name, on the same address. */
function sender(from: string, name?: string) {
  if (!name) return from;
  const address = from.match(/<([^<>]+)>/)?.[1] || from;
  return `"${name.replace(/["\\\r\n]/g, "")}" <${address.trim()}>`;
}

function smtpProblem(error: unknown) {
  const code = (error as { code?: string })?.code || "";
  if (code === "EAUTH") return "The mailbox refused the sign-in. Check SMTP_USER and SMTP_PASS.";
  if (code === "EENVELOPE") return "The mail server refused that address.";
  if (["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ECONNREFUSED"].includes(code)) {
    return "Could not reach the mail server. Check SMTP_HOST and SMTP_PORT.";
  }
  return "The mail server did not accept the message.";
}

/** A connection lost midway says nothing about the message, unless it clearly broke before anything was handed over. */
function maybeDelivered(error: unknown) {
  const { code = "", responseCode, message = "" } = error as { code?: string; responseCode?: number; message?: string };
  if (responseCode || ["EAUTH", "EDNS", "EENVELOPE", "ETLS", "EREQUIRETLS"].includes(code)) return false;
  return !/connection timeout|greeting never|refused|notfound|unreach|certificate/i.test(message);
}

/** Sends through one given mailbox. Never throws. */
export async function viaSmtp(settings: SmtpSettings, mail: Email): Promise<Delivery> {
  const secure = settings.port === 465;
  const local = settings.host === "localhost" || settings.host === "127.0.0.1";
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure,
    // Never send the mailbox password over an unencrypted connection.
    requireTLS: !secure && !local,
    auth: { user: settings.user, pass: settings.pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000
  });
  try {
    const info = await transport.sendMail({
      from: sender(settings.from, mail.fromName),
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      replyTo: mail.replyTo,
      ...(mail.messageId ? { messageId: mail.messageId } : {}),
      ...(mail.headers ? { headers: mail.headers } : {}),
      ...(mail.inReplyTo ? { inReplyTo: mail.inReplyTo, references: mail.references || [mail.inReplyTo] } : {})
    });
    return { ok: true, id: info.messageId || "" };
  } catch (error) {
    console.error("SMTP send failed", (error as { code?: string })?.code, (error as { responseCode?: number })?.responseCode);
    const detail = error as { code?: string; command?: string; responseCode?: number };
    return {
      ok: false,
      error: smtpProblem(error),
      uncertain: maybeDelivered(error),
      // 550, 551 and 553 while naming the recipient: that mailbox does not exist or is closed.
      refused: detail?.code === "EENVELOPE" && detail.command === "RCPT TO" && [550, 551, 553].includes(detail.responseCode || 0)
    };
  } finally {
    transport.close();
  }
}

async function viaResend(settings: NonNullable<ReturnType<typeof resendSettings>>, mail: Email): Promise<Delivery> {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.key}`,
        "Content-Type": "application/json",
        ...(mail.idempotencyKey ? { "Idempotency-Key": mail.idempotencyKey.slice(0, 256) } : {})
      },
      body: JSON.stringify({
        from: sender(settings.from, mail.fromName),
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
        ...(mail.html ? { html: mail.html } : {}),
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
        ...(mail.inReplyTo ? { headers: { "In-Reply-To": mail.inReplyTo, References: mail.inReplyTo } } : {})
      }),
      signal: AbortSignal.timeout(15000)
    });
    const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (response.ok) return { ok: true, id: data.id || "" };
    return { ok: false, error: data.message?.slice(0, 200) || "Resend refused the message." };
  } catch {
    return { ok: false, error: "Could not reach Resend." };
  }
}

/** Sends one email and says why when it fails. Never throws. */
export async function deliverEmail(mail: Email): Promise<Delivery> {
  const to = mail.to.trim();
  if (!isEmailAddress(to)) return { ok: false, error: "That email address is not valid." };
  const clean = { ...mail, to, subject: mail.subject.replace(/[\r\n]+/g, " ").slice(0, 200) };
  const smtp = smtpSettings();
  if (smtp) return viaSmtp(smtp, clean);
  const resend = resendSettings();
  if (resend) return viaResend(resend, clean);
  return { ok: false, error: "Email is not connected yet." };
}

/** For alerts, where the caller only needs to know whether it went out. */
export async function sendEmail(mail: Email) {
  return (await deliverEmail(mail)).ok;
}
