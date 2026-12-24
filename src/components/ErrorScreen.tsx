"use client";

import { useEffect, useState } from "react";

const RELOADED = "ux4u-reloaded-at";

/** The page was opened before the latest update, so its code or buttons no longer match the server. */
function outdated(error: Error) {
  return /ChunkLoadError|UnrecognizedActionError/.test(error.name) || /Loading (CSS )?chunk|was not found on the server|dynamically imported module/i.test(error.message);
}

/** Shown when something breaks in the browser. Outdated pages refresh themselves, at most once a minute. */
export function ErrorScreen({ error }: { error: Error & { digest?: string } }) {
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    console.error(error);
    if (!outdated(error)) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 60000) return;
      sessionStorage.setItem(RELOADED, String(Date.now()));
    } catch {
      return; // Without storage a refresh could loop, so leave it to the button.
    }
    setRefreshing(true);
    window.location.reload();
  }, [error]);

  const translated = /removeChild|insertBefore/.test(error.message);

  return (
    <div role="alert" style={{ maxWidth: 520, margin: "12vh auto", padding: "0 20px", fontFamily: "system-ui, sans-serif", lineHeight: 1.6 }}>
      <h1 style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>{refreshing ? "Updating the page…" : "This page stopped working."}</h1>
      {refreshing ? null : (
        <>
          <p style={{ margin: "12px 0 20px" }}>
            {translated
              ? "Automatic page translation often causes this. Turn it off for this site, then reload."
              : outdated(error)
                ? "The site was updated while this page was open. Reload to get the new version, then try again."
                : "Reload to try again. If you were sending us a message and it keeps failing, email info@ux4u.site."}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ background: "#0b1210", color: "#fff", border: 0, borderRadius: 999, padding: "10px 20px", fontSize: 15, cursor: "pointer" }}
          >
            Reload page
          </button>
          <p style={{ marginTop: 20, fontSize: 12, opacity: 0.65, overflowWrap: "anywhere" }}>Details: {(error.message || error.name).slice(0, 200)}{error.digest ? ` (${error.digest})` : ""}</p>
        </>
      )}
    </div>
  );
}
