"use client";

import { useCallback, useEffect, useState } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type DeskWindow = Window & { __ux4uInstall?: InstallPrompt | null };

type Push = "loading" | "unsupported" | "needs-install" | "denied" | "off" | "on";

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/dashboard")) || navigator.serviceWorker.register("/sw.js", { scope: "/dashboard" });
}

/** "Get the app" card: install to the home screen and turn on phone notifications for this device. */
export function PhoneApp({ publicKey, configured, disabled = false }: { publicKey: string; configured: boolean; disabled?: boolean }) {
  const [installed, setInstalled] = useState(true);
  const [ios, setIos] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [push, setPush] = useState<Push>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const standalone = isInstalled();
    const apple = isIos();
    setInstalled(standalone);
    setIos(apple);
    setCanPrompt(Boolean((window as DeskWindow).__ux4uInstall));
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      // iPhone only offers push inside the installed app.
      setPush(apple && !standalone ? "needs-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") return setPush("denied");
    try {
      const reg = await registration();
      const existing = await reg.pushManager.getSubscription();
      setPush(existing ? "on" : "off");
    } catch {
      setPush("unsupported");
    }
  }, []);

  useEffect(() => {
    refresh();
    const ready = () => setCanPrompt(Boolean((window as DeskWindow).__ux4uInstall));
    window.addEventListener("ux4u-install-ready", ready);
    window.addEventListener("appinstalled", refresh);
    return () => {
      window.removeEventListener("ux4u-install-ready", ready);
      window.removeEventListener("appinstalled", refresh);
    };
  }, [refresh]);

  const install = async () => {
    const prompt = (window as DeskWindow).__ux4uInstall;
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice.catch(() => ({ outcome: "dismissed" }));
    (window as DeskWindow).__ux4uInstall = null;
    setCanPrompt(false);
    if (choice.outcome === "accepted") setMessage("Installed. Open UX4U Desk from your home screen.");
  };

  const turnOn = async () => {
    setBusy(true);
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPush(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const subscription =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const response = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        await subscription.unsubscribe().catch(() => undefined);
        setMessage(result.error || "Could not turn on notifications.");
        setPush("off");
        return;
      }
      setPush("on");
      setMessage("Notifications are on for this device.");
    } catch {
      setMessage("Could not turn on notifications on this device.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setMessage("");
    try {
      const reg = await registration();
      const subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: subscription.endpoint }) });
        await subscription.unsubscribe();
      }
      setPush("off");
      setMessage("Notifications are off for this device.");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setMessage("");
    const response = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ test: true }) }).catch(() => null);
    const result = response ? await response.json().catch(() => ({})) : {};
    setMessage(response?.ok ? "Test sent. It should arrive in a few seconds." : result.error || "Could not send a test.");
    setBusy(false);
  };

  const button = "inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm disabled:opacity-60";

  return (
    <section className="rounded-2xl border border-ink/10 bg-ink p-4 text-paper" aria-labelledby="phone-app-title">
      <div className="flex items-center gap-3">
        <img src="/app-icon/96" alt="" width={40} height={40} className="h-10 w-10 rounded-xl" />
        <div>
          <h2 id="phone-app-title" className="text-sm font-medium">UX4U Desk on your phone</h2>
          <p className="text-xs text-paper/60">{installed ? "Installed on this device" : "Home-screen app with push alerts"}</p>
        </div>
      </div>

      {!installed ? (
        <div className="mt-3 text-sm text-paper/80">
          {canPrompt ? (
            <button type="button" onClick={install} className={`${button} w-full bg-lime font-medium text-ink`}>Install the app</button>
          ) : ios ? (
            <ol className="list-decimal space-y-1 pl-5 text-[13px]">
              <li>Open this page in <b>Safari</b>.</li>
              <li>Tap <b>Share</b> <span aria-hidden>⎋</span>, then <b>Add to Home Screen</b>.</li>
              <li>Open <b>UX4U Desk</b> from your home screen and turn on notifications here.</li>
            </ol>
          ) : (
            <p className="text-[13px]">In Chrome, open the menu <span aria-hidden>⋮</span> and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>
          )}
        </div>
      ) : null}

      <div className="mt-3 border-t border-white/10 pt-3 text-sm">
        {!configured ? (
          <p className="text-[13px] text-paper/60">Push alerts are switched off on the server. An owner needs to add the VAPID keys.</p>
        ) : disabled ? (
          <p className="text-[13px] text-paper/60">Sign in with your own account to get notifications.</p>
        ) : push === "loading" ? (
          <p className="text-[13px] text-paper/60">Checking notifications…</p>
        ) : push === "needs-install" ? (
          <p className="text-[13px] text-paper/70">On iPhone, notifications work once the app is on your home screen (iOS 16.4 or newer).</p>
        ) : push === "unsupported" ? (
          <p className="text-[13px] text-paper/60">This browser can't receive push notifications. Try Chrome on Android, or the installed app on iPhone.</p>
        ) : push === "denied" ? (
          <p className="text-[13px] text-paper/70">Notifications are blocked for this site. Allow them in your browser or phone settings, then reload.</p>
        ) : push === "on" ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] text-lime"><span aria-hidden className="h-2 w-2 rounded-full bg-lime" /> Notifications on</span>
            <span className="ml-auto flex gap-1.5">
              <button type="button" onClick={test} disabled={busy} className={`${button} border border-white/20`}>Test</button>
              <button type="button" onClick={turnOff} disabled={busy} className={`${button} text-paper/60 hover:text-paper`}>Turn off</button>
            </span>
          </div>
        ) : (
          <button type="button" onClick={turnOn} disabled={busy} className={`${button} w-full ${installed ? "bg-lime font-medium text-ink" : "border border-white/25"}`}>
            {busy ? "Turning on…" : "Turn on notifications"}
          </button>
        )}
        {message ? <p role="status" className="mt-2 text-[13px] text-paper/75">{message}</p> : null}
      </div>
    </section>
  );
}
