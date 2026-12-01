import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Studio desk",
  robots: { index: false, follow: false },
  // Installable on phones: Add to Home Screen opens the desk full screen with its own icon.
  manifest: "/desk.webmanifest",
  appleWebApp: { capable: true, title: "UX4U Desk", statusBarStyle: "black-translucent" },
  icons: { apple: [{ url: "/app-icon/180", sizes: "180x180" }] }
};

export const viewport: Viewport = {
  themeColor: "#0b1210",
  viewportFit: "cover"
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
