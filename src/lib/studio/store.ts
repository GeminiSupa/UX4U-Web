import "server-only";
import { can, type StaffUser } from "../access";
import { getUserById, listUsers, logActivity } from "../auth";
import { admin } from "../supabase";
import { notify, staffDirectory } from "../team";
import {
  addDays, cleanUrl, FILE_TYPES, fileProblem, isDay, isKind, isPlatform, isStage, LOCKED, mondayOf, moveProblem, nameOf, PLATFORMS, studioDay,
  type Brand, type Piece, type PieceCard, type PieceState, type Stage
} from "./shared";

export const STUDIO = "/dashboard/studio";
export const STUDIO_SETUP = "Run supabase/content.sql in the UX4U Supabase project to switch on the Content studio.";
const BUCKET = "content-files";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const manages = (user: StaffUser) => can(user, "content", "edit");
const CARD = "id, brand_id, kind, stage, title, hook, due_on, assignee_id, assignee_name, returned, submitted_at, approved_at, posted_at, position, updated_at";

/* ---------------------------------------------------------------- Reading */

export async function listBrands(): Promise<{ ready: boolean; brands: Brand[] }> {
  try {
    const { data, error } = await admin().from("content_brands").select("*").order("position").order("name");
    if (error) return { ready: false, brands: [] };
    return { ready: true, brands: (data || []) as Brand[] };
  } catch {
    return { ready: false, brands: [] };
  }
}

/** Cards for the board, week and tracker. Posted work older than two months stays out of the way. */
export async function listCards(brandId?: string): Promise<PieceCard[]> {
  const old = new Date(Date.now() - 60 * 86400000).toISOString();
  let query = admin().from("content_items").select(CARD).or(`stage.neq.posted,posted_at.gte.${old}`).order("position").limit(1000);
  if (brandId) query = query.eq("brand_id", brandId);
  const [items, notes] = await Promise.all([query, admin().from("content_notes").select("item_id").is("done_at", null).limit(5000)]);
  const open = new Map<string, number>();
  for (const note of notes.data || []) open.set(String(note.item_id), (open.get(String(note.item_id)) || 0) + 1);
  return ((items.data || []) as Omit<PieceCard, "openNotes">[]).map((item) => ({ ...item, openNotes: open.get(item.id) || 0 }));
}

/** Open pieces of one person, for Home. */
export async function piecesOf(userId: string): Promise<PieceCard[]> {
  try {
    const { data } = await admin().from("content_items").select(CARD).eq("assignee_id", userId).in("stage", ["idea", "writing"]).order("due_on", { nullsFirst: false }).limit(100);
    return ((data || []) as Omit<PieceCard, "openNotes">[]).map((item) => ({ ...item, openNotes: 0 }));
  } catch {
    return [];
  }
}

export async function reviewCount() {
  try {
    const { count } = await admin().from("content_items").select("id", { count: "exact", head: true }).eq("stage", "review");
    return count || 0;
  } catch {
    return 0;
  }
}

/** What one person sent in or got approved between two moments, for the weekly update. */
export async function sentBetween(userId: string, from: Date, to: Date) {
  try {
    const { data } = await admin()
      .from("content_items")
      .select("title, kind, stage, submitted_at")
      .eq("assignee_id", userId)
      .in("stage", ["review", "ready", "posted"])
      .gte("submitted_at", from.toISOString())
      .lt("submitted_at", to.toISOString())
      .limit(100);
    return (data || []) as Pick<Piece, "title" | "kind" | "stage">[];
  } catch {
    return [];
  }
}

/** Days on which this person sent work in, over the last five weeks. */
export async function daysSent(userId: string) {
  const from = addDays(mondayOf(studioDay()), -28);
  const counts: Record<string, number> = {};
  if (!isId(userId)) return { from, counts };
  const { data } = await admin()
    .from("content_events")
    .select("created_at")
    .eq("user_id", userId)
    .eq("kind", "submitted")
    .gte("created_at", new Date(Date.parse(`${from}T00:00:00Z`) - 86400000).toISOString())
    .limit(1000);
  for (const row of data || []) {
    const day = studioDay(String(row.created_at));
    counts[day] = (counts[day] || 0) + 1;
  }
  return { from, counts };
}

/** A whole piece. Also notes that this person has it open, and in which box. */
export async function pieceState(id: string, user: StaffUser, at = ""): Promise<PieceState | null> {
  if (!isId(id)) return null;
  const { data, error } = await admin().rpc("content_state", { p_item: id, p_user: user.bootstrap ? null : user.id, p_name: user.name || user.email, p_at: at });
  return error || !data ? null : (data as PieceState);
}

