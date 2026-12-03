import os
import sys

import cv2
import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from privacy_blur.detector import Box, FaceDetector, sensitivity_to_threshold  # noqa: E402
from privacy_blur.processing import output_path, process_file, read_image, write_image  # noqa: E402
from privacy_blur.redact import Settings, expand, redact  # noqa: E402


def noisy(h=240, w=320, seed=1):
    return np.random.default_rng(seed).integers(0, 256, (h, w, 3), dtype=np.uint8)


def test_threshold_range():
    assert sensitivity_to_threshold(1) == 0.9
    assert sensitivity_to_threshold(6) == 0.6
    assert sensitivity_to_threshold(10) == 0.36
    assert sensitivity_to_threshold(99) == 0.36


def test_expand_is_clamped():
    assert expand(Box(0, 0, 50, 50), 50, 60, 60) == (0, 0, 60, 60)


@pytest.mark.parametrize("style", ["blur", "pixelate", "solid"])
@pytest.mark.parametrize("shape", ["oval", "box"])
def test_redact_changes_only_the_face_area(style, shape):
    image = noisy()
    box = Box(100, 80, 60, 60)
    out = redact(image, [box], Settings(style=style, shape=shape, strength=7, padding=0))
    assert out.shape == image.shape and out.dtype == image.dtype
    # Outside the box is untouched
    assert np.array_equal(out[:70], image[:70])
    assert np.array_equal(out[:, :95], image[:, :95])
    # The centre of the face is heavily changed (detail removed)
    centre = (slice(100, 120), slice(120, 140))
    assert out[centre].std() < image[centre].std() / 2


def test_redact_with_no_boxes_is_a_copy():
    image = noisy()
    out = redact(image, [], Settings())
    assert np.array_equal(out, image) and out is not image


def test_detector_finds_nothing_in_noise():
    assert FaceDetector().detect(noisy(480, 640), 0.6) == []


def test_unicode_paths_and_output_names(tmp_path):
    src = tmp_path / "ছবি photo.png"
    write_image(str(src), noisy())
    assert read_image(str(src)).shape == (240, 320, 3)
    first = output_path(str(src), None)
    assert first.endswith("ছবি photo_blurred.png")
    open(first, "wb").close()
    assert output_path(str(src), None).endswith("_blurred_2.png")


def test_video_round_trip(tmp_path):
    src = str(tmp_path / "clip.avi")
    writer = cv2.VideoWriter(src, cv2.VideoWriter_fourcc(*"MJPG"), 10, (160, 120))
    for i in range(12):
        writer.write(noisy(120, 160, seed=i))
    writer.release()
    dst, summary = process_file(src, str(tmp_path), FaceDetector(), Settings())
    assert dst.endswith("clip_blurred.mp4") and os.path.exists(dst)
    cap = cv2.VideoCapture(dst)
    count = 0
    while cap.read()[0]:
        count += 1
    cap.release()
    assert count == 12
    assert "0 frames" in summary
