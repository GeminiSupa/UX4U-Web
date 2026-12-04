import type { ObjectDetector } from "@mediapipe/tasks-vision";

/**
 * Person detection that runs on the camera device itself (MediaPipe + EfficientDet-Lite0).
 * The runtime (~15 MB) and model (~7 MB) are downloaded once by the browser and cached; no video leaves the device.
 * Keep WASM_VERSION equal to the installed @mediapipe/tasks-vision version.
 */
const WASM_VERSION = "1.3.0";
const WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${WASM_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";

export type PersonBox = { x: number; y: number; w: number; h: number; score: number };

export type PersonDetector = {
  delegate: "GPU" | "CPU";
  /** Returns person boxes as 0–1 fractions of the frame. */
  detect(video: HTMLVideoElement, timestampMs: number): PersonBox[];
  close(): void;
};

export async function loadPersonDetector(): Promise<PersonDetector> {
  const { FilesetResolver, ObjectDetector } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);

  let lastError: unknown = null;
  // The GPU delegate is much faster but missing on some phones and browsers; fall back to CPU.
  for (const delegate of ["GPU", "CPU"] as const) {
    try {
      const detector: ObjectDetector = await ObjectDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "VIDEO",
        scoreThreshold: 0.45,
        maxResults: 6,
        categoryAllowlist: ["person"]
      });
      return {
        delegate,
        detect(video, timestampMs) {
          const width = video.videoWidth;
          const height = video.videoHeight;
          if (!width || !height) return [];
          const result = detector.detectForVideo(video, timestampMs);
          return result.detections.flatMap((d) => {
            const box = d.boundingBox;
            if (!box) return [];
            return [
              {
                x: box.originX / width,
                y: box.originY / height,
                w: box.width / width,
                h: box.height / height,
                score: d.categories[0]?.score ?? 0
              }
            ];
          });
        },
        close() {
          detector.close();
        }
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not start person detection.");
}

/** Draws boxes on a canvas whose pixel size matches the video frame. */
export function drawPersons(canvas: HTMLCanvasElement, persons: PersonBox[], width: number, height: number) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  const line = Math.max(2, Math.round(width / 320));
  ctx.lineWidth = line;
  const fontSize = Math.max(12, Math.round(width / 50));
  ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
  ctx.textBaseline = "top";
  for (const p of persons) {
    const x = p.x * width;
    const y = p.y * height;
    ctx.strokeStyle = "#c8f04a";
    ctx.strokeRect(x, y, p.w * width, p.h * height);
    const label = `person ${Math.round(p.score * 100)}%`;
    const pad = line * 2;
    const tagHeight = fontSize + pad * 2;
    // Label sits above the box, or just inside it when the box touches the top edge.
    const top = y - tagHeight >= 0 ? y - tagHeight : y;
    ctx.fillStyle = "#c8f04a";
    ctx.fillRect(x - line / 2, top, ctx.measureText(label).width + pad * 2, tagHeight);
    ctx.fillStyle = "#05080a";
    ctx.fillText(label, x + pad, top + pad);
  }
}
