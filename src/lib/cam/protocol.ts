/**
 * Home Cam proof of concept: messages the camera and viewers exchange to set up a WebRTC link.
 * The video itself never passes through these messages or the server; only connection setup does.
 */

/** Room codes avoid look-alike characters (0/O, 1/I/L) so they can be read aloud or typed. */
const ROOM_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const ROOM_LENGTH = 12;
const ROOM_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{12}$/;

/** The camera always signs its messages with this id; each viewer uses a random one. */
export const CAMERA_ID = "cam";

export type SignalMessage =
  /** Viewer asks the camera for a stream. */
  | { type: "hello"; from: string }
  /** Camera announces it is live, so viewers that were waiting say hello again. */
  | { type: "camera-online"; from: string }
  /**
   * `session` names one connection attempt. If a viewer says hello twice, the camera starts a new
   * session and both sides ignore answers and candidates that belong to the old one.
   */
  | { type: "offer"; from: string; to: string; session: string; sdp: string }
  | { type: "answer"; from: string; to: string; session: string; sdp: string }
  | { type: "ice"; from: string; to: string; session: string; candidate: RTCIceCandidateInit }
  /** Sender is leaving: the camera stopped, or a viewer disconnected. */
  | { type: "bye"; from: string };

/** Sent from camera to viewer over the WebRTC data channel. Boxes are 0–1 fractions of the frame. */
export type DetectionMessage = {
  type: "detections";
  persons: { x: number; y: number; w: number; h: number; score: number }[];
  fps: number;
};

export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_LENGTH));
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join("");
}

export function normalizeRoomCode(value: string): string | null {
  const code = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return ROOM_PATTERN.test(code) ? code : null;
}

export function isSignalMessage(value: unknown): value is SignalMessage {
  if (!value || typeof value !== "object") return false;
  const msg = value as Record<string, unknown>;
  if (typeof msg.from !== "string" || msg.from.length > 64) return false;
  switch (msg.type) {
    case "hello":
    case "camera-online":
    case "bye":
      return true;
    case "offer":
    case "answer":
      return (
        typeof msg.to === "string" &&
        typeof msg.session === "string" &&
        typeof msg.sdp === "string" &&
        msg.sdp.length < 20_000
      );
    case "ice":
      return (
        typeof msg.to === "string" &&
        typeof msg.session === "string" &&
        !!msg.candidate &&
        typeof msg.candidate === "object"
      );
    default:
      return false;
  }
}
