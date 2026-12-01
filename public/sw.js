/* UX4U studio desk service worker: phone notifications and an offline notice. Desk pages are never cached. */

const OFFLINE = "ux4u-desk-offline-v1";
const OFFLINE_URL = "/desk-offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(OFFLINE).then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" }))).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== OFFLINE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Only page loads inside the desk are handled, and only to show a friendly page when there is no signal.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/dashboard")) return;
  event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/dashboard") ? data.url : "/dashboard/notifications";
  event.waitUntil(
    self.registration.showNotification(data.title || "UX4U desk", {
      body: data.body || "You have a new update.",
      icon: "/app-icon/192",
      badge: "/app-icon/96",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/dashboard", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin + "/dashboard") && "focus" in client) {
          return client.focus().then(() => ("navigate" in client ? client.navigate(target) : undefined));
        }
      }
      return self.clients.openWindow(target);
    })
  );
});

// The browser can rotate a subscription; re-register it with the server when it does.
self.addEventListener("pushsubscriptionchange", (event) => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (!options) return;
  event.waitUntil(
    self.registration.pushManager.subscribe(options).then((subscription) =>
      fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ subscription: subscription.toJSON(), replace: event.oldSubscription.endpoint })
      })
    )
  );
});
