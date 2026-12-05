"""Picture-quality checks on camera frames: focus, darkness, covered lens, night mode, frozen picture.

Thresholds are first guesses from typical CCTV footage. They need calibrating on real sites:
change them here and the tests show what each one means.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .models import Finding, Status

# Frames are scaled to this width first, so the numbers mean the same for 720p and 4K cameras.
ANALYSIS_WIDTH = 640

BLUR_WARN = 60.0  # sharpness (variance of the Laplacian) below this looks soft
BLUR_FAIL = 15.0  # below this the picture is badly out of focus
NIGHT_BLUR_FACTOR = 0.5  # infrared pictures are naturally softer
DARK_BRIGHTNESS = 25.0
DARK_CONTRAST = 10.0
FLAT_CONTRAST = 6.0  # one colour across the frame: lens covered or blocked
BRIGHT_LIMIT = 235.0
NIGHT_SATURATION = 6.0  # almost no colour: the camera is in black-and-white (infrared) mode
FROZEN_PIXEL_DELTA = 12  # a pixel "changed" if it moved by more than this
FROZEN_MIN_SPAN_S = 2.0  # need samples at least this far apart to call a picture frozen


@dataclass
class FrameStats:
    sharpness: float
    brightness: float
    contrast: float
    saturation: float


def _small(frame: np.ndarray) -> np.ndarray:
    h, w = frame.shape[:2]
    if w <= ANALYSIS_WIDTH:
        return frame
    scale = ANALYSIS_WIDTH / w
    return cv2.resize(frame, (ANALYSIS_WIDTH, max(1, round(h * scale))), interpolation=cv2.INTER_AREA)


def _gray(frame: np.ndarray) -> np.ndarray:
    return frame if frame.ndim == 2 else cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)


def frame_stats(frame: np.ndarray) -> FrameStats:
    small = _small(frame)
    gray = _gray(small)
    saturation = 0.0
    if small.ndim == 3:
        saturation = float(cv2.cvtColor(small, cv2.COLOR_BGR2HSV)[:, :, 1].mean())
    return FrameStats(
        sharpness=float(cv2.Laplacian(gray, cv2.CV_64F).var()),
        brightness=float(gray.mean()),
        contrast=float(gray.std()),
        saturation=saturation,
    )


def changed_pixels(a: np.ndarray, b: np.ndarray) -> int:
    """How many pixels differ noticeably between two frames (after scaling down)."""
    ga, gb = _gray(_small(a)), _gray(_small(b))
    if ga.shape != gb.shape:
        return ga.size
    return int(np.count_nonzero(cv2.absdiff(ga, gb) > FROZEN_PIXEL_DELTA))


def median_stats(stats: list[FrameStats]) -> FrameStats:
    return FrameStats(
        sharpness=float(np.median([s.sharpness for s in stats])),
        brightness=float(np.median([s.brightness for s in stats])),
        contrast=float(np.median([s.contrast for s in stats])),
        saturation=float(np.median([s.saturation for s in stats])),
    )


def assess(frames: list[np.ndarray], span_seconds: float) -> tuple[FrameStats | None, list[Finding]]:
    """Checks sample frames taken across `span_seconds` of video."""
    if not frames:
        return None, [Finding("picture", Status.FAIL, "No picture could be read from the stream.")]

    stats = median_stats([frame_stats(f) for f in frames])
    findings: list[Finding] = []

    night = frames[0].ndim == 3 and stats.saturation < NIGHT_SATURATION
    if night:
        findings.append(
            Finding(
                "night mode",
                Status.INFO,
                "Black-and-white picture: the camera is in night (infrared) mode. "
                "If it is daytime, the day/night filter may be stuck.",
            )
        )

    if stats.brightness < DARK_BRIGHTNESS and stats.contrast < DARK_CONTRAST:
        findings.append(
            Finding(
                "dark",
                Status.FAIL,
                f"Picture is almost black (brightness {stats.brightness:.0f}/255): lens covered, "
                "no light, or infrared not working.",
            )
        )
    elif stats.contrast < FLAT_CONTRAST and stats.brightness > BRIGHT_LIMIT:
        findings.append(
            Finding(
                "exposure",
                Status.FAIL,
                f"Picture is washed out white (brightness {stats.brightness:.0f}/255): camera facing a light, "
                "or infrared reflecting off the dome or a nearby wall.",
            )
        )
    elif stats.contrast < FLAT_CONTRAST:
        findings.append(
            Finding(
                "covered",
                Status.FAIL,
                f"Picture is one flat colour (contrast {stats.contrast:.1f}): lens covered or blocked.",
            )
        )
    else:
        warn_at = BLUR_WARN * (NIGHT_BLUR_FACTOR if night else 1.0)
        fail_at = BLUR_FAIL * (NIGHT_BLUR_FACTOR if night else 1.0)
        if stats.sharpness < fail_at:
            findings.append(
                Finding("focus", Status.FAIL, f"Picture is badly out of focus (sharpness {stats.sharpness:.0f}).")
            )
        elif stats.sharpness < warn_at:
            findings.append(
                Finding(
                    "focus",
                    Status.WARN,
                    f"Picture looks soft (sharpness {stats.sharpness:.0f}): check focus, a dirty dome or the lens.",
                )
            )
        else:
            findings.append(Finding("focus", Status.PASS, f"Sharp (sharpness {stats.sharpness:.0f})."))

        if stats.brightness > BRIGHT_LIMIT:
            findings.append(
                Finding(
                    "exposure",
                    Status.WARN,
                    f"Picture is very bright (brightness {stats.brightness:.0f}/255): glare, sun or IR reflection.",
                )
            )

    if len(frames) >= 2 and span_seconds >= FROZEN_MIN_SPAN_S:
        moved = max(changed_pixels(a, b) for a, b in zip(frames, frames[1:]))
        moved = max(moved, changed_pixels(frames[0], frames[-1]))
        if moved == 0:
            findings.append(
                Finding(
                    "frozen",
                    Status.WARN,
                    f"Picture did not change at all in {span_seconds:.0f} s: frozen stream, or a very still "
                    "scene. Check the on-screen clock is moving.",
                )
            )
    return stats, findings
