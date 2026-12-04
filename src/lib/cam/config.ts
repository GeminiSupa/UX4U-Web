import "server-only";

/**
 * How the Home Cam pages exchange connection-setup messages.
 * - supabase: Supabase Realtime broadcast channels (works on Vercel). Needs SUPABASE_URL and SUPABASE_ANON_KEY.
 *   The anon key is designed to be public; every table has row level security, so it only reaches what
 *   the policies allow (published content), plus Realtime broadcast.
 * - dev: an in-memory relay in /api/cam/signal. Only for `next dev`, where one server process holds it.
 * - none: production without Supabase. The pages explain what is missing.
 */
export type SignalConfig =
  | { kind: "supabase"; url: string; anonKey: string }
  | { kind: "dev" }
  | { kind: "none" };

export function signalConfig(): SignalConfig {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (url && anonKey) return { kind: "supabase", url, anonKey };
  if (process.env.NODE_ENV !== "production") return { kind: "dev" };
  return { kind: "none" };
}
