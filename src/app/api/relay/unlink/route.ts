import { bearerToken, deviceByToken, revokeDevice } from "@/lib/relay";

// "Unlink this phone" in the app: the dashboard stops listing the phone and its token stops working.
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const device = await deviceByToken(bearerToken(request));
    if (!device) return json({ error: "This phone is not linked." }, 401);
    if (await revokeDevice(device.id)) return json({ ok: true });
  } catch (error) {
    console.error(error);
  }
  return json({ error: "The dashboard is busy. Try again soon." }, 503);
}
