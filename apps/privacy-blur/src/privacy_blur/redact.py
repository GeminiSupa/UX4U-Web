"""Hide regions of an image: strong blur, pixelate or a solid block."""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .detector import Box

STYLES = ("blur", "pixelate", "solid")
SHAPES = ("oval", "box")


@dataclass
class Settings:
    style: str = "blur"       # blur | pixelate | solid
    shape: str = "oval"       # oval | box
    strength: int = 7         # 1..10
    sensitivity: int = 6      # 1..10, see detector.sensitivity_to_threshold
    padding: int = 25         # percent added around each face


def expand(box: Box, padding_pct: int, width: int, height: int) -> tuple[int, int, int, int]:
    """Box grown by padding_pct on every side (more on top for hair), clamped to the image."""
    px = box.w * padding_pct / 100.0
    py = box.h * padding_pct / 100.0
    x0 = int(max(0, box.x - px))
    x1 = int(min(width, box.x + box.w + px))
    y0 = int(max(0, box.y - py * 1.4))
    y1 = int(min(height, box.y + box.h + py))
    return x0, y0, x1, y1


def _hidden(roi: np.ndarray, style: str, strength: int) -> np.ndarray:
    h, w = roi.shape[:2]
    strength = max(1, min(10, int(strength)))
    if style == "solid":
        return np.zeros_like(roi)
    if style == "pixelate":
        blocks = max(3, 17 - int(1.3 * strength))  # blocks across the face
        sw = max(1, round(w * blocks / max(w, h)))
        sh = max(1, round(h * blocks / max(w, h)))
        small = cv2.resize(roi, (sw, sh), interpolation=cv2.INTER_AREA)
        return cv2.resize(small, (w, h), interpolation=cv2.INTER_NEAREST)
    # Blur: shrink hard first so the result cannot be "un-blurred" back to a recognisable face.
    target = max(2, int(26 - 2.3 * strength))
    sw = max(1, round(w * target / max(w, h)))
    sh = max(1, round(h * target / max(w, h)))
    small = cv2.resize(roi, (sw, sh), interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (3, 3), 0)
    big = cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)
    k = max(3, (min(w, h) // 6) | 1)
    return cv2.GaussianBlur(big, (k, k), 0)


def redact(image: np.ndarray, boxes: list[Box], settings: Settings) -> np.ndarray:
    """Return a copy of image with every box hidden."""
    out = image.copy()
    h, w = out.shape[:2]
    for box in boxes:
        x0, y0, x1, y1 = expand(box, settings.padding, w, h)
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        roi = out[y0:y1, x0:x1]
        hidden = _hidden(roi, settings.style, settings.strength)
        if settings.shape == "box":
            out[y0:y1, x0:x1] = hidden
            continue
        rh, rw = roi.shape[:2]
        mask = np.zeros((rh, rw), np.uint8)
        cv2.ellipse(mask, (rw // 2, rh // 2), (max(1, rw // 2), max(1, rh // 2)), 0, 0, 360, 255, -1)
        if settings.style != "solid":
            feather = max(3, (min(rw, rh) // 12) | 1)
            mask = cv2.GaussianBlur(mask, (feather, feather), 0)
            # Keep the centre fully covered; only the outer edge is soft.
            mask = np.clip(mask.astype(np.float32) * 1.6, 0, 255)
        m = (mask.astype(np.float32) / 255.0)[..., None]
        if roi.ndim == 2:
            m = m[..., 0]
        out[y0:y1, x0:x1] = (roi * (1 - m) + hidden * m).astype(roi.dtype)
    return out


def draw_boxes(image: np.ndarray, boxes: list[Box], settings: Settings) -> np.ndarray:
    """Outline what will be hidden (for the preview only)."""
    out = image.copy()
    h, w = out.shape[:2]
    thick = max(2, round(max(w, h) / 500))
    for box in boxes:
        x0, y0, x1, y1 = expand(box, settings.padding, w, h)
        cv2.rectangle(out, (x0, y0), (x1, y1), (74, 240, 200), thick)
    return out
