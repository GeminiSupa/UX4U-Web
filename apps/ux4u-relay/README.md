# UX4U Relay (Android)

The phone half of the dashboard's **Phone link** feature. It pairs with your UX4U dashboard, watches
the message queue, and sends each message you queue there:

- **SMS** — through this phone's own SIM, using your normal texting plan.
- **WhatsApp** — by opening the chat with the text prefilled. Then either you press Send (`tap`, the version
  the dashboard offers) or an Accessibility service presses it for you (`auto`, installed over USB).

The dashboard never sends anything itself; it only queues. This phone does the sending, so messages
come from *your* number. Built to send one message at a time — **not** for bulk blasts.

> **WhatsApp warning (`auto` only).** Driving WhatsApp this way is against WhatsApp's terms and can get the number
> **banned**. Use a secondary number you can afford to lose, keep volume low, and never use it to spam.

---

## What you need

- **Android 8.0 (Oreo) or newer.** (SMS automation is Android-only; iPhone can't do it.)
- **Android Studio** (easiest), or the Android SDK + Gradle for the command line.
- A SIM with an SMS plan for texts; **WhatsApp installed and signed in** for WhatsApp.

## Two versions

| Version | Sends | How to install |
|---|---|---|
| `tap` (`1.5-tap`) | Texts by itself; WhatsApp after you press Send | **Get the app** on the dashboard |
| `auto` (`1.5`) | Texts and WhatsApp by itself | From any Windows computer over USB, with the steps on the **Phone link** page |

Google Play Protect blocks apps downloaded from the internet that declare an accessibility service
("App blocked to protect your device"), and pressing Send in WhatsApp for you needs one. So the download has none.
Both have the same app id and key, so installing one replaces the other and keeps the link.
By hand: plug the phone in with USB debugging on and run `adb install -r release/ux4u-relay-auto.apk`.

## Get the app

Open **Phone link** in the dashboard on the phone and press **Get the app**. That file is
`release/ux4u-relay.apk`. After changing the app, raise `versionCode`, `versionName` and
`CURRENT_APP` in `src/lib/relay.ts` (the dashboard flags older phones), run `assembleRelease` and copy
`app/build/outputs/apk/tap/release/app-tap-release.apk` over it, and `auto/release/app-auto-release.apk` over
`release/ux4u-relay-auto.apk`. Build on the same computer: a phone only
accepts an update signed with the same key (`~/.android/debug.keystore`), so keep a copy of that file.

## Build

### In Android Studio (recommended)
1. **Open** `apps/ux4u-relay` as a project. Android Studio finishes setup on first sync, and downloads Gradle if it is missing.
2. Plug in your phone (USB debugging on) and press **Run**, or **Build → Build APK(s)** to get an installable file at `app/build/outputs/apk/<version>/debug/`.

### Command line
This repo doesn't commit the Gradle wrapper jar. Generate it once (needs Gradle installed), then build:
```bash
cd apps/ux4u-relay
gradle wrapper        # creates gradlew + the wrapper jar
./gradlew assembleDebug
```
The APKs land in `app/build/outputs/apk/<version>/debug/`.

> **Versions.** Gradle 9.9.4, Android Gradle plugin 9.5.3 and SDK Platform 37. These work with the JDK
> that comes with Android Studio (25). The app has no library dependencies.

## Install on the phone

1. Press **Get the app** on the phone, or copy the APK there (or install straight from Android Studio).
2. Opening it will ask to **allow installing unknown apps** — allow it for your file manager/browser.

## Set it up

1. In the dashboard, open **Phone link** and press **Make a code**.
2. In the app:
   - **Server** — leave as `https://www.ux4u.site` (or your own URL).
   - **Pairing code** — type the 8-character code (e.g. `ABCD-EFGH`), or press **Open in the app** when the dashboard is open on the phone. Then **Pair this phone**.
3. **Allow sending texts (SMS)** and **keep running with the screen off** when asked. Sending then starts by itself, and a quiet notification shows while it's running.
4. `auto` version only: **Turn on WhatsApp automation** opens Android's Accessibility settings; find **UX4U Relay** and switch it on.

Now queue a message from any lead, inquiry, or the Phone link page. Within a few seconds the phone
picks it up and sends it; the dashboard shows **Sent** or **Failed**.

## How it works

- Polls `GET /api/relay/pull` every ~6 seconds with its paired token.
- **SMS** via `SmsManager`, waiting for the carrier's sent result.
- **WhatsApp in `tap`** shows a notification per message. Tapping it opens the chat with the text typed. WhatsApp
  tells other apps nothing, so the result is what the person answers: **Yes, sent** or **Don't send**. Until
  then the message is kept on the phone and the dashboard shows **Waiting on the phone**.
- **WhatsApp in `auto`** opens `https://api.whatsapp.com/send?phone=…&text=…` in WhatsApp; the Accessibility
  service (`WaAccessibilityService`) taps send only when the message box holds exactly the queued text.
  If the phone is showing someone's unsent draft, the message is reported as failed instead.
- Reports each result to `POST /api/relay/ack`. Results are saved first and retried until the dashboard
  has them. If none arrives within 10 minutes the dashboard shows **Not confirmed**; it never resends by itself.
- If the dashboard unlinks the phone, the app notices (401), shows a notification and stops until you pair again.
  The server answers 503, never 401, when it cannot check, because a 401 makes the phone forget its link.
- The app's status shows the last check and what is wrong, if anything.
- On a phone with two SIMs, texts go out on the SIM chosen for texts, or on the main SIM if none is chosen.

## Limits & tips

- **WhatsApp automation (`auto`) is fragile.** It relies on WhatsApp's send-button id (`com.whatsapp:id/send`);
  a WhatsApp redesign can break it. It also pops WhatsApp to the screen for each message.
- **Battery.** The app keeps the phone awake so it can check with the screen off. Leave the phone
  charging, or press **Stop sending** when you don't need it. Some phones (Samsung, Xiaomi, Oppo) also
  have their own list of sleeping apps; take UX4U Relay off it.
- **One at a time.** There's a deliberate pause between messages; this is not a bulk sender.
- **Daily limit.** The dashboard takes 30 WhatsApp messages a day for the whole studio (`WHATSAPP_PER_DAY` in
  `src/lib/relay.ts`), counting those still waiting. Texts have no limit there.
- **Security.** The pairing token is stored only on this phone. Unlink from the dashboard to revoke
  it. **Unlink this phone** in the app revokes it too, and says so if the dashboard could not be reached.
  The 1.5 files in `release/` were built before that: they only forget the link on the phone, so unlink in
  the dashboard as well until they are replaced.

## Package layout

```
app/src/main/java/site/ux4u/relay/       both versions
  MainActivity.kt           UI: pair, permissions, start/stop, status
  RelayService.kt           Foreground service: poll, dispatch, ack
  RelayApi.kt               HTTP client for /api/relay/{pair,pull,ack,unlink}
  SmsSender.kt              SMS via SmsManager + delivery result
  BootReceiver.kt           Restart after reboot if it was running
  Store.kt                  Saved server, token, on/off
  WhatsAppApps.kt           Which WhatsApp is installed, and the chat link
app/src/tap/java/site/ux4u/relay/
  WhatsApp.kt               Notification per message, and the answer
  WhatsAppActivity.kt       Opens the chat, then asks if it was sent
app/src/auto/java/site/ux4u/relay/
  WhatsApp.kt               Lights the screen, opens the chat and waits for the tap
  UnlockActivity.kt         Swipes the lock screen away (not a PIN or pattern)
  WaAccessibilityService.kt Taps WhatsApp's send button
  WaBridge.kt               Hand-off between the two
  AccessibilityUtil.kt      Is our accessibility service switched on?
```
