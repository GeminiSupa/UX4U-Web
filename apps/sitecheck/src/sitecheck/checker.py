"""Runs a full site check: recorder details, disks, clock, security, then every camera's picture."""

from __future__ import annotations

import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Protocol

from . import __version__, analysis, security
from .dahua import DahuaRecorder
from .device_http import DeviceHttp, DeviceUnreachable, LoginFailed
from .hikvision import HikvisionRecorder
from .models import CameraResult, ChannelInfo, Finding, RecorderInfo, SiteReport, Status
from .streamcheck import probe_stream, save_snapshot

CLOCK_WARN_SECONDS = 120
TIMEZONE_SUSPECT_SECONDS = 50 * 60  # off by about an hour or more: probably the wrong time zone
RETENTION_WARN_DAYS = 7
STREAM_WORKERS = 4  # cameras checked at once; recorders struggle with many parallel streams


class Recorder(Protocol):
    brand: str
    http: DeviceHttp

    def info(self) -> tuple[RecorderInfo, datetime | None]: ...
    def channels(self, main_stream: bool = True) -> list[ChannelInfo]: ...
    def rtsp_url(self, channel: ChannelInfo) -> str: ...
    def rtsp_path(self) -> str: ...


BRANDS = {"hikvision": HikvisionRecorder, "dahua": DahuaRecorder}


def hide_password(url: str) -> str:
    return re.sub(r"(rtsp://[^:/@]+:)[^@]*@", r"\1***@", url)


def pick_recorder(http: DeviceHttp, brand: str, rtsp_port: int) -> Recorder | None:
    if brand != "auto":
        return BRANDS[brand](http, rtsp_port)
    for cls in BRANDS.values():
        if cls.detect(http):
            return cls(http, rtsp_port)
    return None


def clock_finding(recorder_clock: datetime | None, now: datetime | None = None) -> tuple[Finding, float | None]:
    if recorder_clock is None:
        return Finding("clock", Status.INFO, "Recorder did not report its time."), None
    now = now or datetime.now(timezone.utc)
    if recorder_clock.tzinfo is not None:
        drift = (recorder_clock - now.astimezone(timezone.utc)).total_seconds()
    else:
        # No offset given (Dahua): compare with this laptop's local time.
        local_now = now.astimezone().replace(tzinfo=None) if now.tzinfo else now
        drift = (recorder_clock - local_now).total_seconds()
    off = abs(drift)
    if off >= TIMEZONE_SUSPECT_SECONDS:
        hours = off / 3600
        return (
            Finding(
                "clock",
                Status.FAIL,
                f"Recorder clock is {hours:.1f} h {'ahead' if drift > 0 else 'behind'}: wrong time or time zone. "
                "Footage timestamps will be wrong. Turn on NTP time sync.",
            ),
            drift,
        )
    if off > CLOCK_WARN_SECONDS:
        return (
            Finding(
                "clock",
                Status.WARN,
                f"Recorder clock is {off / 60:.0f} min {'ahead' if drift > 0 else 'behind'}. Turn on NTP time sync.",
            ),
            drift,
        )
    return Finding("clock", Status.PASS, f"Clock correct (within {off:.0f} s)."), drift


def disk_findings(info: RecorderInfo) -> list[Finding]:
    if not info.disks:
        return [Finding("disk", Status.FAIL, "No hard disk reported: the recorder cannot store footage.")]
    findings = []
    for disk in info.disks:
        status = disk.status.lower()
        if status in ("ok", "normal", "success", "running", "readwrite", "idle"):
            findings.append(Finding("disk", Status.PASS, f"{disk.name}: {disk.capacity_gb or '?'} GB, working."))
        elif status in ("unformatted", "uninitialized"):
            findings.append(Finding("disk", Status.FAIL, f"{disk.name} is not formatted: nothing is being recorded."))
        else:
            findings.append(Finding("disk", Status.FAIL, f"{disk.name} reports '{disk.status}'. Check or replace it."))
    return findings


def retention_days(info: RecorderInfo, channels: list[ChannelInfo]) -> float | None:
    """Days of footage the disks hold if every recording channel runs at its configured bitrate.
    Variable bitrate and motion-only recording usually keep more than this."""
    capacity_gb = sum(d.capacity_gb or 0 for d in info.disks)
    kbps = sum(c.bitrate_kbps or 0 for c in channels if c.recording is not False)
    if not capacity_gb or not kbps:
        return None
    bytes_per_day = kbps * 1000 / 8 * 86400
    return round(capacity_gb * 1024**3 / bytes_per_day, 1)


