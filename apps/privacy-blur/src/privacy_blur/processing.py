"""Read, redact and save photos and videos. Works with any file name, including non-English ones."""

from __future__ import annotations

import os
import shutil
import tempfile
import threading
from collections import deque
from typing import Callable

import cv2
import numpy as np

from .detector import Box, FaceDetector, sensitivity_to_threshold
from .redact import Settings, redact

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
VIDEO_EXTS = {".mp4", ".mov", ".avi", ".mkv", ".m4v", ".wmv", ".webm"}
# Frames a face stays hidden after the detector last saw it, so a missed frame never shows a face.
HOLD_FRAMES = 4

Progress = Callable[[float, str], None]


class Cancelled(Exception):
    pass


def kind_of(path: str) -> str | None:
    ext = os.path.splitext(path)[1].lower()
    if ext in IMAGE_EXTS:
        return "image"
    if ext in VIDEO_EXTS:
        return "video"
    return None


def output_path(src: str, out_dir: str | None) -> str:
    folder = out_dir or os.path.dirname(src)
    stem, ext = os.path.splitext(os.path.basename(src))
    ext = ext.lower()
    if kind_of(src) == "video":
        ext = ".mp4"
    elif ext in {".tif", ".tiff", ".bmp"}:
        ext = ".png"
    candidate = os.path.join(folder, f"{stem}_blurred{ext}")
    n = 2
    while os.path.exists(candidate):
        candidate = os.path.join(folder, f"{stem}_blurred_{n}{ext}")
        n += 1
    return candidate


def read_image(path: str) -> np.ndarray:
    data = np.fromfile(path, dtype=np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_COLOR)  # applies EXIF rotation
    if image is None:
        raise ValueError(f"Could not open image: {os.path.basename(path)}")
    return image


def write_image(path: str, image: np.ndarray) -> None:
    ext = os.path.splitext(path)[1].lower()
    params = [cv2.IMWRITE_JPEG_QUALITY, 95] if ext in {".jpg", ".jpeg"} else []
    ok, buf = cv2.imencode(ext, image, params)
    if not ok:
        raise ValueError(f"Could not save {ext} image")
    # A fresh encode carries no EXIF, so GPS location and camera details are removed too.
    buf.tofile(path)


def _ascii_safe(path: str) -> bool:
    try:
        path.encode("ascii")
        return True
    except UnicodeEncodeError:
        return False


class VideoReader:
    """cv2.VideoCapture that also opens paths OpenCV cannot (non-ASCII names on Windows)."""

    def __init__(self, path: str):
        self._tmp = None
        self.cap = cv2.VideoCapture(path)
        if not self.cap.isOpened() and not _ascii_safe(path):
            fd, self._tmp = tempfile.mkstemp(suffix=os.path.splitext(path)[1])
            os.close(fd)
            shutil.copyfile(path, self._tmp)
            self.cap = cv2.VideoCapture(self._tmp)
        if not self.cap.isOpened():
            self.close()
            raise ValueError(f"Could not open video: {os.path.basename(path)}")
        self.fps = self.cap.get(cv2.CAP_PROP_FPS) or 0
        if not 1 <= self.fps <= 240:
            self.fps = 25.0
        self.frames = int(self.cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        self.width = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        self.height = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    def read(self):
        ok, frame = self.cap.read()
        return frame if ok else None

    def frame_at(self, index: int):
        self.cap.set(cv2.CAP_PROP_POS_FRAMES, max(0, index))
        return self.read()

    def close(self):
        if self.cap is not None:
            self.cap.release()
        if self._tmp and os.path.exists(self._tmp):
            os.remove(self._tmp)
            self._tmp = None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def process_image(src: str, dst: str, detector: FaceDetector, settings: Settings) -> int:
    image = read_image(src)
    boxes = detector.detect(image, sensitivity_to_threshold(settings.sensitivity))
    write_image(dst, redact(image, boxes, settings))
    return len(boxes)


def process_video(
    src: str,
    dst: str,
    detector: FaceDetector,
    settings: Settings,
    progress: Progress | None = None,
    cancel: threading.Event | None = None,
) -> int:
    """Redact every frame. Returns the number of frames that had at least one face.

    The new video has no sound track (version 1 limitation).
    """
    threshold = sensitivity_to_threshold(settings.sensitivity)
    fd, tmp_out = tempfile.mkstemp(suffix=".mp4")
    os.close(fd)
    writer = None
    frames_with_faces = 0
    try:
        with VideoReader(src) as reader:
            writer = cv2.VideoWriter(tmp_out, cv2.VideoWriter_fourcc(*"mp4v"), reader.fps, (reader.width, reader.height))
            if not writer.isOpened():
                raise ValueError("Could not create the output video")
            recent: deque[list[Box]] = deque(maxlen=HOLD_FRAMES)
            index = 0
            while True:
                if cancel is not None and cancel.is_set():
                    raise Cancelled()
                frame = reader.read()
                if frame is None:
                    break
                found = detector.detect(frame, threshold)
                recent.append(found)
                if found:
                    frames_with_faces += 1
                boxes = [b for group in recent for b in group]
                writer.write(redact(frame, boxes, settings))
                index += 1
                if progress is not None and index % 5 == 0:
                    total = reader.frames or index
                    progress(min(1.0, index / total), f"frame {index:,} of {total:,}")
            if index == 0:
                raise ValueError(f"No frames could be read from {os.path.basename(src)}")
        writer.release()
        writer = None
        shutil.move(tmp_out, dst)
        return frames_with_faces
    finally:
        if writer is not None:
            writer.release()
        if os.path.exists(tmp_out):
            os.remove(tmp_out)


def process_file(
    src: str,
    out_dir: str | None,
    detector: FaceDetector,
    settings: Settings,
    progress: Progress | None = None,
    cancel: threading.Event | None = None,
) -> tuple[str, str]:
    """Process one file. Returns (output path, short human summary)."""
    dst = output_path(src, out_dir)
    kind = kind_of(src)
    if kind == "image":
        n = process_image(src, dst, detector, settings)
        return dst, f"{n} face{'s' if n != 1 else ''} hidden"
    if kind == "video":
        n = process_video(src, dst, detector, settings, progress, cancel)
        return dst, f"faces hidden in {n:,} frames"
    raise ValueError(f"Unsupported file type: {os.path.basename(src)}")
