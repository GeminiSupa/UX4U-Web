import { can } from "@/lib/access";
import { currentUser } from "@/lib/auth";
import { changePiece, isId } from "@/lib/studio/store";

export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function sameOrigin(request: Request) {
  try {
    return new URL(request.headers.get("origin") || "").host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** Every change on an open piece, and the look every few seconds for what others changed. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin" }, 403);
  const { id } = await params;
  if (!isId(id)) return json({ ok: false, error: "Bad id" }, 400);
  try {
    const user = await currentUser();
    if (!user) return json({ ok: false, error: "You were signed out. Sign in in another tab, then come back here.", signedOut: true }, 401);
    if (!can(user, "content", "view")) return json({ ok: false, error: "You no longer have access to the Content studio." }, 403);
    const raw = await request.text();
    if (raw.length > 200_000) return json({ ok: false, error: "That is too much text at once." }, 413);
    const input: unknown = JSON.parse(raw);
    if (!input || typeof input !== "object") return json({ ok: false, error: "Bad request" }, 400);
    return json(await changePiece(user, id, input as Record<string, unknown>));
  } catch (error) {
    if (error instanceof SyntaxError) return json({ ok: false, error: "Bad request" }, 400);
    return json({ ok: false, error: "That could not be saved. Try again.", retry: true }, 500);
  }
}
