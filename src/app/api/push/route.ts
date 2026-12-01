import { currentUser } from "@/lib/auth";
import { pushConfigured, pushTo } from "@/lib/push";
import { admin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

type Body = {
  subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  replace?: string;
  endpoint?: string;
  test?: boolean;
};

async function readBody(request: Request): Promise<Body | null> {
  const raw = await request.text();
  if (raw.length > 4000) return null;
  try {
    return JSON.parse(raw) as Body;
  } catch {
    return null;
  }
}

function validEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Saves this device's push subscription for the signed-in person, or sends a test notification. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Bad origin" }, 403);
  const user = await currentUser();
  if (!user) return json({ error: "Sign in" }, 401);
  if (user.bootstrap) return json({ error: "Sign in with your own account to get notifications." }, 403);
  if (!pushConfigured()) return json({ error: "Phone notifications are not set up on the server yet." }, 503);
  const body = await readBody(request);
  if (!body) return json({ error: "Bad request" }, 400);

  if (body.test) {
    const sent = await pushTo(user.id, { title: "UX4U desk", body: "Notifications are on. You'll hear about tasks, replies and mentions here.", url: "/dashboard/notifications", tag: "test" });
    return sent ? json({ ok: true, sent }) : json({ error: "No device is subscribed yet." }, 404);
  }

  const sub = body.subscription;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!validEndpoint(endpoint) || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return json({ error: "Bad subscription" }, 400);
  }
  const supabase = admin();
  if (validEndpoint(body.replace) && body.replace !== endpoint) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", body.replace).eq("user_id", user.id);
  }
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
      user_agent: (request.headers.get("user-agent") || "").slice(0, 300),
      created_at: new Date().toISOString()
    },
    { onConflict: "endpoint" }
  );
  if (error) return json({ error: "Run supabase/feed.sql in Supabase to turn on phone notifications." }, 500);
  return json({ ok: true });
}

/** Turns notifications off for this device. */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Bad origin" }, 403);
  const user = await currentUser();
  if (!user) return json({ error: "Sign in" }, 401);
  const body = await readBody(request);
  if (!body || !validEndpoint(body.endpoint)) return json({ error: "Bad request" }, 400);
  await admin().from("push_subscriptions").delete().eq("endpoint", body.endpoint).eq("user_id", user.id);
  return json({ ok: true });
}
