"""Opens a camera stream (RTSP, or a video file for testing) and measures what actually arrives."""

from __future__ import annotations

import os
import time
from dataclasses import dataclass, field

# RTSP over TCP is far more reliable through switches and Wi-Fi bridges than the UDP default.
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")

import cv2  # noqa: E402
import numpy as np  # noqa: E402

OPEN_TIMEOUT_MS = 8000
READ_TIMEOUT_MS = 5000
MAX_FRAMES = 600


@dataclass
class StreamProbe:
    opened: bool
    error: str | None = None
    seconds_to_video: float | None = None
    width: int | None = None
    height: int | None = None
    fps_measured: float | None = None
    frames_read: int = 0
    span_seconds: float = 0.0
    samples: list[np.ndarray] = field(default_factory=list, repr=False)


def probe_stream(url: str, seconds: float = 4.0, samples: int = 5) -> StreamProbe:
    """Reads about `seconds` of video and keeps `samples` frames spread across it."""
    params: list[int] = []
    if hasattr(cv2, "CAP_PROP_OPEN_TIMEOUT_MSEC"):
        params = [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, OPEN_TIMEOUT_MS, cv2.CAP_PROP_READ_TIMEOUT_MSEC, READ_TIMEOUT_MS]

    started = time.monotonic()
    cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG, params)
    try:
        if not cap.isOpened():
            return StreamProbe(
                opened=False,
                error="Could not open the video stream: camera offline, wrong address or wrong password.",
            )

        ok, frame = cap.read()
        if not ok or frame is None:
            return StreamProbe(opened=False, error="The stream opened but no picture arrived.")
        first_at = time.monotonic()
        probe = StreamProbe(
            opened=True,
            seconds_to_video=round(first_at - started, 2),
            height=int(frame.shape[0]),
            width=int(frame.shape[1]),
        )

        # Time comes from the stream's own timestamps where available, so a video file (read
        # instantly) and a live camera (read in real time) are measured the same way.
        first_pos = cap.get(cv2.CAP_PROP_POS_MSEC)
        interval = seconds / max(1, samples - 1)
        probe.samples.append(frame)
        next_sample = interval
        frames = 1
        elapsed = 0.0
        while frames < MAX_FRAMES:
            ok, frame = cap.read()
            if not ok or frame is None:
                break
            frames += 1
            pos = cap.get(cv2.CAP_PROP_POS_MSEC)
            stream_elapsed = (pos - first_pos) / 1000.0 if pos > first_pos else 0.0
            wall_elapsed = time.monotonic() - first_at
            elapsed = stream_elapsed if stream_elapsed > 0 else wall_elapsed
            if elapsed >= next_sample and len(probe.samples) < samples:
                probe.samples.append(frame)
                next_sample += interval
            if elapsed >= seconds or wall_elapsed > seconds + 10:
                break

        probe.frames_read = frames
        probe.span_seconds = round(elapsed, 2)
        if frames > 1 and elapsed > 0:
            probe.fps_measured = round((frames - 1) / elapsed, 1)
        return probe
    finally:
        cap.release()


def save_snapshot(frame: np.ndarray, path: str) -> str:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    # imencode + write, because cv2.imwrite fails on Windows paths with non-ASCII characters.
    ok, data = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 88])
    if not ok:
        raise OSError("Could not encode the snapshot.")
    with open(path, "wb") as fh:
        fh.write(data.tobytes())
    return path
