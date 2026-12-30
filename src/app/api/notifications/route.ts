import { accessKey } from "@/lib/access";
import { currentUser } from "@/lib/auth";
import { admin } from "@/lib/supabase";
import { PUSH_TITLES } from "@/lib/team";

export const dynamic = "force-dynamic";

/** How many notifications are unread, the newest one, and what the person may open now. Asked by open dashboard tabs. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const user = await currentUser();
  if (!user || user.bootstrap) return Response.json({ error: "Sign in" }, { status: 401, headers });
  const { data, count, error } = await admin()
    .from("notifications")
    .select("kind, body, link, created_at", { count: "exact" })
    .eq("user_id", user.id)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) return Response.json({ error: "Not available" }, { status: 503, headers });
  const newest = data?.[0];
  return Response.json(
    {
      unread: count || 0,
      access: accessKey(user),
      newest: newest ? { at: Date.parse(String(newest.created_at)) || 0, title: PUSH_TITLES[newest.kind] || "Update", body: String(newest.body), link: String(newest.link) } : null
    },
    { headers }
  );
}
