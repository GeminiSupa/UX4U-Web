import { revalidatePath } from "next/cache";
import { can } from "@/lib/access";
import { currentUser } from "@/lib/auth";
import { checkMailbox } from "@/lib/mailbox";

export const dynamic = "force-dynamic";
// Leaves room for a slow mail server.
export const maxDuration = 60;

/**
 * Reads new mail. Open dashboard tabs ask every few minutes and share one visit to the mailbox.
 * A plain request instead of a server action, because actions wait for each other and this one can be slow.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!can(user, "inquiries", "view") && !can(user, "applicants", "view")) return Response.json({ error: "Sign in" }, { status: 403 });
  const asked = new URL(request.url).searchParams.has("asked");
  const result = await checkMailbox(asked ? 10 : 120);
  if (result.added) revalidatePath("/dashboard", "layout");
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