export async function contentPeople() {
  const users = await listUsers().catch(() => []);
  return users.filter((person) => person.active && can(person, "content", "view")).map((person) => ({ id: person.id, name: person.name || person.email }));
}

/** A ten-minute link to a private file. */
export async function fileLink(id: string) {
  if (!isId(id)) return "";
  const { data } = await admin().from("content_files").select("path").eq("id", id).maybeSingle();
  if (!data) return "";
  const signed = await admin().storage.from(BUCKET).createSignedUrl(String(data.path), 600);
  return signed.error ? "" : signed.data.signedUrl;
}

/* ---------------------------------------------------------------- Changing */

export type Answer = { ok: boolean; error?: string } & Record<string, unknown>;
const no = (error: string): Answer => ({ ok: false, error });
const FAILED = "That could not be saved. Try again.";
const GONE = "This piece was deleted.";

async function row(id: string): Promise<Piece | null> {
  if (!isId(id)) return null;
  const { data } = await admin().from("content_items").select("*").eq("id", id).maybeSingle();
  return (data as Piece) || null;
}

async function record(user: StaffUser, item: Pick<Piece, "id">, kind: string, detail = "") {
  await admin().from("content_events").insert({ item_id: item.id, user_id: user.id, user_name: user.name, kind, detail: detail.slice(0, 500) });
}

const locked = (item: Piece, user: StaffUser) => (item.stage === "ready" || item.stage === "posted") && !manages(user);

/** Who approves: the manager who made the piece, otherwise every manager. Never the sender. */
async function reviewersOf(item: Piece, sender: StaffUser) {
  const managers = (await listUsers().catch(() => [])).filter((person) => person.active && person.id !== sender.id && manages(person));
  const maker = managers.filter((person) => person.id === item.created_by);
  const members = managers.filter((person) => person.role !== "owner");
  return maker.length ? maker : members.length ? members : managers;
}

/** People who have this piece on their screen see the change happen, so they need no alert. */
async function watching(itemId: string) {
  const { data } = await admin().from("content_presence").select("user_id").eq("item_id", itemId).gte("seen_at", new Date(Date.now() - 20000).toISOString());
  return new Set((data || []).map((person) => String(person.user_id)));
}

export async function createPiece(user: StaffUser, input: Partial<Piece>): Promise<Answer> {
  if (user.bootstrap) return no("Sign in with your own account first.");
  if (!isId(input.brand_id)) return no("Choose a brand.");
  const reference = cleanUrl(String(input.reference_url || ""));
  if (reference === null) return no("The sample link does not look right. Copy it from the address bar.");
  const wanted = manages(user) ? input.assignee_id : user.id;
  const person = isId(wanted) ? await getUserById(wanted) : null;
  const assignee = person?.active && can(person, "content", "view") ? person : null;
  const { data, error } = await admin()
    .from("content_items")
    .insert({
      brand_id: input.brand_id,
      kind: isKind(input.kind) ? input.kind : "reel",
      title: String(input.title || "").trim().slice(0, 200),
      idea: String(input.idea || "").trim().slice(0, 5000),
      reference_url: reference,
      due_on: isDay(input.due_on) ? input.due_on : null,
      assignee_id: assignee?.id || null,
      assignee_name: assignee?.name || "",
      created_by: user.id,
      created_by_name: user.name,
      updated_by_name: user.name,
      position: Date.now() / 1000
    })
    .select("*")
    .single();
  if (error || !data) return no(FAILED);
  const item = data as Piece;
  await record(user, item, "created");
  return { ok: true, id: item.id, assignee: assignee && assignee.id !== user.id ? assignee.id : "", name: nameOf(item) };
}

type Input = Record<string, unknown>;
const text = (input: Input, key: string, max: number) => String(input[key] ?? "").slice(0, max);

