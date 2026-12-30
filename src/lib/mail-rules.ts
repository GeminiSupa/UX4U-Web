/** How an incoming email is sorted. Pure logic with no server access, so every rule can be tested on its own. */

export type MailFile = { part: string; name: string; type: string; size: number };

type Node = {
  part?: string;
  type?: string;
  size?: number;
  encoding?: string;
  disposition?: string;
  parameters?: Record<string, string>;
  dispositionParameters?: Record<string, string>;
  childNodes?: Node[];
};

const MACHINE = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounces?|notifications?|newsletters?|alerts?|updates?|news|marketing|receipts?|automated)([+._-][^@]*)?@/i;

/** Sent by a machine: newsletters, receipts, bounces, out-of-office notes. `headers` is the raw header text. */
export function isAutomatic(from: string, headers: string) {
  return (
    MACHINE.test(from) ||
    /^auto-submitted:[ \t]*auto-/im.test(headers) ||
    /^list-(unsubscribe|id):/im.test(headers) ||
    /^precedence:[ \t]*(bulk|list|junk)/im.test(headers)
  );
}

/** The files someone attached, without the logos in their signature. */
export function filesIn(root: Node | undefined): MailFile[] {
  const files: MailFile[] = [];
  const walk = (node: Node, only: boolean) => {
    if (node.childNodes?.length) return node.childNodes.forEach((child) => walk(child, false));
    const name = (node.dispositionParameters?.filename || node.parameters?.name || "").replace(/[\0-\x1f/\\]+/g, "_").trim();
    const type = (node.type || "").toLowerCase();
    const attached = node.disposition === "attachment" || (Boolean(name) && !/^(image|text)\//.test(type));
    if (!attached) return;
    const encoded = Number(node.size) || 0;
    files.push({
      part: node.part || (only ? "1" : ""),
      name: (name || `file.${type.split("/")[1] || "bin"}`).slice(0, 160),
      type,
      size: Math.round(node.encoding?.toLowerCase() === "base64" ? encoded * 0.73 : encoded)
    });
  };
  if (root) walk(root, true);
  return files.filter((file) => file.part).slice(0, 20);
}

/** "Re: Fwd: Hello" → "Hello" */
export const plainSubject = (subject: string) => subject.replace(/^(\s*(re|fwd?|aw|wg)\s*:\s*)+/i, "").trim();

/** A name to show for someone whose mail app sends none. */
export const nameFrom = (name: string, from: string) => name.replace(/^["'\s]+|["'\s]+$/g, "") || from.split("@")[0] || from;
