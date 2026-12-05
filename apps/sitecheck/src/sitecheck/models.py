"""Result types shared by every check. Everything here can be written to JSON for the report."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class Status(str, Enum):
    PASS = "pass"
    WARN = "warn"
    FAIL = "fail"
    INFO = "info"


@dataclass
class Finding:
    check: str
    status: Status
    detail: str


@dataclass
class Disk:
    id: str
    name: str
    status: str
    capacity_gb: float | None
    free_gb: float | None


@dataclass
class RecorderInfo:
    brand: str
    model: str = ""
    name: str = ""
    serial: str = ""
    firmware: str = ""
    device_type: str = ""
    clock: str | None = None
    clock_drift_seconds: float | None = None
    disks: list[Disk] = field(default_factory=list)


@dataclass
class ChannelInfo:
    """What the recorder says about one camera channel, before the picture is checked."""

    channel: int
    name: str = ""
    camera_ip: str = ""
    online: bool | None = None  # None: the recorder doesn't report it (e.g. analogue DVR inputs)
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    bitrate_kbps: int | None = None
    codec: str = ""
    recording: bool | None = None
    stream_id: str = ""  # brand-specific id used to build the RTSP address


@dataclass
class CameraResult:
    channel: int
    name: str
    camera_ip: str
    stream: str  # RTSP address with the password hidden
    online: bool
    seconds_to_video: float | None
    width: int | None
    height: int | None
    fps_measured: float | None
    configured: ChannelInfo
    findings: list[Finding] = field(default_factory=list)
    snapshot: str | None = None

    @property
    def worst(self) -> Status:
        return worst_status(self.findings)


@dataclass
class SiteReport:
    host: str
    checked_at: str
    tool_version: str
    recorder: RecorderInfo | None
    cameras: list[CameraResult] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)  # recorder and security level
    retention_days: float | None = None

    @property
    def worst(self) -> Status:
        statuses = [self.worst_of_findings] + [c.worst for c in self.cameras]
        return max(statuses, key=_RANK.__getitem__)

    @property
    def worst_of_findings(self) -> Status:
        return worst_status(self.findings)


_RANK = {Status.INFO: 0, Status.PASS: 0, Status.WARN: 1, Status.FAIL: 2}


def worst_status(findings: list[Finding]) -> Status:
    if not findings:
        return Status.PASS
    worst = max(findings, key=lambda f: _RANK[f.status]).status
    return Status.PASS if worst == Status.INFO else worst