/** Every change made on an open piece or on the board. The caller has checked access to the studio. */
export async function changePiece(user: StaffUser, id: string, input: Input): Promise<Answer> {
  const db = admin();
  const op = String(input.op || "");
  const manage = manages(user);

  if (op === "sync") {
    const state = await pieceState(id, user, text(input, "at", 60));
    return state ? { ok: true, state } : { ...no(GONE), gone: true };
  }
  if (user.bootstrap) return no("Sign in with your own account to make changes.");

  if (op === "save") {
    const field = text(input, "field", 20);
    let value = String(input.value ?? "");
    if (field === "reference_url" || field === "visuals_url") {
      const link = cleanUrl(value);
      if (link === null) return no("That link does not look right. Copy it from the address bar.");
      value = link;
    }
    if (field === "title") value = value.replace(/\s*\n\s*/g, " ").slice(0, 200);
    const { data, error } = await db.rpc("content_save", {
      p_item: id, p_scene: isId(input.scene) ? input.scene : null, p_field: field, p_base: String(input.base ?? ""), p_value: value,
      p_user: user.id, p_name: user.name, p_manage: manage
    });
    if (error || !data) return { ...no(FAILED), retry: true };
    const result = data as { status: string; value?: string; by?: string; stage?: Stage };
    if (result.status === "saved") return { ok: true, value, stage: result.stage };
    if (result.status === "conflict") return { ok: false, conflict: { value: result.value, by: result.by } };
    if (result.status === "locked") return no(LOCKED);
    if (result.status === "long") return no("That is too long for one box (20,000 letters at most).");
    return { ...no(input.scene ? "Someone removed this row." : GONE), gone: true };
  }

  const item = await row(id);
  if (!item) return { ...no(GONE), gone: true };
  const touch = () => db.from("content_items").update({ updated_at: new Date().toISOString(), updated_by_name: user.name }).eq("id", id);

  switch (op) {
    case "scene-add": {
      if (locked(item, user)) return no(LOCKED);
      const { data: rows } = await db.from("content_scenes").select("id, position").eq("item_id", id).order("position");
      if ((rows || []).length >= 60) return no("That is 60 rows already. Split this into two pieces.");
      const last = rows?.length ? Number(rows[rows.length - 1].position) : 0;
      const { data, error } = await db.from("content_scenes").insert({ item_id: id, at: text(input, "at", 20), position: last + 1 }).select("id, at, words, visual, position").single();
      if (error || !data) return no(FAILED);
      await touch();
      return { ok: true, scene: data };
    }
    case "scene-move": {
      if (locked(item, user)) return no(LOCKED);
      const { data: rows } = await db.from("content_scenes").select("id, position").eq("item_id", id).order("position").order("created_at");
      const list = rows || [];
      const from = list.findIndex((scene) => scene.id === input.scene);
      const to = from + (input.up ? -1 : 1);
      if (from < 0 || !list[to]) return { ok: true };
      [list[from], list[to]] = [list[to], list[from]];
      const results = await Promise.all(list.map((scene, index) => (Number(scene.position) === index + 1 ? null : db.from("content_scenes").update({ position: index + 1 }).eq("id", scene.id))));
      return results.some((result) => result?.error) ? no(FAILED) : { ok: true };
    }
    case "scene-del": {
      if (locked(item, user)) return no(LOCKED);
      const { error } = await db.from("content_scenes").delete().eq("item_id", id).eq("id", String(input.scene));
      if (error) return no(FAILED);
      await touch();
      return { ok: true };
    }

    case "note-add": {
      const body = text(input, "body", 2000).trim();
      if (!body) return no("Write the note first.");
      const { error } = await db.from("content_notes").insert({ item_id: id, spot: text(input, "spot", 60), user_id: user.id, user_name: user.name, body });
      if (error) return no(FAILED);
      await tellAboutNote(user, item, body);
      return { ok: true };
    }
    case "note-done": {
      const done = Boolean(input.done);
      const { error } = await db.from("content_notes").update({ done_at: done ? new Date().toISOString() : null, done_by_name: done ? user.name : "" }).eq("item_id", id).eq("id", String(input.note));
      return error ? no(FAILED) : { ok: true };
    }
    case "note-del": {
      let query = db.from("content_notes").delete().eq("item_id", id).eq("id", String(input.note));
      if (!manage) query = query.eq("user_id", user.id);
      const { data, error } = await query.select("id");
      return error ? no(FAILED) : data?.length ? { ok: true } : no("Only the person who wrote a note can delete it.");
    }

    case "file-sign": {
      const type = text(input, "type", 100);
      const problem = fileProblem(type, Number(input.size) || 0);
      if (problem) return no(problem);
      const path = `${id}/${crypto.randomUUID()}.${FILE_TYPES[type]}`;
      const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
      return error || !data ? no("The upload could not start. Has supabase/content.sql been run?") : { ok: true, path, url: data.signedUrl };
    }
    case "file-add": {
      const path = text(input, "path", 200);
      const [folder, name] = path.split("/");
      if (folder !== id || !/^[0-9a-f-]{36}\.(pdf|jpg|png|webp|gif)$/.test(name || "")) return no("That upload is not part of this piece.");
      // Size and type come from storage, not from the browser.
      const { data: found } = await db.storage.from(BUCKET).list(id, { search: name, limit: 1 });
      const stored = found?.find((file) => file.name === name);
      if (!stored) return no("The file did not arrive. Try again.");
      const { error } = await db.from("content_files").insert({
        item_id: id, path, name: text(input, "name", 160).trim() || name, type: String(stored.metadata?.mimetype || ""), size: Number(stored.metadata?.size) || 0,
        user_id: user.id, user_name: user.name
      });
      return error ? no(FAILED) : { ok: true };
    }
    case "file-del": {
      const { data: file } = await db.from("content_files").select("id, path, user_id").eq("item_id", id).eq("id", String(input.file)).maybeSingle();
      if (!file) return { ok: true };
      if (!manage && file.user_id !== user.id) return no("Only the person who added a file can delete it.");
      const removed = await db.storage.from(BUCKET).remove([String(file.path)]);
      if (removed.error) return no(FAILED);
      await db.from("content_files").delete().eq("id", file.id);
      return { ok: true };
    }

    case "details":
      return saveDetails(user, item, input);
    case "stage":
      return moveStage(user, item, input);
    case "links": {
      if (!manage && item.assignee_id !== user.id) return no("Only a manager or the writer can add links.");
      const posted = linksFrom(input.posted);
      if (!posted) return no("One of the links does not look right. Copy it from the address bar.");
      const { error } = await db.from("content_items").update({ posted, updated_at: new Date().toISOString(), updated_by_name: user.name }).eq("id", id);
      return error ? no(FAILED) : { ok: true };
    }
    case "delete": {
      const early = item.stage === "idea" || item.stage === "writing";
      if (!manage && !(early && item.created_by === user.id)) return no("Only a manager can delete this.");
      const { data: files } = await db.from("content_files").select("path").eq("item_id", id);
      const { error } = await db.from("content_items").delete().eq("id", id);
      if (error) return no(FAILED);
      if (files?.length) await db.storage.from(BUCKET).remove(files.map((file) => String(file.path)));
      await logActivity(user, "content", "Deleted a content piece", nameOf(item));
      return { ok: true };
    }
    default:
      return no("Unknown change.");
  }
}

