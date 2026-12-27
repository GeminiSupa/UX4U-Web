import { redeemPairing } from "@/lib/relay";

// The phone calls this once, with the code the owner read to it, and gets a token back.
// Called by the phone app (not the browser), so there is no same-origin check.
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const raw = await request.text().catch(() => "");
  if (raw.length > 500) return json({ error: "Bad request" }, 400);
  let body: { code?: string; app_version?: string } | null;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  const code = String(body?.code || "");
  if (code.replace(/[^A-Za-z0-9]/g, "").length !== 8) {
    return json({ error: "Enter the 8-character code from the dashboard." }, 400);
  }
  const result = await redeemPairing(code, String(body?.app_version || ""));
  if (!result) {
    return json({ error: "That code is wrong or has expired. Make a new one in the dashboard." }, 400);
  }
  return json({ ok: true, token: result.token, device_id: result.deviceId, name: result.name });
}
