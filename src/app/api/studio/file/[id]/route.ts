import { can } from "@/lib/access";
import { currentUser } from "@/lib/auth";
import { fileLink } from "@/lib/studio/store";

export const dynamic = "force-dynamic";

/** Opens a private file through a link that works for ten minutes. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!can(user, "content", "view")) return new Response("Sign in to open this file.", { status: 403 });
  const link = await fileLink((await params).id).catch(() => "");
  if (!link) return new Response("This file is gone.", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: link, "Cache-Control": "no-store" } });
}