function linksFrom(raw: unknown) {
  const result: Record<string, string> = {};
  for (const { id } of PLATFORMS) {
    const link = cleanUrl(String((raw as Record<string, unknown> | null)?.[id] ?? "").slice(0, 1000));
    if (link === null) return null;
    if (link) result[id] = link;
  }
  return result;
}

async function saveDetails(user: StaffUser, item: Piece, input: Input): Promise<Answer> {
  const manage = manages(user);
  const change: Record<string, unknown> = {};
  if (Array.isArray(input.platforms)) change.platforms = [...new Set(input.platforms.filter(isPlatform))];
  if (isKind(input.kind)) {
    if (locked(item, user)) return no(LOCKED);
    change.kind = input.kind;
  }
  if ("due_on" in input) {
    // A writer may pick a first date, but not push back one that was set.
    if (!manage && item.due_on) return no("Ask a manager to change the date.");
    change.due_on = isDay(input.due_on) ? input.due_on : null;
  }
  if (isId(input.brand_id)) {
    if (!manage) return no("Only a manager can move this to another brand.");
    change.brand_id = input.brand_id;
  }
  let assigned = "";
  if ("assignee_id" in input) {
    const wanted = isId(input.assignee_id) ? input.assignee_id : "";
    if (!manage && (item.assignee_id || wanted !== user.id)) return no("Only a manager can choose who does this.");
    const person = wanted ? await getUserById(wanted) : null;
    if (wanted && (!person?.active || !can(person, "content", "view"))) return no("That person has no access to the Content studio.");
    change.assignee_id = person?.id || null;
    change.assignee_name = person?.name || "";
    if (person && person.id !== user.id && person.id !== item.assignee_id) assigned = person.id;
  }
  if (!Object.keys(change).length) return { ok: true };
  const { error } = await admin().from("content_items").update({ ...change, updated_at: new Date().toISOString(), updated_by_name: user.name }).eq("id", item.id);
  if (error) return no(FAILED);
  if (assigned) await notify(assigned, { kind: "content", body: `${user.name} gave you: ${nameOf(item)}`, link: `${STUDIO}/${item.id}` });
  return { ok: true };
}

