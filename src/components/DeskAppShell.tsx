"use client";

import { useEffect } from "react";

type DeskWindow = Window & { __ux4uInstall?: Event | null };

/** Registers the desk service worker and keeps the browser's install prompt for the "Install the app" button. */
export function DeskAppShell() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/dashboard" }).catch(() => undefined);
    }
    const keep = (event: Event) => {
      event.preventDefault();
      (window as DeskWindow).__ux4uInstall = event;
      window.dispatchEvent(new Event("ux4u-install-ready"));
    };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  return null;
}
