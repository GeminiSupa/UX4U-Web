import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";

/**
 * ICE servers for the Home Cam proof of concept.
 * STUN lets most devices connect directly. When a network blocks that (many 4G and office networks),
 * video has to go through a TURN relay, which needs credentials:
 * - Cloudflare TURN: CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_KEY_API_TOKEN (short-lived credentials per request)
 * - Any other TURN server: TURN_URLS (comma separated) + TURN_USERNAME + TURN_CREDENTIAL
 *
 * TURN credentials are only issued to signed-in owners.
 */

type IceServer = { urls: string | string[]; username?: string; credential?: string };

const STUN_ONLY: IceServer[] = [
  { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }
];

// A camera asks once when it starts and may then run all day.
const TTL_SECONDS = 24 * 60 * 60;

async function cloudflareServers(keyId: string, token: string): Promise<IceServer[] | null> {
  const res = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: TTL_SECONDS }),
      cache: "no-store"
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { iceServers?: IceServer[] };
  return Array.isArray(data.iceServers) && data.iceServers.length ? data.iceServers : null;
}

export async function GET() {
  const user = await currentUser();
  if (user?.role !== "owner") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let iceServers: IceServer[] | null = null;

  const cfKey = process.env.CLOUDFLARE_TURN_KEY_ID;
  const cfToken = process.env.CLOUDFLARE_TURN_KEY_API_TOKEN;
  if (cfKey && cfToken) {
    iceServers = await cloudflareServers(cfKey, cfToken).catch(() => null);
  }

  const urls = process.env.TURN_URLS?.split(",").map((u) => u.trim()).filter(Boolean);
  if (!iceServers && urls?.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers = [
      ...STUN_ONLY,
      { urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL }
    ];
  }

  return NextResponse.json(
    { iceServers: iceServers ?? STUN_ONLY, relay: Boolean(iceServers) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
