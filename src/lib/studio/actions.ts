"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity, requireArea } from "../auth";
import { admin } from "../supabase";
import { notify } from "../team";
import { PROJECT_COLORS } from "../workspace-shared";
import { cleanUrl, isDay, kindOf, PLATFORMS } from "./shared";
import { createPiece, isId, STUDIO } from "./store";

const text = (form: FormData, key: string, max = 300) => String(form.get(key) || "").trim().slice(0, max);

export type NewPieceResult = { ok: boolean; message: string; id?: string; at: number } | null;

/** One idea, or one empty slot for each chosen day. */
export async function addPieces(_previous: NewPieceResult, form: FormData): Promise<NewPieceResult> {
  const user = await requireArea("content", "view");
  const days = [...new Set(form.getAll("day").map(String).filter(isDay))].slice(0, 14).sort();
  const say = (ok: boolean, message: string, id?: string): NewPieceResult => ({ ok, message, id, at: Date.now() });
  const input = {
    brand_id: text(form, "brand_id", 40),
    kind: text(form, "kind", 20) as never,
    title: text(form, "title", 200),
    idea: text(form, "idea", 5000),
    reference_url: text(form, "reference_url", 1000),
    assignee_id: text(form, "assignee_id", 40)
  };
  if (!input.title && !input.idea && !input.reference_url && !days.length) return say(false, "Write the idea, paste a sample link, or choose a day.");

  let made = 0;
  let last: Awaited<ReturnType<typeof createPiece>> | null = null;
  for (const day of days.length ? days : [null]) {
    last = await createPiece(user, { ...input, due_on: day });
    if (!last.ok) break;
    made += 1;
  }
  if (made) {
    const what = `${made} ${kindOf(input.kind).label.toLowerCase()}${made === 1 ? "" : "s"}`;
    await logActivity(user, "content", "Added content", input.title || what);
    // One alert, however many days were chosen.
    if (last?.assignee) {
      await notify(String(last.assignee), {
        kind: "content",
        body: made === 1 ? `${user.name} gave you: ${last.name}` : `${user.name} gave you ${what} to write`,
        link: made === 1 ? `${STUDIO}/${last.id}` : `${STUDIO}?view=week`
      });
    }
    revalidatePath(STUDIO);
  }
  if (!last?.ok) return say(false, `${made ? `Added ${made}, then stopped. ` : ""}${last?.error || "Could not save."}`);
  return say(true, made === 1 ? "Added." : `Added ${made}.`, made === 1 ? String(last.id) : undefined);
}

export async function saveBrand(form: FormData) {
  const user = await requireArea("content", "edit");
  const id = text(form, "id", 40);
  const name = text(form, "name", 80);
  const color = text(form, "color", 20);
  const page = `${STUDIO}/brands`;
  if (!name) redirect(`${page}?error=name`);
  const accounts: Record<string, string> = {};
  for (const platform of PLATFORMS) {
    const link = cleanUrl(text(form, platform.id, 500));
    if (link === null) redirect(`${page}?error=link`);
    if (link) accounts[platform.id] = link;
  }
  const drive_url = cleanUrl(text(form, "drive_url", 1000));
  if (drive_url === null) redirect(`${page}?error=link`);
  const row = { name, color: color in PROJECT_COLORS ? color : "moss", accounts, drive_url, voice: text(form, "voice", 3000), archived: form.get("archived") === "on" };
  const { error } = isId(id) ? await admin().from("content_brands").update(row).eq("id", id) : await admin().from("content_brands").insert({ ...row, position: 100 });
  if (error) redirect(`${page}?error=${error.code === "23505" ? "taken" : "save"}`);
  await logActivity(user, "content", isId(id) ? "Updated a brand" : "Added a brand", name);
  revalidatePath(STUDIO, "layout");
  redirect(`${page}?saved=1`);
}
