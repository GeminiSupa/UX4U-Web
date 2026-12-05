"""Full checks against fake recorders on localhost, with video files standing in for cameras."""

import json
import socket
from datetime import datetime

import pytest

import samples
from conftest import FakeRecorder, write_video
from sitecheck import __main__ as cli
from sitecheck import checker
from sitecheck.dahua import DahuaRecorder
from sitecheck.discovery import port_scan
from sitecheck.hikvision import HikvisionRecorder
from sitecheck.models import Status
from sitecheck.report import format_site, to_json

PASSWORD = "Str0ng-Pass9"


def hik_pages():
    local = datetime.now().astimezone().isoformat(timespec="seconds")
    return {
        "/ISAPI/System/deviceInfo": samples.HIK_DEVICE_INFO,
        "/ISAPI/System/time": samples.HIK_TIME.format(local=local),
        "/ISAPI/ContentMgmt/Storage": samples.HIK_STORAGE,
        "/ISAPI/ContentMgmt/InputProxy/channels": samples.HIK_PROXY_CHANNELS,
        "/ISAPI/ContentMgmt/InputProxy/channels/status": samples.HIK_PROXY_STATUS,
        "/ISAPI/Streaming/channels": samples.HIK_STREAMING,
        "/ISAPI/ContentMgmt/record/tracks": samples.HIK_TRACKS,
    }


@pytest.fixture
def videos(tmp_path):
    return {
        "good": write_video(tmp_path / "good.avi"),
        "blurry": write_video(tmp_path / "blurry.avi", blur=True),
        "dark": write_video(tmp_path / "dark.avi", dark=True),
    }


@pytest.fixture
def hik():
    server = FakeRecorder(hik_pages(), password=PASSWORD)
    yield server
    server.close()


def test_hikvision_site_check(hik, fake_rtsp, videos, tmp_path, monkeypatch):
    # Channel 1 is a good camera; channel 2 is the one the NVR reports offline.
    streams = {"101": videos["good"], "201": str(tmp_path / "offline.avi")}
    monkeypatch.setattr(HikvisionRecorder, "rtsp_url", lambda self, ch: streams[ch.stream_id])

    report = checker.run_check(
        "127.0.0.1", "admin", PASSWORD, http_port=hik.port, rtsp_port=fake_rtsp.port,
        seconds=3, snapshot_dir=str(tmp_path / "snaps"),
    )

    assert report.recorder.brand == "Hikvision"
    assert report.recorder.model == "DS-7604NI-K1"
    checks = {f.check: f.status for f in report.findings}
    assert checks["clock"] == Status.PASS
    assert checks["disk"] == Status.PASS
    assert checks["password"] == Status.PASS
    assert checks["firmware"] == Status.WARN  # 2019 build
    assert checks["open video"] == Status.PASS  # fake RTSP answers 401
    assert report.retention_days == pytest.approx(45.2, abs=0.1)  # channel 2 isn't recording

    cam1, cam2 = report.cameras
    assert cam1.online and (cam1.width, cam1.height) == (640, 360)
    assert {f.check: f.status for f in cam1.findings}["recording"] == Status.PASS
    assert cam1.snapshot and cam1.snapshot.endswith("ch01_Front_door.jpg")
    assert cam1.configured.camera_ip == "192.168.254.2"
    assert not cam2.online
    assert "offline" in cam2.findings[0].detail
    assert report.worst == Status.FAIL

    text = format_site(report)
    assert "Front door" in text and "[FAIL]" in text
    data = json.loads(to_json(report))
    assert data["result"] == "fail"
    assert PASSWORD not in to_json(report)


def test_wrong_password_is_tried_once(hik, fake_rtsp):
    report = checker.run_check("127.0.0.1", "admin", "wrong", http_port=hik.port, rtsp_port=fake_rtsp.port)
    assert hik.failed_logins == 1
    assert report.recorder is None
    assert report.findings[0].check == "login"
    assert "one try" in report.findings[0].detail


def test_dahua_site_check(fake_rtsp, videos, monkeypatch):
    pages = {k: v.format(local=datetime.now().strftime("%Y-%m-%d %H:%M:%S")) for k, v in samples.DAHUA_PAGES.items()}
    server = FakeRecorder(pages, password=PASSWORD)
    try:
        streams = {"1:0": videos["blurry"], "2:0": videos["dark"]}
        monkeypatch.setattr(DahuaRecorder, "rtsp_url", lambda self, ch: streams[ch.stream_id])
        report = checker.run_check(
            "127.0.0.1", "admin", PASSWORD, http_port=server.port, rtsp_port=fake_rtsp.port, seconds=3
        )
    finally:
        server.close()

    assert report.recorder.brand == "Dahua"
    assert report.recorder.serial == "6G0123PAZ12345"
    gate, parking = report.cameras
    assert gate.name == "Gate" and parking.name == "Parking"
    gate_checks = {f.check: f.status for f in gate.findings}
    parking_checks = {f.check: f.status for f in parking.findings}
    assert gate_checks["focus"] in (Status.WARN, Status.FAIL)
    assert parking_checks["dark"] == Status.FAIL
    assert parking_checks["recording"] == Status.FAIL  # RecordMode 2 = off


def test_unknown_device_is_reported(fake_rtsp):
    server = FakeRecorder({}, password=PASSWORD)
    try:
        report = checker.run_check("127.0.0.1", "admin", PASSWORD, http_port=server.port, rtsp_port=fake_rtsp.port)
    finally:
        server.close()
    assert report.findings[0].check == "recorder"
    assert server.failed_logins == 0


def test_nothing_listening_is_reported():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        free_port = s.getsockname()[1]
    report = checker.run_check("127.0.0.1", "admin", PASSWORD, http_port=free_port)
    assert report.recorder is None
    assert report.worst == Status.FAIL


def test_stream_command(videos, capsys, tmp_path):
    snap = tmp_path / "snap.jpg"
    code = cli.main(["stream", videos["good"], "--seconds", "3", "--snapshot", str(snap)])
    out = capsys.readouterr().out
    assert code == 0
    assert "640x360" in out
    assert snap.exists()


def test_check_command_writes_json(hik, fake_rtsp, videos, tmp_path, monkeypatch):
    monkeypatch.setattr(HikvisionRecorder, "rtsp_url", lambda self, ch: videos["good"])
    out_file = tmp_path / "site.json"
    code = cli.main([
        "check", "127.0.0.1", "--password", PASSWORD, "--http-port", str(hik.port),
        "--rtsp-port", str(fake_rtsp.port), "--seconds", "2", "--channels", "1", "--json", str(out_file),
    ])
    data = json.loads(out_file.read_text(encoding="utf-8"))
    assert [c["channel"] for c in data["cameras"]] == [1]
    assert code == 1  # firmware warning, nothing failing


def test_port_scan_finds_a_listening_port():
    import ipaddress

    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen()
        port = s.getsockname()[1]
        found = port_scan(ipaddress.ip_network("127.0.0.1/32"), {port: "test"}, timeout=0.5)
    assert found == {"127.0.0.1": {port: "test"}}


def test_port_scan_refuses_huge_ranges():
    import ipaddress

    with pytest.raises(ValueError):
        port_scan(ipaddress.ip_network("10.0.0.0/16"))
