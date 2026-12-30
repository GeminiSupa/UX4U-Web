import { readFile } from "node:fs/promises";
import path from "node:path";
import { can } from "@/lib/access";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * The UX4U Relay install files for Android, for everybody who sees the Phone link page.
 * The app does nothing until an owner gives a pairing code, so having the file gives no access.
 * ?version=auto is the one that presses Send in WhatsApp by itself (see apps/ux4u-relay/README.md).
 */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user || !(user.role === "owner" || can(user, "leads", "edit") || can(user, "inquiries", "edit"))) {
    return new Response("Sign in with an account that can message customers to download the app.", { status: 403 });
  }
  const auto = new URL(request.url).searchParams.get("version") === "auto";
  const folder = path.join(process.cwd(), "apps/ux4u-relay/release");
  const file = await readFile(path.join(folder, auto ? "ux4u-relay-auto.apk" : "ux4u-relay.apk")).catch(() => null);
  if (!file) return new Response("The app file is missing.", { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": `attachment; filename="${auto ? "UX4U-Relay-auto" : "UX4U-Relay"}.apk"`,
      "Content-Length": String(file.length),
      "Cache-Control": "private, no-store"
    }
  });
}