async function moveStage(user: StaffUser, item: Piece, input: Input): Promise<Answer> {
  const db = admin();
  const manage = manages(user);
  const to = input.to;
  if (!isStage(to)) return no("Unknown stage.");
  if (isStage(input.from) && input.from !== item.stage) return { ...no("Someone else just moved this. Look at where it is now."), moved: true };
  const problem = moveProblem(item.stage, to, manage);
  if (problem) return no(problem);

  const now = new Date().toISOString();
  const position = Number.isFinite(input.position) ? Number(input.position) : item.position;
  if (item.stage === to) {
    const { error } = await db.from("content_items").update({ position }).eq("id", item.id);
    return error ? no(FAILED) : { ok: true };
  }

  const note = text(input, "note", 2000).trim();
  const sentBack = item.stage === "review" && (to === "writing" || to === "idea") && user.id !== item.assignee_id && manage;
  if (sentBack && !note) {
    const { count } = await db.from("content_notes").select("id", { count: "exact", head: true }).eq("item_id", item.id).is("done_at", null);
    if (!count) return no("Open it and write what should change, so the writer knows what to do.");
  }

  const change: Record<string, unknown> = { stage: to, position, updated_at: now, updated_by_name: user.name, returned: sentBack };
  if (to === "review") change.submitted_at = now;
  if (to === "ready") Object.assign(change, { approved_at: item.stage === "posted" ? item.approved_at : now, approved_by_name: item.stage === "posted" ? item.approved_by_name : user.name, posted_at: null });
  if (to === "posted") {
    change.posted_at = now;
    if (!item.approved_at) Object.assign(change, { approved_at: now, approved_by_name: user.name });
    if (input.posted) {
      const posted = linksFrom(input.posted);
      if (!posted) return no("One of the links does not look right. Copy it from the address bar.");
      change.posted = posted;
    }
  }
  if (["idea", "writing", "review"].includes(to)) Object.assign(change, { approved_at: null, approved_by_name: "", posted_at: null });

  // Only when it is still where this person saw it.
  const { data, error } = await db.from("content_items").update(change).eq("id", item.id).eq("stage", item.stage).select("id");
  if (error) return no(FAILED);
  if (!data?.length) return { ...no("Someone else just moved this. Look at where it is now."), moved: true };

  const reopened = item.stage === "ready" || item.stage === "posted";
  const event = to === "review" ? "submitted" : to === "posted" ? "posted" : to === "ready" && !reopened ? "approved" : sentBack ? "returned" : reopened ? "reopened" : "";
  if (event) await record(user, item, event, note);
  if (note && sentBack) await db.from("content_notes").insert({ item_id: item.id, spot: "", user_id: user.id, user_name: user.name, body: note });

  const link = `${STUDIO}/${item.id}`;
  const name = nameOf(item);
  if (event === "submitted") {
    await logActivity(user, "content", "Sent content for review", name);
    for (const person of await reviewersOf(item, user)) {
      await notify(person.id, { kind: "content", body: `${user.name} sent “${name}” for review`, link, email: { to: person.email, subject: `Review: ${name}` } });
    }
  } else if (event && item.assignee_id && item.assignee_id !== user.id) {
    const words = { approved: `Approved: ${name}`, returned: `Sent back: ${name}${note ? `. ${note}` : ""}`, reopened: `Reopened: ${name}`, posted: `Posted: ${name}` }[event];
    if (words) await notify(item.assignee_id, { kind: "content", body: words, link });
  }
  if (event === "approved") await logActivity(user, "content", "Approved content", name);
  return { ok: true, event };
}

async function tellAboutNote(user: StaffUser, item: Piece, body: string) {
  const [people, here] = await Promise.all([staffDirectory().catch(() => []), watching(item.id)]);
  const lower = body.toLowerCase();
  const named = people.filter((person) => {
    const first = person.name.split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return lower.includes(`@${person.name.toLowerCase()}`) || (first && new RegExp(`@${first}\\b`).test(lower));
  });
  const told = new Set([user.id, ...here]);
  const access = new Set((await contentPeople()).map((person) => person.id));
  for (const id of [...named.map((person) => person.id), item.assignee_id, item.created_by]) {
    if (!id || told.has(id) || !access.has(id)) continue;
    told.add(id);
    await notify(id, { kind: "content", body: `${user.name} on “${nameOf(item)}”: ${body.slice(0, 160)}`, link: `${STUDIO}/${item.id}` });
  }
}
