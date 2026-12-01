import "server-only";
import webpush from "web-push";
import { admin } from "./supabase";

/** Phone/desktop push through the Web Push standard. Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY. */
export function pushPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || "";
}

export function pushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function setup() {
  if (configured) return true;
  if (!pushConfigured()) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:desk@ux4u.online",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  configured = true;
  return true;
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** Sends to every device the person turned notifications on for. Best effort; drops dead subscriptions. */
export async function pushTo(userId: string, message: PushMessage) {
  if (!setup()) return 0;
  const supabase = admin();
  const { data, error } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (error || !data?.length) return 0;
  const payload = JSON.stringify({
    title: message.title.slice(0, 120),
    body: message.body.slice(0, 240),
    url: message.url.startsWith("/dashboard") ? message.url : "/dashboard",
    tag: message.tag
  });
  let sent = 0;
  await Promise.all(
    data.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: String(row.endpoint), keys: { p256dh: String(row.p256dh), auth: String(row.auth) } },
          payload,
          { TTL: 60 * 60 * 24, timeout: 10000 }
        );
        sent += 1;
        await supabase.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // 404/410: the browser dropped this subscription (app removed, permission revoked).
        if (status === 404 || status === 410) await supabase.from("push_subscriptions").delete().eq("id", row.id);
      }
    })
  );
  return sent;
}
