import { findOpportunities } from "@/lib/opportunities";

// Called four times a day by Vercel Cron (see vercel.json), as four daily entries so every Vercel plan accepts it.
// The number of checks chosen in Search settings decides which of these calls really search.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await findOpportunities(true));
}
