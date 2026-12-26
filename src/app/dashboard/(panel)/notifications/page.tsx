import Link from "next/link";
import { BulkBar, Pick, SelectAll } from "@/components/BulkBar";
import { requireUser } from "@/lib/auth";
import { bulkNotifications } from "@/lib/bulk-actions";
import { markAllRead } from "@/lib/team-actions";
import { admin } from "@/lib/supabase";
import { pushConfigured, pushPublicKey } from "@/lib/push";
import { deskTime } from "@/lib/time";
import { setNotificationRead } from "@/lib/toggle-actions";
import { SwitchForm } from "@/components/ToggleForm";
import { PhoneApp } from "@/components/PhoneApp";
import { WhatsAppStatus } from "@/components/WhatsAppStatus";
import { whatsappStatus } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const LIST = "bulk-notifications";

const KINDS: Record<string, string> = {
  due: "Reminder",
  assigned: "Assignment",
  mention: "Mention",
  trends: "Trend watch",
  comment: "Reply",
  review: "Review",
  approved: "Approved",
  changes: "Changes requested",
  blocker: "Blocker",
  weekly: "Weekly update",
  like: "Like",
  reblog: "Reblog",
  feed: "Team feed",
  application: "Job application",
  inquiry: "Inquiry",
  answer: "Answer",
  whatsapp: "WhatsApp"
};

type Note = { id: string; kind: string; body: string; link: string; read_at: string | null; created_at: string };

export default async function NotificationsPage() {
  const user = await requireUser();
  let notes: Note[] = [];
  if (!user.bootstrap) {
    try {
      const { data } = await admin()
        .from("notifications")
        .select("id, kind, body, link, read_at, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      notes = (data || []) as Note[];
    } catch {
      notes = [];
    }
  }
  const unread = notes.filter((note) => !note.read_at).length;

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-serif text-2xl">Notifications</h1>
        {unread ? (
          <form action={markAllRead}>
            <button type="submit" className="rounded-full border border-ink/15 px-4 py-2 text-sm">Mark all as read</button>
          </form>
        ) : null}
      </div>
      <div className="mt-6">
        <PhoneApp publicKey={pushPublicKey()} configured={pushConfigured()} disabled={Boolean(user.bootstrap)} />
        {user.role === "owner" ? <WhatsAppStatus {...whatsappStatus()} /> : null}
      </div>
      {notes.length ? <div className="mt-5 pl-4"><SelectAll list={LIST} /></div> : null}
      <ul className="mt-1 divide-y divide-ink/5 rounded-xl border border-ink/10 bg-white">
        {notes.map((note) => (
          <li key={note.id} className={`flex gap-3 px-4 py-3 text-sm first:rounded-t-xl last:rounded-b-xl ${note.read_at ? "text-ink/60" : ""}`}>
            <Pick list={LIST} value={note.id} label={note.body} />
            <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${note.read_at ? "bg-transparent" : "bg-moss"}`} />
            <span className="min-w-0 flex-1">
              {note.link.startsWith("/dashboard") ? <Link href={note.link} className="hover:underline">{note.body}</Link> : note.body}
              <span className="block text-xs text-ink/45">
                {KINDS[note.kind] || "Update"} · {deskTime(note.created_at)}
              </span>
            </span>
            <SwitchForm action={setNotificationRead} fields={{ id: note.id }} on={Boolean(note.read_at)} label="Read" text="Read" />
          </li>
        ))}
        {!notes.length ? <li className="px-4 py-8 text-center text-sm text-ink/50">Nothing yet. Reminders, assignments, replies and @mentions show up here.</li> : null}
      </ul>
      <BulkBar
        list={LIST}
        one="notification"
        many="notifications"
        action={bulkNotifications}
        buttons={[{ do: "read", label: "Mark read" }, { do: "unread", label: "Mark unread" }, { do: "delete", label: "Delete", danger: true, ask: "Delete {n}? This cannot be undone." }]}
      />
    </div>
  );
}
