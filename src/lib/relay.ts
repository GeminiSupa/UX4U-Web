import "server-only";
import { randomBytes } from "node:crypto";
import { advanceLead } from "./crm";
import { cleanNumber, numberProblem, type Channel } from "./phone-numbers";
import { admin } from "./supabase";
import { sha256Hex } from "./session";
import { deskDayStart } from "./time";

/**
 * Phone relay. The dashboard drops outbound messages into relay_outbox; a paired Android phone
 * (relay_devices) polls, sends them with its own SIM (SMS) or WhatsApp, and reports back.
 * Pairing: the owner makes a short code, the phone redeems it once for a long-lived token.
 * See messaging.sql for the tables and apps/ux4u-relay/README.md for setup.
 */

export type { Channel };

export type RelayDevice = {
  id: string;
  name: string;
  platform: string;
  status: "pending" | "active" | "revoked";
  /** Nobody typed the pairing code in time, so it no longer works. */
  codeExpired: boolean;
  appVersion: string;
  pairedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  /** True when the phone has checked in within the last few minutes. */
  online: boolean;
  /** Older than the app on the Phone link page. Before 1.3 it stops when the screen goes off and hides errors. */
  outdated: boolean;
  /** App 1.3 from the dashboard, which could not send WhatsApp at all. */
  textsOnly: boolean;
  /** The app from the dashboard since 1.4: a person presses Send in WhatsApp (see apps/ux4u-relay). */
  tapToSend: boolean;
};

export type OutboxItem = {
  id: string;
  /** The phone that took it. */
  deviceId: string;
  channel: Channel;
  toNumber: string;
  toLabel: string;
  body: string;
  /** "unconfirmed" is not stored: the phone took the message but has not said what happened. */
  status: "queued" | "sending" | "unconfirmed" | "sent" | "failed" | "canceled";
  createdByName: string;
  error: string;
  createdAt: string;
  sentAt: string | null;
};

/** One job as the phone receives it. */
export type RelayJob = { id: string; channel: Channel; to: string; body: string; name: string };

const PAIR_TTL_MS = 10 * 60 * 1000; // ten minutes to type the code into the phone
const ONLINE_MS = 3 * 60 * 1000; // "online" if seen within three minutes
const PULL_LIMIT = 1; // one at a time, so a phone that dies mid-send leaves at most one message in doubt
const UNCONFIRMED_MS = 10 * 60 * 1000; // no report after this long means we do not know if it was sent
const MAX_PENDING_PER_OWNER = 3; // stale pairing codes to keep around

/** WhatsApp bans numbers that send a lot by machine. Counted for the whole studio, because it is one number. */
const WHATSAPP_PER_DAY = 30;

/** The version of the files in apps/ux4u-relay/release. Raise it together with them. */
const CURRENT_APP = 1.6;

const isTextsOnly = (appVersion: unknown) => String(appVersion || "").endsWith("-texts");

function hashToken(token: string) {
  return sha256Hex(`relay:${process.env.DASHBOARD_SECRET || ""}:${token}`);
}

/** A code the owner reads to the phone. No look-alike characters (no 0/O, 1/I). */
function makePairCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  let code = "";
  for (let index = 0; index < 8; index += 1) code += alphabet[bytes[index] % alphabet.length];
  return code;
}

const normalizeCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Pretty form for the dashboard: ABCD-EFGH. */
export const formatPairCode = (code: string) => {
  const clean = normalizeCode(code);
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
};

function makeToken() {
  return randomBytes(32).toString("base64url");
}

/** Pull the bearer token out of an Authorization header. */
export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : "";
}

