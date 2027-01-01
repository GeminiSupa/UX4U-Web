"use client";

import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import type { SignalConfig } from "@/lib/cam/config";
import { drawPersons, loadPersonDetector, type PersonBox, type PersonDetector } from "@/lib/cam/detector";
import { CAMERA_ID, newRoomCode, normalizeRoomCode, type DetectionMessage, type SignalMessage } from "@/lib/cam/protocol";
import { CandidateQueue, fetchIceConfig, readStats, routeLabel, type LinkStats } from "@/lib/cam/rtc";
import { openSignal, type SignalLink } from "@/lib/cam/signal";
import { CamShell, Panel, Pill, Stat, errorText, ghostButton, primaryButton } from "./ui";

type Peer = {
  session: string;
  pc: RTCPeerConnection;
  channel: RTCDataChannel;
  queue: CandidateQueue;
  stats: LinkStats | null;
};

type ViewerRow = { id: string; state: string; route: string; kbps: number | null };
type Mode = "max" | "eco" | "off";
type Facing = "environment" | "user";
type DetectState = {
  status: "idle" | "loading" | "ready" | "failed";
  delegate: string;
  fps: number;
  ms: number;
  persons: number;
  note: string;
};

const ROOM_KEY = "ux4u-homecam-room";
const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** Each viewer is a separate video encode on the phone, so keep the count low. */
const MAX_VIEWERS = 4;
/** Eco mode checks for people 5 times a second instead of every frame, to save battery and heat. */
const ECO_INTERVAL_MS = 200;
/**
 * The detection loop runs on a timer rather than requestAnimationFrame, which stops completely when the
 * tab is hidden; timers keep going (throttled) so a desktop camera still watches while minimised.
 */
const LOOP_MS = 15;
/** Detection results go to viewers at most this often. */
const SEND_INTERVAL_MS = 150;

function openCamera(facing: Facing) {
  return navigator.mediaDevices.getUserMedia({
    audio: false, // Audio stays off: recording sound has stricter consent rules.
    video: {
      facingMode: { ideal: facing },
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 24, max: 30 }
    }
  });
}

