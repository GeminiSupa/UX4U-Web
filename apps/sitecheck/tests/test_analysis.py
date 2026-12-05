import cv2
import numpy as np

from conftest import textured, write_video
from sitecheck import analysis
from sitecheck.models import Status
from sitecheck.streamcheck import probe_stream


def statuses(findings):
    return {f.check: f.status for f in findings}


def test_sharp_scene_passes_focus():
    _, findings = analysis.assess([textured()], 0)
    assert statuses(findings)["focus"] == Status.PASS


def test_blurred_scene_fails_or_warns_focus():
    blurred = cv2.GaussianBlur(textured(), (0, 0), 9)
    _, findings = analysis.assess([blurred], 0)
    assert statuses(findings)["focus"] in (Status.WARN, Status.FAIL)


def test_black_picture_is_dark():
    _, findings = analysis.assess([np.full((360, 640, 3), 5, np.uint8)], 0)
    assert statuses(findings)["dark"] == Status.FAIL
    assert "focus" not in statuses(findings)


def test_flat_grey_picture_is_covered():
    _, findings = analysis.assess([np.full((360, 640, 3), 128, np.uint8)], 0)
    assert statuses(findings)["covered"] == Status.FAIL


def test_black_and_white_picture_is_night_mode():
    gray = cv2.cvtColor(cv2.cvtColor(textured(), cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
    _, findings = analysis.assess([gray], 0)
    assert statuses(findings)["night mode"] == Status.INFO


def test_bright_but_detailed_picture_warns():
    bright = np.clip(textured().astype(int) // 5 + 215, 0, 255).astype(np.uint8)
    _, findings = analysis.assess([bright], 0)
    assert statuses(findings)["exposure"] == Status.WARN


def test_washed_out_white_picture_is_glare_not_covered():
    washed = np.clip(textured().astype(int) // 8 + 240, 0, 255).astype(np.uint8)
    _, findings = analysis.assess([washed], 0)
    assert statuses(findings)["exposure"] == Status.FAIL
    assert "covered" not in statuses(findings)


def test_identical_frames_over_time_are_frozen():
    frame = textured()
    _, findings = analysis.assess([frame, frame.copy(), frame.copy()], span_seconds=4)
    assert statuses(findings)["frozen"] == Status.WARN


def test_identical_frames_too_close_together_are_not_judged():
    frame = textured()
    _, findings = analysis.assess([frame, frame.copy()], span_seconds=0.5)
    assert "frozen" not in statuses(findings)


def test_clock_change_alone_is_not_frozen():
    a = textured()
    b = a.copy()
    cv2.putText(b, "0001", (20, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (255, 255, 255), 2)
    _, findings = analysis.assess([a, b], span_seconds=4)
    assert "frozen" not in statuses(findings)


def test_resolution_does_not_change_the_sharpness_scale():
    small = textured(360, 640)
    big = cv2.resize(small, (2560, 1440), interpolation=cv2.INTER_NEAREST)
    s_small = analysis.frame_stats(small).sharpness
    s_big = analysis.frame_stats(big).sharpness
    assert abs(s_small - s_big) / s_small < 0.25


def test_probe_reads_a_video_file(tmp_path):
    path = write_video(tmp_path / "cam.avi", seconds=5, fps=25)
    probe = probe_stream(path, seconds=4, samples=5)
    assert probe.opened
    assert (probe.width, probe.height) == (640, 360)
    assert 20 <= probe.fps_measured <= 30
    assert len(probe.samples) == 5
    assert probe.span_seconds >= 3.9


def test_probe_reports_a_missing_stream(tmp_path):
    probe = probe_stream(str(tmp_path / "missing.avi"), seconds=1)
    assert not probe.opened
    assert probe.error