function mapDevice(row: Record<string, unknown>): RelayDevice {
  const lastSeenAt = row.last_seen_at ? String(row.last_seen_at) : null;
  const online = row.status === "active" && !!lastSeenAt && Date.now() - Date.parse(lastSeenAt) < ONLINE_MS;
  return {
    id: String(row.id),
    name: String(row.name || "Phone"),
    platform: String(row.platform || "android"),
    status: (row.status === "active" ? "active" : row.status === "revoked" ? "revoked" : "pending") as RelayDevice["status"],
    codeExpired: row.status === "pending" && !(Date.parse(String(row.pair_expires || "")) > Date.now()),
    appVersion: String(row.app_version || ""),
    pairedAt: row.paired_at ? String(row.paired_at) : null,
    lastSeenAt,
    createdAt: String(row.created_at || ""),
    online,
    outdated: row.status === "active" && !!row.app_version && !(Number.parseFloat(String(row.app_version)) >= CURRENT_APP),
    textsOnly: isTextsOnly(row.app_version),
    tapToSend: String(row.app_version || "").endsWith("-tap")
  };
}

function mapOutbox(row: Record<string, unknown>): OutboxItem {
  // The row stays "sending" in the database, so a late report from the phone still settles it.
  const unconfirmed =
    row.status === "sending" && Date.now() - Date.parse(String(row.claimed_at || row.created_at)) > UNCONFIRMED_MS;
  return {
    id: String(row.id),
    deviceId: String(row.device_id || ""),
    channel: (row.channel === "whatsapp" ? "whatsapp" : "sms") as Channel,
    toNumber: String(row.to_number || ""),
    toLabel: String(row.to_label || ""),
    body: String(row.body || ""),
    status: (unconfirmed ? "unconfirmed" : String(row.status || "queued")) as OutboxItem["status"],
    createdByName: String(row.created_by_name || ""),
    error: String(row.error || ""),
    createdAt: String(row.created_at || ""),
    sentAt: row.sent_at ? String(row.sent_at) : null
  };
}

