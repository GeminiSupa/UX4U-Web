import { bearerToken, claimForDevice, deviceByToken, touchDevice } from "@/lib/relay";

// The phone polls this to pick up messages to send. Bearer token from pairing.
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const device = await deviceByToken(bearerToken(request));
  if (!device) return json({ error: "Pair this phone again in the dashboard." }, 401);
  await touchDevice(device.id, request.headers.get("x-app-version") || undefined);
  const messages = await claimForDevice(device.id);
  return json({ ok: true, messages });
}