def check_camera(recorder: Recorder, channel: ChannelInfo, seconds: float, snapshot_path: str | None) -> CameraResult:
    url = recorder.rtsp_url(channel)
    probe = probe_stream(url, seconds=seconds)
    result = CameraResult(
        channel=channel.channel,
        name=channel.name,
        camera_ip=channel.camera_ip,
        stream=hide_password(url),
        online=probe.opened,
        seconds_to_video=probe.seconds_to_video,
        width=probe.width,
        height=probe.height,
        fps_measured=probe.fps_measured,
        configured=channel,
    )
    if not probe.opened:
        reason = "The recorder reports this camera offline." if channel.online is False else probe.error
        result.findings.append(Finding("online", Status.FAIL, reason or "No video."))
        return result

    result.findings.append(Finding("online", Status.PASS, f"Video in {probe.seconds_to_video} s."))
    _, picture = analysis.assess(probe.samples, probe.span_seconds)
    result.findings.extend(picture)

    if channel.fps and probe.fps_measured and probe.fps_measured < channel.fps * 0.6:
        result.findings.append(
            Finding(
                "frame rate",
                Status.WARN,
                f"Only {probe.fps_measured} fps arriving (set to {channel.fps:g}): network or recorder overloaded.",
            )
        )
    if channel.recording is False:
        result.findings.append(Finding("recording", Status.FAIL, "Recording is OFF for this camera."))
    elif channel.recording:
        result.findings.append(Finding("recording", Status.PASS, "Recording is on."))
    else:
        result.findings.append(Finding("recording", Status.INFO, "Recording schedule not reported."))

    if snapshot_path and probe.samples:
        result.snapshot = save_snapshot(probe.samples[-1], snapshot_path)
    return result


def snapshot_path(snapshot_dir: str | None, channel: ChannelInfo) -> str | None:
    if not snapshot_dir:
        return None
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", channel.name).strip("_") or "camera"
    return os.path.join(snapshot_dir, f"ch{channel.channel:02d}_{safe}.jpg")


def run_check(
    host: str,
    user: str,
    password: str,
    brand: str = "auto",
    http_port: int = 80,
    rtsp_port: int = 554,
    seconds: float = 4.0,
    snapshot_dir: str | None = None,
    main_stream: bool = True,
    only_channels: set[int] | None = None,
) -> SiteReport:
    report = SiteReport(
        host=host,
        checked_at=datetime.now().astimezone().isoformat(timespec="seconds"),
        tool_version=__version__,
        recorder=None,
    )
    http = DeviceHttp(host, user, password, port=http_port)

    try:
        recorder = pick_recorder(http, brand, rtsp_port)
    except KeyError:
        recorder = None
    if recorder is None:
        report.findings.append(
            Finding(
                "recorder",
                Status.FAIL,
                f"No Hikvision or Dahua web API found at {host}:{http_port}. Check the address, or pick the brand "
                "with --brand.",
            )
        )
        return report

    try:
        info, clock = recorder.info()
        channels = recorder.channels(main_stream=main_stream)
    except LoginFailed:
        report.findings.append(
            Finding(
                "login",
                Status.FAIL,
                "The recorder rejected the username or password. SiteCheck stopped after one try so the account "
                "is not locked. Check the password and run again.",
            )
        )
        return report
    except DeviceUnreachable as exc:
        report.findings.append(Finding("recorder", Status.FAIL, str(exc)))
        return report

    report.recorder = info
    clock_result, info.clock_drift_seconds = clock_finding(clock)
    info.clock = clock.isoformat() if clock else None
    report.findings.append(clock_result)
    report.findings.extend(disk_findings(info))
    report.findings.append(security.password_strength(user, password))
    report.findings.append(security.firmware_age(info.firmware))
    report.findings.append(security.open_video_check(host, rtsp_port, recorder.rtsp_path()))

    if only_channels:
        channels = [c for c in channels if c.channel in only_channels]
    if not channels:
        report.findings.append(Finding("cameras", Status.WARN, "The recorder listed no camera channels."))
        return report

    report.retention_days = retention_days(info, channels)
    if report.retention_days is not None:
        status = Status.WARN if report.retention_days < RETENTION_WARN_DAYS else Status.PASS
        report.findings.append(
            Finding(
                "retention",
                status,
                f"About {report.retention_days:g} days of footage at the configured bitrates "
                "(usually more with motion recording).",
            )
        )

    with ThreadPoolExecutor(max_workers=STREAM_WORKERS) as pool:
        report.cameras = list(
            pool.map(lambda c: check_camera(recorder, c, seconds, snapshot_path(snapshot_dir, c)), channels)
        )
    return report


def check_single_stream(url: str, seconds: float = 4.0, snapshot: str | None = None) -> CameraResult:
    """Checks one stream address directly (any brand, or a video file), with no recorder login."""

    class _Direct:
        def rtsp_url(self, _channel: ChannelInfo) -> str:
            return url

    channel = ChannelInfo(channel=1, name="Stream")
    result = check_camera(_Direct(), channel, seconds, snapshot)  # type: ignore[arg-type]
    result.findings = [f for f in result.findings if f.check != "recording"]
    return result
