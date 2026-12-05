"""Turns results into a console summary and a JSON file (the input for the PDF report later)."""

from __future__ import annotations

import dataclasses
import json
from enum import Enum

from .discovery import Device
from .models import CameraResult, Finding, SiteReport, Status

MARK = {Status.PASS: "[ OK ]", Status.WARN: "[WARN]", Status.FAIL: "[FAIL]", Status.INFO: "[info]"}


def _finding_lines(findings: list[Finding], indent: str = "  ") -> list[str]:
    return [f"{indent}{MARK[f.status]} {f.check}: {f.detail}" for f in findings]


def _camera_lines(cam: CameraResult) -> list[str]:
    size = f"{cam.width}x{cam.height}" if cam.width else "no video"
    fps = f" @ {cam.fps_measured:g} fps" if cam.fps_measured else ""
    where = f" ({cam.camera_ip})" if cam.camera_ip else ""
    lines = [f"{MARK[cam.worst]} Ch {cam.channel:>2}  {cam.name}{where}  {size}{fps}"]
    lines += _finding_lines([f for f in cam.findings if f.status != Status.PASS], indent="         ")
    if cam.snapshot:
        lines.append(f"         snapshot: {cam.snapshot}")
    return lines


def format_site(report: SiteReport) -> str:
    lines = [f"UX4U SiteCheck {report.tool_version}  ·  {report.host}  ·  {report.checked_at}", ""]
    rec = report.recorder
    if rec:
        lines.append(f"Recorder: {rec.brand} {rec.model}  serial {rec.serial or '?'}  firmware {rec.firmware or '?'}")
        if rec.name:
            lines.append(f"Name:     {rec.name}")
        lines.append("")
    lines.append("Recorder and security")
    lines += _finding_lines(report.findings)
    if report.cameras:
        online = sum(c.online for c in report.cameras)
        lines += ["", f"Cameras ({online} of {len(report.cameras)} with video)"]
        for cam in report.cameras:
            lines += _camera_lines(cam)
    counts = {s: 0 for s in (Status.FAIL, Status.WARN)}
    for f in report.findings + [f for c in report.cameras for f in c.findings]:
        if f.status in counts:
            counts[f.status] += 1
    lines += ["", f"Result: {MARK[report.worst]}  {counts[Status.FAIL]} problem(s), {counts[Status.WARN]} warning(s)"]
    return "\n".join(lines)


def format_stream(cam: CameraResult) -> str:
    return "\n".join(_camera_lines(cam) + _finding_lines([f for f in cam.findings if f.status == Status.PASS], "         "))


def format_devices(devices: list[Device], network: str) -> str:
    if not devices:
        return (
            f"No cameras or recorders found on {network}.\n"
            "Check this laptop is on the same network as the recorder, or give the range with --subnet."
        )
    lines = [f"Found {len(devices)} video device(s) on {network}:", ""]
    for d in devices:
        ports = ", ".join(f"{p} {name}" for p, name in sorted(d.open_ports.items())) or "no ports open"
        title = " ".join(p for p in (d.likely_brand, d.onvif_hardware, d.onvif_name) if p) or "unknown device"
        lines.append(f"  {d.ip:<15}  {title}")
        lines.append(f"  {'':<15}  ports: {ports}{'  · ONVIF' if d.onvif_addresses else ''}")
    lines += ["", "Next: python run.py check <ip> --user admin"]
    return "\n".join(lines)


def _plain(value):
    if isinstance(value, Enum):
        return value.value
    if dataclasses.is_dataclass(value):
        return {k: _plain(v) for k, v in dataclasses.asdict(value).items()}
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_plain(v) for v in value]
    return value


def to_json(report: SiteReport) -> str:
    data = _plain(report)
    data["result"] = report.worst.value
    return json.dumps(data, indent=2, ensure_ascii=False)
