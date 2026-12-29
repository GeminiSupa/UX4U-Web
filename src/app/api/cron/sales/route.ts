import { salesTurn } from "@/lib/sales/engine";

// Called every hour by Vercel Cron (see vercel.json), as 24 daily entries so every Vercel plan accepts it.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await salesTurn());
}
