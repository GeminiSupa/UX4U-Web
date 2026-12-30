import { CopyButton } from "@/components/CopyButton";

/**
 * Installs the version that presses Send in WhatsApp, from any Windows computer. It gets Google's own
 * phone tool (adb), waits for the phone and installs the newest downloaded UX4U-Relay-auto file.
 */
const INSTALL = [
  '$t = "$env:TEMP\\ux4u-relay"',
  "New-Item -ItemType Directory -Force $t | Out-Null",
  '$f = Get-ChildItem "$((New-Object -ComObject Shell.Application).NameSpace(\'shell:Downloads\').Self.Path)\\UX4U-Relay-auto*.apk" | Sort-Object LastWriteTime | Select-Object -Last 1',
  "if (-not $f) { Write-Host 'Download the automatic version first.' } else { " +
    // Without the tool there is nothing to run, so stop there.
    'curl.exe -sSfL -o "$t\\tools.zip" https://dl.google.com/android/repository/platform-tools-latest-windows.zip; ' +
    "if ($LASTEXITCODE) { Write-Host 'No internet, or it is blocked here.'; return }; " +
    'Expand-Archive -Force "$t\\tools.zip" $t; ' +
    "Write-Host 'Look at the phone and press Allow.'; " +
    '& "$t\\platform-tools\\adb.exe" wait-for-device install -r $f.FullName; ' +
    "if ($LASTEXITCODE) { Write-Host 'Not installed. If the line above says UPDATE_INCOMPATIBLE, uninstall the old UX4U Relay on the phone and paste this again.' }; " +
    '& "$t\\platform-tools\\adb.exe" kill-server }'
].join("; ");

export function AutoVersion() {
  return (
    <details className="mt-4 rounded-xl border border-ink/10 p-4 text-sm text-ink/75">
      <summary className="cursor-pointer font-medium text-ink">WhatsApp that sends by itself (needs a Windows computer and a USB cable)</summary>
      <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">WhatsApp can ban a number for automatic sending. Use a second number. Take the PIN or pattern off that phone, because WhatsApp cannot be opened on a locked phone.</p>
      <ol className="mt-3 list-decimal space-y-3 pl-5">
        <li>
          On the computer, open this page and
          <a href="/api/relay/app?version=auto" className="mx-1.5 inline-flex min-h-9 items-center rounded-full border border-ink/15 px-4 hover:bg-ink/5">Download the automatic version</a>
        </li>
        <li>On the phone, open Settings, About phone, Software information, and tap Build number 7 times. Then go back to Settings, open Developer options and turn on USB debugging.</li>
        <li>Connect the phone to the computer with a USB cable.</li>
        <li>
          On the computer, open PowerShell from the Start menu, paste this and press Enter. When the phone asks to allow USB debugging, press Allow.
          <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-paper p-3 text-xs">{INSTALL}</pre>
          <span className="mt-2 block"><CopyButton value={INSTALL} label="Copy" /></span>
        </li>
        <li>When it says Success, open UX4U Relay on the phone and turn on WhatsApp automation and press Keep running with the screen off. If you had to uninstall the old app, link the phone again with a new code.</li>
        <li>Turn USB debugging off again.</li>
      </ol>
    </details>
  );
}
