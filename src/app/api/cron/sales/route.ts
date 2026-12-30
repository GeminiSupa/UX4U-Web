import { checkMailbox } from "@/lib/mailbox";
import { salesTurn } from "@/lib/sales/engine";

// Called every hour by Vercel Cron (see vercel.json), as 24 daily entries so every Vercel plan accepts it.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // The studio inbox first: a company that wrote to us gets no more first emails.
  const started = Date.now();
  const mailbox = await checkMailbox(300);
  return Response.json({ mailbox, sales: await salesTurn(270000 - (Date.now() - started)) });
}
