import { bearerToken, claimForDevice, deviceByToken, touchDevice } from "@/lib/relay";

// The phone polls this to pick up messages to send. Bearer token from pairing.
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const version = request.headers.get("x-app-version") || "";
  try {
    const device = await deviceByToken(bearerToken(request));
    // The phone forgets its link on a 401, so this answer is only for a phone that really is not linked.
    if (!device) return json({ error: "Pair this phone again in the dashboard." }, 401);
    await touchDevice(device.id, version);
    return json({ ok: true, messages: await claimForDevice(device.id, version) });
  } catch (error) {
    console.error(error);
    return json({ error: "The dashboard is busy. Try again soon." }, 503);
  }
}
