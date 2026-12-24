"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

/** Last resort, when the site layout itself fails. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#eef1f4", color: "#0b1210" }}>
        <ErrorScreen error={error} />
      </body>
    </html>
  );
}
