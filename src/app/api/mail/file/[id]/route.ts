import { can } from "@/lib/access";
import { currentUser } from "@/lib/auth";
import type { MailFile } from "@/lib/mail-rules";
import { readAttachment } from "@/lib/mailbox";
import { admin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const say = (text: string, status: number) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** Downloads one attachment, straight from the mailbox. It is never opened in the browser: strangers send these. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return say("Sign in to open this file.", 403);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return say("This file is gone.", 404);
  const { data } = await admin().from("email_messages").select("*").eq("id", id).maybeSingle();
  if (!can(user, data?.kind === "application" ? "applicants" : "inquiries", "view")) return say("You do not have access to this file.", 403);
  const file = ((data?.files || []) as MailFile[])[Number(new URL(request.url).searchParams.get("n")) || 0];
  if (!data || !file) return say("This file is gone.", 404);
  const outgoing = data.direction === "out";
  const bytes = await readAttachment(String(outgoing ? data.provider_id : data.message_id), file.part, outgoing).catch(() => null);
  if (!bytes) return say("The file could not be read. The email may have been deleted from the mailbox.", 404);
  // Sent in pieces: a single answer may not be larger than 4.5 MB on Vercel.
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(new Uint8Array(bytes.subarray(at, (at += 256 * 1024))));
    }
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${file.name.replace(/[^\w.\- ()]+/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store"
    }
  });
}
