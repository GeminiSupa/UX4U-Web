import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SignalConfig } from "./config";
import { isSignalMessage, type SignalMessage } from "./protocol";

/** A connection-setup channel for one room. Messages from `selfId` are never delivered back. */
export interface SignalLink {
  send(msg: SignalMessage): void;
  close(): void;
}

type Handler = (msg: SignalMessage) => void;

export async function openSignal(
  config: SignalConfig,
  room: string,
  selfId: string,
  onMessage: Handler
): Promise<SignalLink> {
  const deliver = (value: unknown) => {
    if (isSignalMessage(value) && value.from !== selfId) onMessage(value);
  };
  if (config.kind === "supabase") return openSupabase(config.url, config.anonKey, room, deliver);
  if (config.kind === "dev") return openDevRelay(room, deliver);
  throw new Error("Signaling is not configured: set SUPABASE_URL and SUPABASE_ANON_KEY.");
}

let supabase: SupabaseClient | null = null;

async function openSupabase(
  url: string,
  anonKey: string,
  room: string,
  deliver: (value: unknown) => void
): Promise<SignalLink> {
  supabase ??= createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const client = supabase;
  const channel = client.channel(`homecam:${room}`, { config: { broadcast: { self: false } } });
  channel.on("broadcast", { event: "signal" }, ({ payload }) => deliver(payload));

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    channel.subscribe((status, err) => {
      if (settled) return;
      if (status === "SUBSCRIBED") {
        settled = true;
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        settled = true;
        reject(err ?? new Error(`Realtime channel ${status.toLowerCase()}`));
      }
    });
  });

  return {
    send(msg) {
      void channel.send({ type: "broadcast", event: "signal", payload: msg });
    },
    close() {
      void client.removeChannel(channel);
    }
  };
}

/** Local development relay: POST to publish, poll to receive. */
async function openDevRelay(room: string, deliver: (value: unknown) => void): Promise<SignalLink> {
  const endpoint = "/api/cam/signal";
  let after = 0;
  let open = true;

  // Start from the newest message so old setup messages from earlier sessions are skipped.
  const first = await fetch(`${endpoint}?room=${room}&after=-1`, { cache: "no-store" });
  if (!first.ok) throw new Error("The local signaling relay is unavailable.");
  after = ((await first.json()) as { last: number }).last;

  const poll = async () => {
    while (open) {
      try {
        const res = await fetch(`${endpoint}?room=${room}&after=${after}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { last: number; messages: unknown[] };
          after = data.last;
          data.messages.forEach(deliver);
        }
      } catch {
        // Dev server restarting; try again shortly.
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  };
  void poll();

  return {
    send(msg) {
      // keepalive lets the "bye" sent while a page closes still reach the relay.
      void fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room, msg }),
        keepalive: true
      }).catch(() => undefined);
    },
    close() {
      open = false;
    }
  };
}