export function CameraStation({ signal }: { signal: SignalConfig }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef(new Map<string, Peer>());
  const signalRef = useRef<SignalLink | null>(null);
  const iceRef = useRef<RTCIceServer[]>([]);
  const detectorRef = useRef<PersonDetector | null>(null);
  const detectorLoading = useRef(false);
  const loopRef = useRef<number | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const modeRef = useRef<Mode>("max");
  const liveRef = useRef(false);

  const [room, setRoom] = useState<string | null>(null);
  const [qr, setQr] = useState("");
  const [viewUrl, setViewUrl] = useState("");
  const [phase, setPhase] = useState<"idle" | "starting" | "live" | "error">("idle");
  const [error, setError] = useState("");
  const [viewers, setViewers] = useState<ViewerRow[]>([]);
  const [mode, setModeState] = useState<Mode>("max");
  const [facing, setFacing] = useState<Facing>("environment");
  const [switching, setSwitching] = useState(false);
  const [video, setVideo] = useState("");
  const [relay, setRelay] = useState<boolean | null>(null);
  const [lastPerson, setLastPerson] = useState<number | null>(null);
  const [awake, setAwake] = useState(false);
  const [detect, setDetect] = useState<DetectState>({
    status: "idle",
    delegate: "",
    fps: 0,
    ms: 0,
    persons: 0,
    note: ""
  });

  // Keep a room across short reloads, then rotate its bearer code.
  useEffect(() => {
    let saved: { code?: string; createdAt?: number } = {};
    try { saved = JSON.parse(localStorage.getItem(ROOM_KEY) || "{}"); } catch { /* Old room format. */ }
    const reuse = saved.createdAt && Date.now() - saved.createdAt < ROOM_LIFETIME_MS
      ? normalizeRoomCode(saved.code || "") : null;
    const code = reuse || newRoomCode();
    localStorage.setItem(ROOM_KEY, JSON.stringify({ code, createdAt: reuse ? saved.createdAt : Date.now() }));
    setRoom(code);
  }, []);

  useEffect(() => {
    if (!room) return;
    const url = `${window.location.origin}/view?room=${room}`;
    setViewUrl(url);
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#05080a", light: "#e4efea" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [room]);

  // Release everything when the page closes.
  useEffect(() => {
    const bye = () => signalRef.current?.send({ type: "bye", from: CAMERA_ID });
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      stopAll();
      detectorRef.current?.close();
      detectorRef.current = null;
    };
    // stopAll only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The wake lock is dropped whenever the page is hidden; take it again when it comes back.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && liveRef.current) void keepAwake();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Camera-side view of each viewer's connection.
  useEffect(() => {
    if (phase !== "live") return;
    const timer = window.setInterval(async () => {
      for (const peer of peersRef.current.values()) {
        peer.stats = await readStats(peer.pc, "outbound", peer.stats).catch(() => peer.stats);
      }
      refreshViewers();
    }, 2000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function refreshViewers() {
    setViewers(
      [...peersRef.current.entries()].map(([id, peer]) => ({
        id,
        state: peer.pc.connectionState,
        route: routeLabel(peer.stats),
        kbps: peer.stats?.kbps ?? null
      }))
    );
  }

  async function keepAwake() {
    try {
      wakeRef.current = (await navigator.wakeLock?.request("screen")) ?? null;
      setAwake(Boolean(wakeRef.current));
      wakeRef.current?.addEventListener("release", () => setAwake(false));
    } catch {
      setAwake(false);
    }
  }

  function closePeer(viewerId: string, only?: RTCPeerConnection) {
    const peer = peersRef.current.get(viewerId);
    if (!peer || (only && peer.pc !== only)) return;
    peersRef.current.delete(viewerId);
    peer.channel.close();
    peer.pc.close();
    refreshViewers();
  }

  async function connectViewer(viewerId: string) {
    const stream = streamRef.current;
    const link = signalRef.current;
    if (!stream || !link) return;
    closePeer(viewerId);
    if (peersRef.current.size >= MAX_VIEWERS) return;

    const session = crypto.randomUUID();
    const pc = new RTCPeerConnection({ iceServers: iceRef.current });
    // Detection boxes are only useful when fresh, so lost ones are not resent.
    const channel = pc.createDataChannel("detections", { ordered: false, maxRetransmits: 0 });
    peersRef.current.set(viewerId, { session, pc, channel, queue: new CandidateQueue(pc), stats: null });

    for (const track of stream.getVideoTracks()) pc.addTrack(track, stream);
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        link.send({ type: "ice", from: CAMERA_ID, to: viewerId, session, candidate: event.candidate.toJSON() });
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") closePeer(viewerId, pc);
      else refreshViewers();
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    link.send({ type: "offer", from: CAMERA_ID, to: viewerId, session, sdp: offer.sdp ?? "" });
    refreshViewers();
  }

  async function onSignal(msg: SignalMessage) {
    if (msg.type === "hello") {
      await connectViewer(msg.from).catch(() => closePeer(msg.from));
      return;
    }
    if (msg.type === "bye") {
      closePeer(msg.from);
      return;
    }
    if ((msg.type === "answer" || msg.type === "ice") && msg.to === CAMERA_ID) {
      const peer = peersRef.current.get(msg.from);
      if (!peer || peer.session !== msg.session) return;
      if (msg.type === "answer") {
        if (peer.pc.signalingState !== "have-local-offer") return;
        await peer.pc.setRemoteDescription({ type: "answer", sdp: msg.sdp }).catch(() => closePeer(msg.from, peer.pc));
        await peer.queue.flush();
      } else {
        await peer.queue.add(msg.candidate);
      }
    }
  }

  async function startDetector() {
    if (detectorRef.current || detectorLoading.current) return;
    detectorLoading.current = true;
    setDetect((d) => ({ ...d, status: "loading", note: "Downloading the person model (first time only)…" }));
    try {
      const detector = await loadPersonDetector();
      detectorRef.current = detector;
      setDetect((d) => ({ ...d, status: "ready", delegate: detector.delegate, note: "" }));
    } catch (e) {
      setDetect((d) => ({ ...d, status: "failed", note: errorText(e) }));
    } finally {
      detectorLoading.current = false;
    }
  }

  function startLoop() {
    let lastVideoTime = -1;
    let lastRun = 0;
    let lastSend = 0;
    let windowStart = performance.now();
    let frames = 0;
    let inferTotal = 0;
    let persons: PersonBox[] = [];
    let cleared = true;
    let warmedUp = false;

    const broadcast = (message: DetectionMessage) => {
      const text = JSON.stringify(message);
      for (const peer of peersRef.current.values()) {
        if (peer.channel.readyState === "open") peer.channel.send(text);
      }
    };

    const tick = () => {
      loopRef.current = window.setTimeout(tick, LOOP_MS);
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const detector = detectorRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const now = performance.now();

      if (!detector || modeRef.current === "off") {
        // Start the speed window afresh once detection (re)starts, so loading time isn't counted.
        windowStart = now;
        frames = 0;
        inferTotal = 0;
        if (!cleared) {
          canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
          broadcast({ type: "detections", persons: [], fps: 0 });
          setDetect((d) => ({ ...d, fps: 0, ms: 0, persons: 0 }));
          cleared = true;
        }
        return;
      }
      if (modeRef.current === "eco" && now - lastRun < ECO_INTERVAL_MS) return;
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      lastRun = now;

      const t0 = performance.now();
      try {
        persons = detector.detect(video, now);
      } catch {
        return;
      }
      cleared = false;
      if (!warmedUp) {
        // The first check compiles GPU shaders and can take seconds; leave it out of the speed figures.
        warmedUp = true;
        windowStart = performance.now();
      } else {
        inferTotal += performance.now() - t0;
        frames += 1;
      }
      drawPersons(canvas, persons, video.videoWidth, video.videoHeight);

      const elapsed = now - windowStart;
      const fps = elapsed > 0 ? (frames * 1000) / elapsed : 0;
      if (now - lastSend >= SEND_INTERVAL_MS) {
        lastSend = now;
        broadcast({ type: "detections", persons, fps: Math.round(fps * 10) / 10 });
      }
      if (elapsed >= 1000 && frames > 0) {
        // Read the counters now: React runs the updater later, after they are reset below.
        const found = persons.length;
        const ms = Math.max(1, Math.round(inferTotal / frames));
        const rounded = Math.round(fps * 10) / 10;
        setDetect((d) => ({ ...d, fps: rounded, ms, persons: found }));
        if (found) setLastPerson(Date.now());
        windowStart = now;
        frames = 0;
        inferTotal = 0;
      }
    };
    loopRef.current = window.setTimeout(tick, 0);
  }

  function describeTrack(stream: MediaStream) {
    const settings = stream.getVideoTracks()[0]?.getSettings();
    if (!settings?.width) return setVideo("");
    setVideo(`${settings.width}×${settings.height} @ ${Math.round(settings.frameRate ?? 0)} fps`);
  }

  async function start() {
    if (!room) return;
    setPhase("starting");
    setError("");
    try {
      if (signal.kind === "none") {
        throw new Error("Live view isn't set up on this server yet: SUPABASE_URL and SUPABASE_ANON_KEY are missing.");
      }
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("This page can only open the camera over HTTPS in a current Chrome, Safari, Edge or Firefox.");
      }
      const stream = await openCamera(facing);
      streamRef.current = stream;
      describeTrack(stream);
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => undefined);
      }

      const ice = await fetchIceConfig();
      iceRef.current = ice.iceServers;
      setRelay(ice.relay);

      signalRef.current = await openSignal(signal, room, CAMERA_ID, (msg) => void onSignal(msg));
      signalRef.current.send({ type: "camera-online", from: CAMERA_ID });

      liveRef.current = true;
      setPhase("live");
      void keepAwake();
      startLoop();
      void startDetector();
    } catch (e) {
      stopAll();
      setError(errorText(e));
      setPhase("error");
    }
  }

  function stopAll() {
    liveRef.current = false;
    signalRef.current?.send({ type: "bye", from: CAMERA_ID });
    signalRef.current?.close();
    signalRef.current = null;
    for (const id of [...peersRef.current.keys()]) closePeer(id);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (loopRef.current !== null) window.clearTimeout(loopRef.current);
    loopRef.current = null;
    void wakeRef.current?.release().catch(() => undefined);
    wakeRef.current = null;
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function stop() {
    stopAll();
    setPhase("idle");
    setViewers([]);
    setDetect((d) => ({ ...d, fps: 0, ms: 0, persons: 0 }));
  }

  async function switchCamera() {
    const next: Facing = facing === "environment" ? "user" : "environment";
    setSwitching(true);
    // Many phones can't open two cameras at once, so close the current one first.
    streamRef.current?.getTracks().forEach((t) => t.stop());
    let stream: MediaStream;
    let used = next;
    try {
      stream = await openCamera(next);
    } catch {
      used = facing;
      stream = await openCamera(facing).catch(() => new MediaStream());
    }
    streamRef.current = stream;
    describeTrack(stream);
    const track = stream.getVideoTracks()[0] ?? null;
    for (const peer of peersRef.current.values()) {
      const sender = peer.pc.getSenders().find((s) => s.track?.kind === "video" || s.track === null);
      await sender?.replaceTrack(track).catch(() => undefined);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => undefined);
    }
    setFacing(used);
    setSwitching(false);
  }

  function setMode(next: Mode) {
    modeRef.current = next;
    setModeState(next);
  }

  function newCode() {
    const code = newRoomCode();
    localStorage.setItem(ROOM_KEY, JSON.stringify({ code, createdAt: Date.now() }));
    setRoom(code);
  }

  const live = phase === "live";
  const watching = viewers.filter((v) => v.state === "connected").length;

  return (
    <CamShell title="Camera">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="relative aspect-video overflow-hidden rounded-card border border-line bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            className={`absolute inset-0 h-full w-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`}
          />
          <canvas
            ref={canvasRef}
            className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`}
          />

          {live ? (
            <div className="absolute left-3 top-3 flex flex-wrap gap-2">
              <Pill tone="live">LIVE</Pill>
              {detect.persons ? <Pill tone="warn">Person in view</Pill> : null}
            </div>
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-black/70 p-6 text-center">
              <div className="max-w-sm">
                <p className="display text-xl">Turn this device into a camera</p>
                <p className="mt-2 text-sm text-ink/70">
                  Video goes straight to the people you share the code with. Person detection runs on this device.
                </p>
                {error ? <p className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p> : null}
                <button type="button" className={`${primaryButton} mt-4`} onClick={start} disabled={!room || phase === "starting"}>
                  {phase === "starting" ? "Starting…" : "Start camera"}
                </button>
              </div>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <Panel title="Watch from another device">
            <div className="flex items-start gap-4">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="QR code that opens the viewer for this camera" className="h-32 w-32 rounded-lg" />
              ) : (
                <div className="h-32 w-32 rounded-lg bg-white/60" />
              )}
              <div className="min-w-0 space-y-2">
                <p className="text-xs text-ink/60">Camera code</p>
                <p className="font-mono text-2xl tracking-[0.15em] text-lime">{room ?? "········"}</p>
                <p className="text-xs text-ink/60">Scan the QR code, or open <span className="font-mono">/view</span> and type the code.</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {viewUrl ? <CopyButton value={viewUrl} label="Copy viewer link" /> : null}
              <button type="button" className={ghostButton} onClick={newCode} disabled={live} title="Old links stop working">
                New code
              </button>
            </div>
          </Panel>

          <Panel title="Person detection">
            <dl className="grid grid-cols-2 gap-3">
              <Stat label="Detection speed" value={detect.status === "ready" ? `${detect.fps} fps` : "—"} hint="Frames checked for people each second" />
              <Stat label="Time per check" value={detect.status === "ready" && detect.ms ? `${detect.ms} ms` : "—"} />
              <Stat label="Engine" value={detect.delegate || (detect.status === "loading" ? "Loading…" : "—")} />
              <Stat label="People in view" value={live && detect.status === "ready" ? detect.persons : "—"} />
            </dl>
            {detect.note ? <p className="mt-3 text-xs text-ink/60">{detect.note}</p> : null}
            {lastPerson ? (
              <p className="mt-2 text-xs text-ink/60">Last person seen {new Date(lastPerson).toLocaleTimeString()}</p>
            ) : null}
            <div className="mt-3 inline-flex rounded-full border border-line p-1" role="group" aria-label="Detection mode">
              {(
                [
                  ["max", "Max"],
                  ["eco", "Eco 5 fps"],
                  ["off", "Off"]
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={`rounded-full px-3 py-1 text-xs ${mode === value ? "bg-cyan text-[#05080a]" : "text-ink/70"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="Stream">
            <dl className="grid grid-cols-2 gap-3">
              <Stat label="Video" value={video || "—"} />
              <Stat label="Watching" value={live ? `${watching} of ${MAX_VIEWERS}` : "—"} />
              <Stat
                label="TURN relay"
                value={relay === null ? "—" : relay ? "Ready" : "Not set"}
                hint="Without a relay, some 4G and office networks can't connect"
              />
              <Stat label="Screen lock" value={live ? (awake ? "Kept awake" : "May sleep") : "—"} />
            </dl>
            {viewers.length ? (
              <ul className="mt-3 space-y-1 text-xs">
                {viewers.map((v) => (
                  <li key={v.id} className="flex justify-between gap-2 font-mono text-ink/70">
                    <span>viewer {v.id.slice(0, 4)}</span>
                    <span>
                      {v.state === "connected" ? v.route : v.state}
                      {v.kbps ? ` · ${v.kbps} kbps` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {live ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={ghostButton} onClick={switchCamera} disabled={switching}>
                  {switching ? "Switching…" : "Switch camera"}
                </button>
                <button type="button" className={ghostButton} onClick={stop}>
                  Stop camera
                </button>
              </div>
            ) : null}
          </Panel>
        </aside>
      </div>

      <p className="mt-6 max-w-3xl text-xs leading-relaxed text-ink/50">
        Keep this page open with the screen on and the phone plugged in. On iPhone the camera stops if the screen locks
        or you switch apps. Sound is not captured. Anyone with the camera code can watch, so share it only with people
        you trust; sign-in and private households come in the MVP.
      </p>
    </CamShell>
  );
}
