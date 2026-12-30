import { readFile } from "node:fs/promises";
import path from "node:path";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** The UX4U Relay install file for Android. Only owners can link a phone, so only they need it. */
export async function GET() {
  const user = await currentUser();
  if (user?.role !== "owner") return new Response("Sign in as an owner to download the app.", { status: 403 });
  const file = await readFile(path.join(process.cwd(), "apps/ux4u-relay/release/ux4u-relay.apk")).catch(() => null);
  if (!file) return new Response("The app file is missing.", { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="UX4U-Relay.apk"',
      "Content-Length": String(file.length),
      "Cache-Control": "private, no-store"
    }
  });
}
