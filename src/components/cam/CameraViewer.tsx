"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SignalConfig } from "@/lib/cam/config";
import { drawPersons, type PersonBox } from "@/lib/cam/detector";
import { CAMERA_ID, normalizeRoomCode, type DetectionMessage, type SignalMessage } from "@/lib/cam/protocol";
import { CandidateQueue, fetchIceConfig, readStats, routeLabel, type LinkStats } from "@/lib/cam/rtc";
import { openSignal, type SignalLink } from "@/lib/cam/signal";
import { CamShell, Panel, Pill, Stat, errorText, ghostButton, primaryButton } from "./ui";

type Phase = "idle" | "waiting" | "connecting" | "live" | "lost" | "error";

/** Ask the camera again this often until it answers (it may not be switched on yet). */
const HELLO_RETRY_MS = 4000;
/** Boxes older than this are cleared, e.g. when the data channel drops. */
const STALE_BOXES_MS = 1500;

export function CameraViewer({ signal, initialRoom }: { signal: SignalConfig; initialRoom: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const queueRef = useRef<CandidateQueue | null>(null);
  const sessionRef = useRef("");
  const signalRef = useRef<SignalLink | null>(null);
  const iceRef = useRef<RTCIceServer[]>([]);
  const helloTimer = useRef<number | null>(null);
  const selfId = useRef("");
  const personsAt = useRef(0);

  const [code, setCode] = useState(initialRoom);
  const [room, setRoom] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [stats, setStats] = useState<LinkStats | null>(null);
  const [persons, setPersons] = useState<PersonBox[]>([]);
  const [cameraFps, setCameraFps] = useState<number | null>(null);
  const [lastPerson, setLastPerson] = useState<number | null>(null);
  const [connectMs, setConnectMs] = useState<number | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    // Connect straight away when the link already carries a valid code.
    if (normalizeRoomCode(initialRoom)) void connect(initialRoom);
    const bye = () => signalRef.current?.send({ type: "bye", from: selfId.current });
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      teardown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Link quality, once a second.
  useEffect(() => {
    if (phase !== "live") return;
    let previous: LinkStats | null = null;
    const timer = window.setInterval(async () => {
      const pc = pcRef.current;
      if (!pc) return;
      previous = await readStats(pc, "inbound", previous).catch(() => previous);
      setStats(previous);
      if (Date.now() - personsAt.current > STALE_BOXES_MS) setPersons([]);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Draw the camera's detection boxes over the video.
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;
    drawPersons(canvas, persons, video.videoWidth, video.videoHeight);
  }, [persons]);

  function clearHello() {
    if (helloTimer.current !== null) window.clearInterval(helloTimer.current);
    helloTimer.current = null;
  }

  function sayHello() {
    signalRef.current?.send({ type: "hello", from: selfId.current });
  }

  function closePeer() {
    pcRef.current?.close();
    pcRef.current = null;
    queueRef.current = null;
    sessionRef.current = "";
  }

  function teardown() {
    clearHello();
    signalRef.current?.send({ type: "bye", from: selfId.current });
    signalRef.current?.close();
    signalRef.current = null;
    closePeer();
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function waitForCamera() {
    setPhase("waiting");
    // "Time to video" measures each new attempt, including reconnects.
    startedAt.current = performance.now();
    setConnectMs(null);
    clearHello();
    sayHello();
    helloTimer.current = window.setInterval(sayHello, HELLO_RETRY_MS);
  }

  async function acceptOffer(msg: Extract<SignalMessage, { type: "offer" }>) {
    clearHello();
    closePeer();
    setPhase("connecting");
    const link = signalRef.current;
    if (!link) return;

    const pc = new RTCPeerConnection({ iceServers: iceRef.current });
    pcRef.current = pc;
    sessionRef.current = msg.session;
    queueRef.current = new CandidateQueue(pc);
    const session = msg.session;

    pc.ontrack = (event) => {
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      void video.play().catch(() => undefined);
    };
    pc.ondatachannel = (event) => {
      event.channel.onmessage = (e) => {
        try {
          const data = JSON.parse(String(e.data)) as DetectionMessage;
          if (data.type !== "detections") return;
          personsAt.current = Date.now();
          setPersons(data.persons);
          setCameraFps(data.fps);
          if (data.persons.length) setLastPerson(Date.now());
        } catch {
          // Ignore malformed messages.
        }
      };
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        link.send({ type: "ice", from: selfId.current, to: CAMERA_ID, session, candidate: event.candidate.toJSON() });
      }
    };
    pc.onconnectionstatechange = () => {
      if (pcRef.current !== pc) return;
      if (pc.connectionState === "connected") {
        setPhase("live");
        setError("");
        setConnectMs((ms) => ms ?? Math.round(performance.now() - startedAt.current));
      } else if (pc.connectionState === "failed") {
        setPhase("lost");
        setError("The connection failed. The networks may need a TURN relay, or the camera stopped. Retrying…");
        // Ask the camera for a fresh session; it answers if it is still running.
        window.setTimeout(() => {
          if (pcRef.current !== pc) return;
          closePeer();
          waitForCamera();
        }, 3000);
      } else if (pc.connectionState === "disconnected") {
        setPhase("lost");
      }
    };

    await pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
    await queueRef.current.flush();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    link.send({ type: "answer", from: selfId.current, to: CAMERA_ID, session, sdp: answer.sdp ?? "" });
  }

  async function onSignal(msg: SignalMessage) {
    if (msg.from !== CAMERA_ID) return; // Other viewers in the room.
    if (msg.type === "camera-online") {
      // The camera (re)started: ask it for a fresh stream.
      closePeer();
      waitForCamera();
    } else if (msg.type === "bye") {
      closePeer();
      setPhase("waiting");
      setError("The camera was stopped. This page reconnects when it starts again.");
      waitForCamera();
    } else if (msg.type === "offer" && msg.to === selfId.current) {
      await acceptOffer(msg).catch((e) => {
        setPhase("error");
        setError(errorText(e));
      });
    } else if (msg.type === "ice" && msg.to === selfId.current && msg.session === sessionRef.current) {
      await queueRef.current?.add(msg.candidate);
    }
  }

  async function connect(value: string) {
    const normalized = normalizeRoomCode(value);
    if (!normalized) {
      setError("Camera codes are 12 letters and numbers, as shown on the camera.");
      return;
    }
    teardown();
    setError("");
    setStats(null);
    setPersons([]);
    setConnectMs(null);
    setRoom(normalized);
    setCode(normalized);
    setPhase("waiting");
    startedAt.current = performance.now();
    selfId.current = crypto.randomUUID().slice(0, 12);
    window.history.replaceState(null, "", `/view?room=${normalized}`);
    try {
      if (signal.kind === "none") {
        throw new Error("Live view isn't set up on this server yet: SUPABASE_URL and SUPABASE_ANON_KEY are missing.");
      }
      iceRef.current = (await fetchIceConfig()).iceServers;
      signalRef.current = await openSignal(signal, normalized, selfId.current, (msg) => void onSignal(msg));
      waitForCamera();
    } catch (e) {
      setPhase("error");
      setError(errorText(e));
    }
  }

  function disconnect() {
    teardown();
    setPhase("idle");
    setRoom(null);
    setStats(null);
    setPersons([]);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void connect(code);
  }

  function fullscreen() {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.requestFullscreen?.().catch(() => undefined);
  }

  const statusPill = {
    idle: <Pill tone="idle">Not connected</Pill>,
    waiting: <Pill tone="warn">Waiting for camera…</Pill>,
    connecting: <Pill tone="warn">Connecting…</Pill>,
    live: <Pill tone="live">LIVE</Pill>,
    lost: <Pill tone="bad">Connection lost</Pill>,
    error: <Pill tone="bad">Error</Pill>
  }[phase];

  return (
    <CamShell title="Viewer">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div ref={stageRef} className="relative aspect-video overflow-hidden rounded-card border border-line bg-black">
          <video ref={videoRef} muted playsInline autoPlay className="absolute inset-0 h-full w-full object-contain" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
            {statusPill}
            {phase === "live" && persons.length ? <Pill tone="warn">Person detected</Pill> : null}
          </div>
          {phase !== "live" ? (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <p className="max-w-xs text-sm text-ink/70">
                {phase === "idle"
                  ? "Enter the code shown on the camera to watch it live."
                  : phase === "waiting"
                    ? "Waiting for the camera. Start it on the other device and keep that page open."
                    : phase === "connecting"
                      ? "Camera found. Setting up the video link…"
                      : error || "Reconnecting…"}
              </p>
            </div>
          ) : null}
          {phase === "live" ? (
            <button type="button" onClick={fullscreen} className={`${ghostButton} absolute bottom-3 right-3 px-3 py-1 text-xs`}>
              Full screen
            </button>
          ) : null}
        </div>

        <aside className="space-y-4">
          <Panel title="Camera">
            <form onSubmit={onSubmit} className="flex gap-2">
              <label className="sr-only" htmlFor="cam-code">
                Camera code
              </label>
              <input
                id="cam-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. K7MQ2XWB4HTN"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={20}
                className="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2 font-mono tracking-[0.15em] text-ink outline-none focus:border-cyan"
              />
              <button type="submit" className={primaryButton}>
                {room ? "Reconnect" : "Watch"}
              </button>
            </form>
            {error && phase !== "lost" ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
            {room ? (
              <button type="button" className={`${ghostButton} mt-3`} onClick={disconnect}>
                Disconnect
              </button>
            ) : null}
          </Panel>

          <Panel title="Connection">
            <dl className="grid grid-cols-2 gap-3">
              <Stat label="Route" value={phase === "live" ? routeLabel(stats) : "—"} hint="Direct is free; relayed video uses TURN bandwidth" />
              <Stat label="Round trip" value={stats?.rttMs != null ? `${stats.rttMs} ms` : "—"} />
              <Stat label="Bitrate" value={stats?.kbps != null ? `${stats.kbps} kbps` : "—"} />
              <Stat label="Video" value={stats?.width ? `${stats.width}×${stats.height} @ ${Math.round(stats.fps ?? 0)}` : "—"} />
              <Stat label="Lost packets" value={stats?.packetsLost ?? "—"} />
              <Stat label="Time to video" value={connectMs != null ? `${(connectMs / 1000).toFixed(1)} s` : "—"} />
            </dl>
            {stats && stats.route !== "unknown" ? (
              <p className="mt-3 font-mono text-[11px] text-ink/50">
                {stats.localType} ↔ {stats.remoteType} · {stats.protocol}
              </p>
            ) : null}
          </Panel>

          <Panel title="Person detection (on the camera)">
            <dl className="grid grid-cols-2 gap-3">
              <Stat label="People now" value={phase === "live" ? persons.length : "—"} />
              <Stat label="Camera speed" value={cameraFps ? `${cameraFps} fps` : "—"} />
            </dl>
            <p className="mt-3 text-xs text-ink/60">
              {lastPerson ? `Last person seen ${new Date(lastPerson).toLocaleTimeString()}` : "No one seen yet."}
            </p>
          </Panel>
        </aside>
      </div>
    </CamShell>
  );
}
