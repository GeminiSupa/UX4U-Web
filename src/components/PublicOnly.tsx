"use client";

import { usePathname } from "next/navigation";

/** App screens where marketing extras (WhatsApp button, cookie banner) would get in the way. */
const APP_PATHS = ["/dashboard", "/cam", "/view"];

/** Renders children on the public site only, not inside the studio desk or the Home Cam screens. */
export function PublicOnly({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path && APP_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  return <>{children}</>;
}
