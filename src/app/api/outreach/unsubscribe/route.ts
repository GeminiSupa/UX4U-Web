import { timingSafeEqual } from "node:crypto";
import { admin } from "@/lib/supabase";
import { unsubscribeToken } from "@/lib/autopilot";
import { stopWriting } from "@/lib/sales/store";

export const dynamic = "force-dynamic";

/** The address, when the link is one we made. */
function addressFrom(request: Request) {
  const url = new URL(request.url);
  const email = (url.searchParams.get("email") || "").trim().toLowerCase();
  const token = Buffer.from(url.searchParams.get("token") || "");
  const expected = Buffer.from(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? unsubscribeToken(email) : "");
  return expected.length > 0 && token.length === expected.length && timingSafeEqual(token, expected) ? email : "";
}

function page(message: string, status = 200, button = false) {
  const form = button ? `<form method="post"><button style="font:inherit;padding:.7rem 1.4rem;border:0;border-radius:999px;background:#0b1210;color:#fff;cursor:pointer">Stop emails</button></form>` : "";
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>UX4U emails</title></head><body style="font:1rem/1.6 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.25rem;color:#0b1210"><p>${message}</p>${form}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } }
  );
}

const BAD_LINK = "This unsubscribe link is not complete. Please reply STOP to the email instead.";

/** Asks first: mail scanners open every link, and must not unsubscribe people who did not ask. */
export async function GET(request: Request) {
  return addressFrom(request) ? page("Stop all outreach emails from UX4U to this address?", 200, true) : page(BAD_LINK, 400);
}

/** The button above, and the one-click unsubscribe button of mail apps (RFC 8058). */
export async function POST(request: Request) {
  const email = addressFrom(request);
  if (!email) return page(BAD_LINK, 400);
  const { error } = await admin().from("email_suppressions").upsert({ email, reason: "unsubscribe" });
  if (error) return page("We could not save your wish. Please reply STOP to the email.", 500);
  await admin().from("leads").update({ consent_status: "do_not_contact" }).ilike("emails", `%${email.replace(/[\\%_]/g, "\\$&")}%`);
  // The wish itself is saved above. This part only exists once supabase/sales.sql has been run.
  await stopWriting([email], "unsubscribe").catch(() => null);
  return page("Done. UX4U will not send outreach to this address again.");
}
