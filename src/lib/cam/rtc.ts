/** Browser-side WebRTC helpers shared by the Home Cam camera and viewer pages. */

export async function fetchIceConfig(): Promise<{ iceServers: RTCIceServer[]; relay: boolean }> {
  try {
    const res = await fetch("/api/cam/ice", { cache: "no-store" });
    if (res.ok) return (await res.json()) as { iceServers: RTCIceServer[]; relay: boolean };
  } catch {
    // Fall through to public STUN.
  }
  return { iceServers: [{ urls: "stun:stun.l.google.com:19302" }], relay: false };
}

/** Applies remote ICE candidates, holding any that arrive before the remote description. */
export class CandidateQueue {
  private pending: RTCIceCandidateInit[] = [];
  constructor(private pc: RTCPeerConnection) {}

  async add(candidate: RTCIceCandidateInit) {
    if (this.pc.remoteDescription) await this.pc.addIceCandidate(candidate).catch(() => undefined);
    else this.pending.push(candidate);
  }

  async flush() {
    const queued = this.pending;
    this.pending = [];
    for (const candidate of queued) await this.pc.addIceCandidate(candidate).catch(() => undefined);
  }
}

export type LinkStats = {
  /** direct: device to device. relay: through the TURN server. */
  route: "direct" | "relay" | "unknown";
  localType: string;
  remoteType: string;
  protocol: string;
  rttMs: number | null;
  kbps: number | null;
  fps: number | null;
  width: number | null;
  height: number | null;
  packetsLost: number | null;
  jitterMs: number | null;
  bytes: number;
  at: number;
};

type StatEntry = Record<string, unknown> & { type: string; id: string };

/** Reads the active route and video quality. Pass the previous result to get a bitrate. */
export async function readStats(
  pc: RTCPeerConnection,
  direction: "inbound" | "outbound",
  previous: LinkStats | null
): Promise<LinkStats> {
  const report = await pc.getStats();
  const entries = new Map<string, StatEntry>();
  report.forEach((value: StatEntry) => entries.set(value.id, value));

  let pair: StatEntry | undefined;
  for (const entry of entries.values()) {
    if (entry.type === "transport" && typeof entry.selectedCandidatePairId === "string") {
      pair = entries.get(entry.selectedCandidatePairId);
    }
  }
  // Firefox has no selectedCandidatePairId: use the nominated pair that succeeded.
  pair ??= [...entries.values()].find(
    (e) => e.type === "candidate-pair" && e.state === "succeeded" && (e.nominated || e.selected)
  );

  const local = pair ? entries.get(pair.localCandidateId as string) : undefined;
  const remote = pair ? entries.get(pair.remoteCandidateId as string) : undefined;
  const localType = String(local?.candidateType ?? "");
  const remoteType = String(remote?.candidateType ?? "");

  const rtpType = direction === "inbound" ? "inbound-rtp" : "outbound-rtp";
  const rtp = [...entries.values()].find((e) => e.type === rtpType && e.kind === "video");
  const bytesKey = direction === "inbound" ? "bytesReceived" : "bytesSent";
  const bytes = Number(rtp?.[bytesKey] ?? 0);
  const at = Date.now();
  const kbps =
    previous && at > previous.at && bytes >= previous.bytes
      ? Math.round(((bytes - previous.bytes) * 8) / (at - previous.at))
      : null;

  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const rtt = num(pair?.currentRoundTripTime);
  const jitter = num(rtp?.jitter);

  return {
    route: !pair ? "unknown" : localType === "relay" || remoteType === "relay" ? "relay" : "direct",
    localType,
    remoteType,
    protocol: String(local?.protocol ?? ""),
    rttMs: rtt === null ? null : Math.round(rtt * 1000),
    kbps,
    fps: num(rtp?.framesPerSecond),
    width: num(rtp?.frameWidth),
    height: num(rtp?.frameHeight),
    packetsLost: num(rtp?.packetsLost),
    jitterMs: jitter === null ? null : Math.round(jitter * 1000),
    bytes,
    at
  };
}

export function routeLabel(stats: LinkStats | null): string {
  if (!stats || stats.route === "unknown") return "Connecting…";
  if (stats.route === "relay") return "Relayed (TURN)";
  return stats.localType === "host" && stats.remoteType === "host" ? "Direct (same network)" : "Direct (peer to peer)";
}
