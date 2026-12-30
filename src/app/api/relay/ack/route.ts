import { ackMessage, bearerToken, deviceByToken } from "@/lib/relay";

// The phone reports whether a message went out. Bearer token from pairing.
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  let device;
  try {
    device = await deviceByToken(bearerToken(request));
  } catch (error) {
    console.error(error);
    return json({ error: "The dashboard is busy. Try again soon." }, 503);
  }
  if (!device) return json({ error: "Pair this phone again in the dashboard." }, 401);
  const raw = await request.text().catch(() => "");
  if (raw.length > 1000) return json({ error: "Bad request" }, 400);
  let body: { id?: string; ok?: boolean; error?: string } | null;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  const id = String(body?.id || "");
  if (!id) return json({ error: "Which message?" }, 400);
  const done = await ackMessage(device.id, id, body?.ok === true, String(body?.error || ""));
  return json({ ok: done });
}
