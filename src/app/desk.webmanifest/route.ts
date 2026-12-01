/** Web app manifest for the studio desk. Linked only from desk pages, so the public site is not installable. */
export function GET() {
  const manifest = {
    id: "/dashboard",
    name: "UX4U Studio Desk",
    short_name: "UX4U Desk",
    description: "Tasks, team feed, chat and notifications for the UX4U team.",
    start_url: "/dashboard/feed?source=app",
    scope: "/dashboard",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1210",
    theme_color: "#0b1210",
    categories: ["productivity", "business"],
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    shortcuts: [
      { name: "Team feed", url: "/dashboard/feed", icons: [{ src: "/app-icon/96", sizes: "96x96" }] },
      { name: "My tasks", url: "/dashboard/tasks", icons: [{ src: "/app-icon/96", sizes: "96x96" }] },
      { name: "Notifications", url: "/dashboard/notifications", icons: [{ src: "/app-icon/96", sizes: "96x96" }] }
    ]
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" }
  });
}
