"""Dahua recorders and cameras through their CGI web API (key=value text on port 80).

Endpoint and field names follow Dahua's HTTP API documentation; firmware varies, so every parser
is defensive. Verify on real hardware and add the model to the README's tested list.
Config tables count channels from 0; RTSP addresses count from 1.
"""

from __future__ import annotations

import re
from datetime import datetime
from urllib.parse import quote

from .device_http import DeviceHttp
from .models import ChannelInfo, Disk, RecorderInfo

DEVICE_TYPE = "/cgi-bin/magicBox.cgi?action=getDeviceType"
SERIAL = "/cgi-bin/magicBox.cgi?action=getSerialNo"
SOFTWARE = "/cgi-bin/magicBox.cgi?action=getSoftwareVersion"
MACHINE_NAME = "/cgi-bin/magicBox.cgi?action=getMachineName"
TIME = "/cgi-bin/global.cgi?action=getCurrentTime"
STORAGE = "/cgi-bin/storageDevice.cgi?action=getDeviceAllInfo"
TITLES = "/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle"
ENCODE = "/cgi-bin/configManager.cgi?action=getConfig&name=Encode"
RECORD_MODE = "/cgi-bin/configManager.cgi?action=getConfig&name=RecordMode"
CAMERA_STATE = "/cgi-bin/LogicDeviceManager.cgi?action=getCameraState&uniqueChannels[0]=-1"

# RecordMode.Mode: 0 = by schedule, 1 = always (manual), 2 = off.
RECORD_OFF = "2"


def parse_kv(text: str | None) -> dict[str, str]:
    out: dict[str, str] = {}
    for line in (text or "").splitlines():
        if "=" in line:
            key, _, value = line.partition("=")
            out[key.strip()] = value.strip()
    return out


def _int(value: str | None) -> int | None:
    try:
        return int(float(value)) if value not in (None, "") else None
    except ValueError:
        return None


def _indexed(kv: dict[str, str], prefix: str) -> dict[int, dict[str, str]]:
    """Groups keys like `table.Encode[2].MainFormat[0].Video.Width` by the index after `prefix`."""
    pattern = re.compile(re.escape(prefix) + r"\[(\d+)\]\.?(.*)")
    groups: dict[int, dict[str, str]] = {}
    for key, value in kv.items():
        m = pattern.match(key)
        if m:
            groups.setdefault(int(m.group(1)), {})[m.group(2)] = value
    return groups


def parse_time(text: str | None) -> datetime | None:
    """`result=2026-12-05 10:00:00`, in the recorder's local time with no offset."""
    value = parse_kv(text).get("result", "")
    try:
        return datetime.strptime(value, "%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None


def parse_storage(text: str | None) -> list[Disk]:
    kv = parse_kv(text)
    disks = []
    for idx, fields in sorted(_indexed(kv, "list.info").items()):
        total = sum(_int(v) or 0 for k, v in fields.items() if k.endswith("TotalBytes"))
        used = sum(_int(v) or 0 for k, v in fields.items() if k.endswith("UsedBytes"))
        error = any(v.lower() == "true" for k, v in fields.items() if k.endswith("IsError"))
        state = fields.get("State", "")
        disks.append(
            Disk(
                id=str(idx + 1),
                name=fields.get("Name", f"Disk {idx + 1}"),
                status="error" if error else (state.lower() or "unknown"),
                capacity_gb=round(total / 1024**3, 1) if total else None,
                free_gb=round((total - used) / 1024**3, 1) if total else None,
            )
        )
    return disks


def parse_titles(text: str | None) -> dict[int, str]:
    return {i: f.get("Name", "") for i, f in _indexed(parse_kv(text), "table.ChannelTitle").items()}


def parse_encode(text: str | None, main_stream: bool = True) -> dict[int, dict]:
    fmt = "MainFormat[0]" if main_stream else "ExtraFormat[0]"
    out = {}
    for i, f in _indexed(parse_kv(text), "table.Encode").items():
        out[i] = {
            "width": _int(f.get(f"{fmt}.Video.Width")),
            "height": _int(f.get(f"{fmt}.Video.Height")),
            "fps": _int(f.get(f"{fmt}.Video.FPS")),
            "bitrate_kbps": _int(f.get(f"{fmt}.Video.BitRate")),
            "codec": f.get(f"{fmt}.Video.Compression", ""),
        }
    return out


def parse_record_mode(text: str | None) -> dict[int, bool]:
    return {i: f.get("Mode", "") != RECORD_OFF for i, f in _indexed(parse_kv(text), "table.RecordMode").items()}


def parse_camera_state(text: str | None) -> dict[int, bool]:
    out = {}
    for _i, f in _indexed(parse_kv(text), "states").items():
        channel = _int(f.get("channel"))
        if channel is not None:
            out[channel] = f.get("connectionState", "").lower() == "connected"
    return out


class DahuaRecorder:
    brand = "Dahua"

    def __init__(self, http: DeviceHttp, rtsp_port: int = 554):
        self.http = http
        self.rtsp_port = rtsp_port

    @staticmethod
    def detect(http: DeviceHttp) -> bool:
        return http.probe(DEVICE_TYPE) in (200, 401)

    def info(self) -> tuple[RecorderInfo, datetime | None]:
        device_type = parse_kv(self.http.text(DEVICE_TYPE)).get("type", "")
        software = parse_kv(self.http.text(SOFTWARE)).get("version", "")
        info = RecorderInfo(
            brand=self.brand,
            model=device_type,
            name=parse_kv(self.http.text(MACHINE_NAME)).get("name", ""),
            serial=parse_kv(self.http.text(SERIAL)).get("sn", ""),
            firmware=software,
            device_type=device_type,
        )
        info.disks = parse_storage(self.http.text(STORAGE))
        return info, parse_time(self.http.text(TIME))

    def channels(self, main_stream: bool = True) -> list[ChannelInfo]:
        titles = parse_titles(self.http.text(TITLES))
        encode = parse_encode(self.http.text(ENCODE), main_stream)
        recording = parse_record_mode(self.http.text(RECORD_MODE))
        # Only NVRs answer this; on a DVR or camera the stream check decides online/offline.
        state = parse_camera_state(self.http.text(CAMERA_STATE))

        result = []
        for idx in sorted(set(titles) | set(encode)):
            enc = encode.get(idx, {})
            result.append(
                ChannelInfo(
                    channel=idx + 1,
                    name=titles.get(idx) or f"Camera {idx + 1}",
                    online=state.get(idx),
                    width=enc.get("width"),
                    height=enc.get("height"),
                    fps=enc.get("fps"),
                    bitrate_kbps=enc.get("bitrate_kbps"),
                    codec=enc.get("codec", ""),
                    recording=recording.get(idx),
                    stream_id=f"{idx + 1}:{0 if main_stream else 1}",
                )
            )
        return result

    def rtsp_url(self, channel: ChannelInfo) -> str:
        number, _, subtype = channel.stream_id.partition(":")
        user, pw = quote(self.http.user, safe=""), quote(self.http.password, safe="")
        return (
            f"rtsp://{user}:{pw}@{self.http.host}:{self.rtsp_port}"
            f"/cam/realmonitor?channel={number}&subtype={subtype or 0}"
        )

    def rtsp_path(self) -> str:
        return "/cam/realmonitor?channel=1&subtype=0"
