import { NextResponse, type NextRequest } from "next/server";
import { isSignalMessage, normalizeRoomCode } from "@/lib/cam/protocol";

/**
 * Development-only signaling relay for the Home Cam proof of concept. It keeps messages in this
 * server process's memory, which works under `next dev` but not across serverless instances, so
 * production uses Supabase Realtime instead and this route answers 404 there.
 */

type Stored = { id: number; at: number; msg: unknown };
type Room = { last: number; messages: Stored[] };

const KEEP_MS = 2 * 60 * 1000;
const MAX_PER_ROOM = 300;

const store = globalThis as unknown as { __homecamRooms?: Map<string, Room> };
const rooms = (store.__homecamRooms ??= new Map<string, Room>());

function disabled() {
  return process.env.NODE_ENV === "production";
}

function prune(now: number) {
  // Rooms themselves stay (dev only, tiny) so each room's message ids keep counting up for pollers.
  for (const room of rooms.values()) {
    room.messages = room.messages.filter((m) => now - m.at < KEEP_MS);
  }
}

export async function POST(request: NextRequest) {
  if (disabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { room?: string; msg?: unknown } | null;
  const code = normalizeRoomCode(body?.room ?? "");
  if (!code || !isSignalMessage(body?.msg)) {
    return NextResponse.json({ error: "Bad message" }, { status: 400 });
  }
  const now = Date.now();
  prune(now);
  const room = rooms.get(code) ?? { last: 0, messages: [] };
  room.last += 1;
  room.messages.push({ id: room.last, at: now, msg: body.msg });
  if (room.messages.length > MAX_PER_ROOM) room.messages.splice(0, room.messages.length - MAX_PER_ROOM);
  rooms.set(code, room);
  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  if (disabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const code = normalizeRoomCode(request.nextUrl.searchParams.get("room") ?? "");
  if (!code) return NextResponse.json({ error: "Bad room" }, { status: 400 });
  const after = Number(request.nextUrl.searchParams.get("after") ?? "0");
  const room = rooms.get(code);
  const last = room?.last ?? 0;
  if (after < 0 || !room) return NextResponse.json({ last, messages: [] });
  const messages = room.messages.filter((m) => m.id > after).map((m) => m.msg);
  return NextResponse.json({ last, messages });
}