/** True once messaging.sql has been run. */
export async function relayReady(): Promise<boolean> {
  try {
    const { error } = await admin().from("relay_devices").select("id").limit(1);
    return !error;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- Pairing (owner side)

/** Make a fresh pairing code for a new phone. Returns the code to show the owner once. */
export async function createPairing(userId: string, name: string): Promise<{ code: string; expiresAt: string }> {
  const supabase = admin();
  // Clear out this owner's old unused codes so the list does not fill up.
  const { data: stale } = await supabase
    .from("relay_devices")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .range(MAX_PENDING_PER_OWNER - 1, 999);
  if (stale?.length) {
    await supabase.from("relay_devices").delete().in("id", stale.map((row) => String(row.id)));
  }
  const code = makePairCode();
  const expiresAt = new Date(Date.now() + PAIR_TTL_MS).toISOString();
  const { error } = await supabase.from("relay_devices").insert({
    user_id: userId,
    name: (name || "Phone").slice(0, 60),
    status: "pending",
    pair_code: code,
    pair_expires: expiresAt
  });
  if (error) throw new Error("Could not start pairing. Run supabase/messaging.sql in Supabase.");
  return { code: formatPairCode(code), expiresAt };
}

/** The phone redeems a code for a token. One use only. */
export async function redeemPairing(
  rawCode: string,
  appVersion: string
): Promise<{ token: string; deviceId: string; name: string } | null> {
  const code = normalizeCode(rawCode);
  if (code.length !== 8) return null;
  const supabase = admin();
  const { data, error } = await supabase
    .from("relay_devices")
    .select("id, name, pair_expires")
    .eq("status", "pending")
    .eq("pair_code", code)
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  if (!data.pair_expires || Date.parse(String(data.pair_expires)) < Date.now()) return null;
  const token = makeToken();
  const now = new Date().toISOString();
  const { data: paired, error: updateError } = await supabase
    .from("relay_devices")
    .update({
      status: "active",
      token_hash: await hashToken(token),
      pair_code: null,
      pair_expires: null,
      app_version: appVersion.slice(0, 40),
      paired_at: now
      // last_seen_at stays empty until the phone asks for messages, so "Online" always means it is sending.
    })
    .eq("id", data.id)
    .eq("status", "pending") // guard against a second phone racing for the same code
    .select("id")
    .maybeSingle();
  if (updateError || !paired) return null;
  return { token, deviceId: String(data.id), name: String(data.name || "Phone") };
}

// ---------------------------------------------------------------- Device auth (phone side)

/**
 * Find the active phone behind a bearer token, or null when it is not linked. Throws when the database
 * cannot be asked: the phone forgets its link on "not linked", so a hiccup must not look like that.
 */
export async function deviceByToken(token: string): Promise<{ id: string; name: string } | null> {
  if (!token || token.length > 200) return null;
  const { data, error } = await admin()
    .from("relay_devices")
    .select("id, name")
    .eq("status", "active")
    .eq("token_hash", await hashToken(token))
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the phone: ${error.message}`);
  if (!data) return null;
  return { id: String(data.id), name: String(data.name || "Phone") };
}

export async function touchDevice(id: string, appVersion?: string) {
  const patch: Record<string, string> = { last_seen_at: new Date().toISOString() };
  if (appVersion) patch.app_version = appVersion.slice(0, 40);
  await admin().from("relay_devices").update(patch).eq("id", id);
}

// ---------------------------------------------------------------- Queue

/**
 * WhatsApp messages that count towards today: taken by a phone today, or still waiting for one, whatever
 * day they were written. Without the waiting ones, a phone that was off for days would send them all at once.
 * Failed and cancelled ones did not go out. Null when the database cannot be asked.
 */
async function whatsAppToday(): Promise<number | null> {
  const messages = () => admin().from("relay_outbox").select("id", { count: "exact", head: true }).eq("channel", "whatsapp");
  const [waiting, taken] = await Promise.all([
    messages().eq("status", "queued"),
    messages().in("status", ["sending", "sent"]).gte("claimed_at", deskDayStart())
  ]);
  if (waiting.error || taken.error) return null;
  return (waiting.count || 0) + (taken.count || 0);
}

/** Add one message to the queue. Returns an error string, or "" on success. */
export async function queueMessage(input: {
  channel: Channel;
  to: string;
  body: string;
  label?: string;
  userId: string;
  userName: string;
  /** The inquiry or lead this is about. */
  about?: { kind: "inquiry" | "application" | "lead"; id: string } | null;
}): Promise<string> {
  const number = cleanNumber(input.channel, input.to);
  if (!number) return numberProblem(input.channel, input.to);
  const body = input.body.replace(/\r\n/g, "\n").trim().slice(0, 2000);
  if (!body) return "Write a message first.";
  // Nothing sends until a phone is linked and online, so say so early.
  const { data: active } = await admin().from("relay_devices").select("app_version").eq("status", "active");
  if (!active?.length) return "Link your phone first on the Phone link page.";
  if (input.channel === "whatsapp" && active.every((device) => isTextsOnly(device.app_version))) {
    return "The app on the phone is an older one that only sends texts. On the phone, open Phone link and press Get the app to update it.";
  }
  if (input.channel === "whatsapp") {
    const used = await whatsAppToday();
    if (used === null) return "Could not check today's WhatsApp limit. Try again in a moment.";
    if (used >= WHATSAPP_PER_DAY) {
      return `Today's ${WHATSAPP_PER_DAY} WhatsApp messages are used up, counting those still waiting. The limit helps keep WhatsApp from banning your number. Try again tomorrow, or send a text.`;
    }
  }
  const row: Record<string, string | null> = {
    channel: input.channel,
    to_number: number,
    to_label: (input.label || "").slice(0, 120),
    body,
    created_by: input.userId,
    created_by_name: input.userName.slice(0, 80)
  };
  const { about } = input;
  let { error } = await admin().from("relay_outbox").insert(about ? { ...row, about_kind: about.kind, about_id: about.id } : row);
  // Until supabase/crm.sql has been run.
  if (error && about) ({ error } = await admin().from("relay_outbox").insert(row));
  if (error) return "Could not queue the message. Run supabase/messaging.sql in Supabase.";
  return "";
}

