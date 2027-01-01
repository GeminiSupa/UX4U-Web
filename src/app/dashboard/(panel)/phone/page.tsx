import { headers } from "next/headers";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { deskTime } from "@/lib/time";
import { cancelMessage, revokePhone } from "@/lib/relay-actions";
import { listDevices, listOutbox, relayReady, type OutboxItem, type RelayDevice } from "@/lib/relay";
import { KeepFresh } from "@/components/relay/KeepFresh";
import { PairPhone } from "@/components/relay/PairPhone";
import { SendPanel } from "@/components/relay/SendPanel";
import { ViewOnly } from "@/components/ViewOnly";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";

export const dynamic = "force-dynamic";

const STATUS: Record<OutboxItem["status"], { label: string; className: string }> = {
  queued: { label: "Queued", className: "bg-amber-100 text-amber-800" },
  sending: { label: "Sending", className: "bg-sky-100 text-sky-800" },
  unconfirmed: { label: "Not confirmed", className: "bg-orange-100 text-orange-900" },
  sent: { label: "Sent", className: "bg-moss/15 text-moss" },
  failed: { label: "Failed", className: "bg-red-100 text-red-800" },
  canceled: { label: "Canceled", className: "bg-ink/10 text-ink/50" }
};

export default async function PhoneLinkPage() {
  const user = await requireArea("phone", "view");
  const isOwner = user.role === "owner";
  const canMessage = can(user, "phone", "edit");

  const ready = await relayReady();
  const headerList = await headers();
  const host = headerList.get("host") || "";
  const proto = headerList.get("x-forwarded-proto") || "https";
  // The address this page is open on. A forwarding one (ux4u.site) would lose the phone's token.
  const base = `${proto}://${host}`;

  const [devices, outbox] = ready
    ? await Promise.all([listDevices(), listOutbox(50)])
    : [[] as RelayDevice[], [] as OutboxItem[]];
  const anyOnline = devices.some((device) => device.online);
  const linked = devices.some((device) => device.status === "active");
  const tapPhones = new Set(devices.filter((device) => device.tapToSend).map((device) => device.id));
  const changing = devices.some((device) => device.status === "pending" && !device.codeExpired) || outbox.some((item) => item.status === "queued" || item.status === "sending");

  return (
    <div className="max-w-3xl space-y-6">
      {changing ? <KeepFresh /> : null}
      <div>
        <h1 className="font-serif text-2xl">Phone link</h1>
        <p className="mt-1 text-sm text-ink/65">
          Send texts and WhatsApp messages from here through your own phone. Your phone does the sending, so the numbers come from your SIM and WhatsApp.
        </p>
      </div>

      {!ready ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Almost ready. Run <code>supabase/messaging.sql</code> in the Supabase SQL editor once, then reload this page.
        </div>
      ) : null}

      <ViewOnly show={!canMessage} />

      {ready ? <PairPhone base={base} isOwner={isOwner} /> : null}

      {ready ? (
        <section className="rounded-2xl border border-ink/10 bg-white p-5">
          <h2 className="font-serif text-xl">Linked phones</h2>
          {devices.length ? (
            <ul className="mt-3 divide-y divide-ink/5">
              {devices.map((device) => (
                <li key={device.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${device.online ? "bg-moss" : device.status === "pending" && !device.codeExpired ? "bg-amber-400" : "bg-ink/20"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{device.name}</span>
                    <span className="block text-xs text-ink/50">
                      {device.status === "pending"
                        ? device.codeExpired
                          ? `Code expired.${isOwner ? " Make a new one above." : " Ask an owner for a new one."}`
                          : "Waiting to pair…"
                        : device.online
                          ? "Online now"
                          : device.lastSeenAt
                            ? `Last seen ${deskTime(device.lastSeenAt)}`
                            : "Not sending yet"}
                      {device.appVersion ? ` · app ${device.appVersion.replace("-texts", ", texts only").replace("-tap", "")}` : ""}
                    </span>
                    {device.outdated ? (
                      <span className="block text-xs font-medium text-red-800">This phone has an old version of the app, which can stop sending without saying so. Install the new one with the steps above.</span>
                    ) : null}
                    {device.status === "active" && !device.online ? (
                      <span className="block text-xs text-amber-800">This phone is not asking for messages. Open UX4U Relay on it and press Start sending. If the app says it is not paired, unlink it here and make a new code.</span>
                    ) : null}
                  </span>
                  {isOwner ? (
                    <form action={revokePhone}>
                      <input type="hidden" name="id" value={device.id} />
                      <ConfirmSubmit
                        label={device.status !== "pending" ? "Unlink" : device.codeExpired ? "Remove" : "Cancel"}
                        question={device.status === "pending" ? `Remove the code for ${device.name}?` : `Unlink ${device.name}? It will stop sending until you pair it again.`}
                        className="min-h-8 rounded-full px-3 text-xs text-red-800 hover:bg-red-50"
                      />
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink/55">No phone linked yet.{isOwner ? " Make a code above to add one." : " Ask an owner for a code."}</p>
          )}
        </section>
      ) : null}

      {ready && canMessage ? (
        <section className="rounded-2xl border border-ink/10 bg-white p-5">
          <h2 className="font-serif text-xl">Send a message</h2>
          {!anyOnline ? (
            <p className="mt-1 text-sm text-ink/55">{linked ? "The phone is not connected right now. Messages wait here and go out when it is." : "No phone is linked yet, so nothing can be sent."}</p>
          ) : null}
          <div className="mt-4">
            <SendPanel />
          </div>
        </section>
      ) : null}

      {ready ? (
        <section className="rounded-2xl border border-ink/10 bg-white p-5">
          <h2 className="font-serif text-xl">Recent messages</h2>
          {outbox.length ? (
            <ul className="mt-3 divide-y divide-ink/5">
              {outbox.map((item) => {
                // The phone has it and a person has to press Send, however long that takes.
                const onPhone = item.channel === "whatsapp" && tapPhones.has(item.deviceId) && (item.status === "sending" || item.status === "unconfirmed");
                const badge = onPhone ? { label: "Waiting on the phone", className: "bg-amber-100 text-amber-800" } : STATUS[item.status];
                return (
                  <li key={item.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5 text-sm">
                    <span className={`mt-0.5 rounded-full px-2 py-0.5 text-xs ${badge.className}`}>{badge.label}</span>
                    <span className="min-w-0 flex-1">
                      <span className="text-ink/80">{item.body}</span>
                      <span className="block text-xs text-ink/50">
                        {item.channel === "whatsapp" ? "WhatsApp" : "SMS"} · {item.toLabel ? `${item.toLabel} · ` : ""}{item.toNumber} · {deskTime(item.createdAt)}
                        {item.createdByName ? ` · by ${item.createdByName}` : ""}
                      </span>
                      {onPhone ? (
                        <span className="block text-xs text-amber-800">On the phone, tap the notification or open UX4U Relay. Press Send in WhatsApp, then Yes, sent.</span>
                      ) : null}
                      {item.status === "unconfirmed" && !onPhone ? (
                        <span className="block text-xs text-orange-900">The phone did not report back. Check the phone before sending this again, it may have gone out.</span>
                      ) : null}
                      {item.status === "failed" && item.error ? <span className="block text-xs text-red-700">{item.error}</span> : null}
                    </span>
                    {item.status === "queued" && canMessage ? (
                      <form action={cancelMessage}>
                        <input type="hidden" name="id" value={item.id} />
                        <button type="submit" className="min-h-8 rounded-full px-3 text-xs text-ink/60 hover:bg-ink/5">Cancel</button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink/55">Nothing sent yet.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
