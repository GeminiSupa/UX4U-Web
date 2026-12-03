"""Face detection with OpenCV's YuNet model (MIT licence, runs on the CPU, no internet needed)."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass

import cv2
import numpy as np

MODEL_FILE = "face_detection_yunet_2023mar.onnx"

try:  # hide OpenCV's harmless backend notices from users
    cv2.utils.logging.setLogLevel(cv2.utils.logging.LOG_LEVEL_ERROR)
except AttributeError:
    pass


def resource_path(*parts: str) -> str:
    """Path to a bundled file, both from source and inside a PyInstaller build."""
    base = getattr(sys, "_MEIPASS", None)
    if base is None:
        base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    return os.path.join(base, *parts)


@dataclass(frozen=True)
class Box:
    x: int
    y: int
    w: int
    h: int
    score: float = 1.0


def sensitivity_to_threshold(sensitivity: int) -> float:
    """Sensitivity 1 (only clear faces) .. 10 (catch everything, more false alarms)."""
    sensitivity = max(1, min(10, int(sensitivity)))
    return round(0.96 - 0.06 * sensitivity, 2)


class FaceDetector:
    def __init__(self, model_path: str | None = None, max_side: int = 1600):
        self.model_path = model_path or resource_path("models", MODEL_FILE)
        if not os.path.exists(self.model_path):
            raise FileNotFoundError(f"Face model not found: {self.model_path}")
        self.max_side = max_side
        # Keep the lowest threshold here and filter by score afterwards, so the
        # sensitivity slider never needs the model to run again.
        self._net = cv2.FaceDetectorYN.create(self.model_path, "", (320, 320), 0.3, 0.3, 5000)

    def detect(self, image: np.ndarray, threshold: float = 0.6) -> list[Box]:
        return [b for b in self.detect_all(image) if b.score >= threshold]

    def detect_all(self, image: np.ndarray) -> list[Box]:
        """Every candidate face with score >= 0.3, in full-image pixel coordinates."""
        h, w = image.shape[:2]
        if h < 10 or w < 10:
            return []
        scale = min(1.0, self.max_side / max(h, w))
        work = image if scale == 1.0 else cv2.resize(image, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA)
        if work.ndim == 2:
            work = cv2.cvtColor(work, cv2.COLOR_GRAY2BGR)
        elif work.shape[2] == 4:
            work = cv2.cvtColor(work, cv2.COLOR_BGRA2BGR)
        wh, ww = work.shape[:2]
        self._net.setInputSize((ww, wh))
        _, faces = self._net.detect(work)
        if faces is None:
            return []
        boxes = []
        for f in faces:
            x, y, bw, bh, score = float(f[0]), float(f[1]), float(f[2]), float(f[3]), float(f[-1])
            x0, y0 = max(0, int(x / scale)), max(0, int(y / scale))
            x1, y1 = min(w, int((x + bw) / scale)), min(h, int((y + bh) / scale))
            if x1 - x0 > 1 and y1 - y0 > 1:
                boxes.append(Box(x0, y0, x1 - x0, y1 - y0, score))
        return boxes