/** The phone takes the next jobs: mark them sending and hand them over. */
export async function claimForDevice(deviceId: string, appVersion = ""): Promise<RelayJob[]> {
  const supabase = admin();
  const { data, error } = await supabase
    .from("relay_outbox")
    .select("id")
    .eq("status", "queued")
    // WhatsApp messages wait for a phone that can send them.
    .in("channel", isTextsOnly(appVersion) ? ["sms"] : ["sms", "whatsapp"])
    .order("created_at", { ascending: true })
    .limit(PULL_LIMIT);
  if (error) throw new Error(`Could not read the queue: ${error.message}`);
  if (!data?.length) return [];
  const ids = data.map((row) => String(row.id));
  const { data: claimed } = await supabase
    .from("relay_outbox")
    .update({ status: "sending", device_id: deviceId, claimed_at: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "queued") // only the ones still unclaimed
    .select("id, channel, to_number, to_label, body");
  return (claimed || []).map((row) => ({
    id: String(row.id),
    channel: (row.channel === "whatsapp" ? "whatsapp" : "sms") as Channel,
    to: String(row.to_number),
    body: String(row.body),
    name: String(row.to_label || "")
  }));
}

/** The phone reports a job finished. Returns false if it does not belong to this phone. */
export async function ackMessage(deviceId: string, id: string, ok: boolean, error: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const supabase = admin();
  const { data } = await supabase
    .from("relay_outbox")
    .update(
      ok
        ? { status: "sent", sent_at: new Date().toISOString(), error: "" }
        : { status: "failed", error: (error || "The phone could not send it.").slice(0, 300) }
    )
    .eq("id", id)
    .eq("device_id", deviceId)
    .eq("status", "sending")
    .select("*")
    .maybeSingle();
  if (data && ok) await markAnswered(data);
  return !!data;
}

/** Answered by phone is answered too, but only once the message has really gone out. */
async function markAnswered(row: Record<string, unknown>) {
  const id = String(row.about_id || "");
  if (!id) return;
  try {
    if (row.about_kind === "lead") await advanceLead(id, "contacted");
    if (row.about_kind === "inquiry") {
      const now = new Date().toISOString();
      const { data } = await admin().from("inquiries").update({ replied_at: now, read_at: now }).eq("id", id).select("*").maybeSingle();
      await advanceLead(data?.lead_id, "contacted");
    }
  } catch {
    // The message is out and recorded; the phone must not report it again because of this.
  }
}

// ---------------------------------------------------------------- Reads for the dashboard

/** Whether this phone would pick up such a message right now. */
export const sendsNow = (phone: RelayDevice, channel: Channel) => phone.online && !(channel === "whatsapp" && phone.textsOnly);

/** What the send panel needs to warn about before anyone writes a message. */
export type PhonesNow = { linked: boolean; sms: boolean; whatsapp: boolean };

export const phonesNow = (devices: RelayDevice[]): PhonesNow => ({
  linked: devices.some((phone) => phone.status === "active"),
  sms: devices.some((phone) => sendsNow(phone, "sms")),
  whatsapp: devices.some((phone) => sendsNow(phone, "whatsapp"))
});

export async function listDevices(): Promise<RelayDevice[]> {
  const { data } = await admin()
    .from("relay_devices")
    .select("*")
    .neq("status", "revoked")
    .order("created_at", { ascending: false });
  return (data || []).map(mapDevice);
}

/** False when the database did not take it, so the phone is still linked. */
export async function revokeDevice(id: string): Promise<boolean> {
  const { error } = await admin().from("relay_devices").update({ status: "revoked", token_hash: null }).eq("id", id);
  return !error;
}

export async function listOutbox(limit = 50): Promise<OutboxItem[]> {
  const { data } = await admin()
    .from("relay_outbox")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 200));
  return (data || []).map(mapOutbox);
}

/** Cancel a message that has not been picked up yet. */
export async function cancelQueued(id: string): Promise<boolean> {
  const { data } = await admin()
    .from("relay_outbox")
    .update({ status: "canceled" })
    .eq("id", id)
    .eq("status", "queued")
    .select("id")
    .maybeSingle();
  return !!data;
}
