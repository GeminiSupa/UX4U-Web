import { NextResponse } from "next/server";
import { admin } from "@/lib/supabase";
import { unsubscribeToken } from "@/lib/autopilot";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const email = (url.searchParams.get("email") || "").trim().toLowerCase();
  const token = url.searchParams.get("token") || "";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !token || token !== unsubscribeToken(email)) {
    return new NextResponse("This unsubscribe link is invalid or expired.", { status: 400 });
  }
  const { error } = await admin().from("email_suppressions").upsert({ email, reason: "unsubscribe" });
  if (error) return new NextResponse("We could not save your preference. Please reply STOP to the email.", { status: 500 });
  await admin().from("leads").update({ consent_status: "do_not_contact" }).ilike("emails", `%${email}%`);
  return new NextResponse("You have been unsubscribed from UX4U outreach.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
