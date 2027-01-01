/** Desk times are shown in the studio's own time zone; the server itself runs on UTC. */
const ZONE = "Asia/Karachi";

export function deskTime(value: string | null | undefined, empty = "") {
  if (!value) return empty;
  return new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: ZONE });
}

/** Time for today, day and month otherwise. For tight lists. */
export function shortTime(value: string) {
  const date = new Date(value);
  const day = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: ZONE });
  return day(date) === day(new Date())
    ? date.toLocaleTimeString("en-GB", { timeStyle: "short", timeZone: ZONE })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: ZONE });
}

/** When the studio's day began, for counting what happened today. */
export function deskDayStart(now = new Date()) {
  return new Date(`${now.toLocaleDateString("en-CA", { timeZone: ZONE })}T00:00:00+05:00`).toISOString();
}
