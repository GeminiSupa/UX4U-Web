"""Hikvision recorders and cameras through ISAPI (the XML web API on port 80).

Endpoints and fields follow Hikvision's ISAPI documentation, but firmware varies a lot between
models and years. Every parser is defensive: a missing field becomes None, never a crash.
Verify on real hardware and add the model to the README's tested list.
"""

from __future__ import annotations

import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import quote

from .device_http import DeviceHttp
from .models import ChannelInfo, Disk, RecorderInfo

DEVICE_INFO = "/ISAPI/System/deviceInfo"
TIME = "/ISAPI/System/time"
STORAGE = "/ISAPI/ContentMgmt/Storage"
PROXY_CHANNELS = "/ISAPI/ContentMgmt/InputProxy/channels"
PROXY_STATUS = "/ISAPI/ContentMgmt/InputProxy/channels/status"
VIDEO_INPUTS = "/ISAPI/System/Video/inputs/channels"
STREAMING = "/ISAPI/Streaming/channels"
TRACKS = "/ISAPI/ContentMgmt/record/tracks"


def parse_xml(text: str | None) -> ET.Element | None:
    """Parses ISAPI XML with namespaces removed (Hikvision uses several schema versions)."""
    if not text:
        return None
    try:
        root = ET.fromstring(text.encode("utf-8") if isinstance(text, str) else text)
    except ET.ParseError:
        return None
    for el in root.iter():
        el.tag = el.tag.split("}", 1)[-1]
    return root


def _text(el: ET.Element | None, path: str) -> str:
    if el is None:
        return ""
    found = el.find(path)
    return (found.text or "").strip() if found is not None else ""


def _int(value: str) -> int | None:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _bool(value: str) -> bool | None:
    v = value.strip().lower()
    return True if v == "true" else False if v == "false" else None


def parse_device_info(text: str | None) -> dict[str, str]:
    root = parse_xml(text)
    return {
        "name": _text(root, "deviceName"),
        "model": _text(root, "model"),
        "serial": _text(root, "serialNumber"),
        "firmware": " ".join(p for p in (_text(root, "firmwareVersion"), _text(root, "firmwareReleasedDate")) if p),
        "device_type": _text(root, "deviceType"),
    }


def parse_time(text: str | None) -> datetime | None:
    """localTime is ISO 8601 with the recorder's offset, e.g. 2026-12-05T10:00:00+05:00."""
    value = _text(parse_xml(text), "localTime")
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def parse_storage(text: str | None) -> list[Disk]:
    """capacity and freeSpace are reported in MB."""
    root = parse_xml(text)
    if root is None:
        return []
    disks = []
    for hdd in root.iter("hdd"):
        capacity = _int(_text(hdd, "capacity"))
        free = _int(_text(hdd, "freeSpace"))
        disks.append(
            Disk(
                id=_text(hdd, "id"),
                name=_text(hdd, "hddName") or f"HDD {_text(hdd, 'id')}",
                status=_text(hdd, "status") or "unknown",
                capacity_gb=round(capacity / 1024, 1) if capacity is not None else None,
                free_gb=round(free / 1024, 1) if free is not None else None,
            )
        )
    return disks


def parse_proxy_channels(text: str | None) -> dict[int, dict]:
    """IP cameras attached to an NVR: channel id → name and camera address."""
    root = parse_xml(text)
    out: dict[int, dict] = {}
    if root is None:
        return out
    for ch in root.iter("InputProxyChannel"):
        cid = _int(_text(ch, "id"))
        if cid is None:
            continue
        out[cid] = {"name": _text(ch, "name"), "ip": _text(ch, "sourceInputPortDescriptor/ipAddress")}
    return out


def parse_proxy_status(text: str | None) -> dict[int, bool | None]:
    root = parse_xml(text)
    out: dict[int, bool | None] = {}
    if root is None:
        return out
    for st in root.iter("InputProxyChannelStatus"):
        cid = _int(_text(st, "id"))
        if cid is not None:
            out[cid] = _bool(_text(st, "online"))
    return out


def parse_video_inputs(text: str | None) -> dict[int, dict]:
    """Analogue inputs on a DVR, or the sensor of a stand-alone camera."""
    root = parse_xml(text)
    out: dict[int, dict] = {}
    if root is None:
        return out
    for ch in root.iter("VideoInputChannel"):
        cid = _int(_text(ch, "id"))
        if cid is None:
            continue
        enabled = _bool(_text(ch, "videoInputEnabled"))
        no_video = "no video" in _text(ch, "resDesc").lower()
        out[cid] = {
            "name": _text(ch, "name"),
            "online": False if no_video else (None if enabled is None else enabled),
        }
    return out


def parse_streaming(text: str | None) -> dict[int, dict]:
    """Stream settings by streaming id (101 = channel 1 main stream, 102 = sub stream, …).
    maxFrameRate is in hundredths (2500 = 25 fps); bitrates are in kbps."""
    root = parse_xml(text)
    out: dict[int, dict] = {}
    if root is None:
        return out
    for sc in root.iter("StreamingChannel"):
        sid = _int(_text(sc, "id"))
        if sid is None:
            continue
        video = sc.find("Video")
        fps = _int(_text(video, "maxFrameRate"))
        control = _text(video, "videoQualityControlType").lower()
        bitrate = _int(_text(video, "constantBitRate")) if control == "cbr" else None
        bitrate = bitrate or _int(_text(video, "vbrUpperCap")) or _int(_text(video, "constantBitRate"))
        out[sid] = {
            "name": _text(sc, "channelName"),
            "width": _int(_text(video, "videoResolutionWidth")),
            "height": _int(_text(video, "videoResolutionHeight")),
            "codec": _text(video, "videoCodecType"),
            "fps": fps / 100 if fps else None,
            "bitrate_kbps": bitrate,
            "enabled": _bool(_text(sc, "enabled")),
        }
    return out


def parse_tracks(text: str | None) -> dict[int, bool]:
    """Recording per channel: the track is enabled and its schedule records at some point."""
    root = parse_xml(text)
    out: dict[int, bool] = {}
    if root is None:
        return out
    for track in root.iter("Track"):
        channel = _int(_text(track, "Channel"))
        if channel is None:
            tid = _int(_text(track, "id"))
            channel = tid // 100 if tid else None
        if channel is None:
            continue
        enabled = _bool(_text(track, "Enable")) is not False
        actions = [_text(a, "Record").lower() for a in track.iter("Actions")]
        # Some firmware lists no schedule actions at all for "always record": trust Enable then.
        records = any(a == "true" for a in actions) if actions else True
        out[channel] = enabled and records
    return out


class HikvisionRecorder:
    brand = "Hikvision"

    def __init__(self, http: DeviceHttp, rtsp_port: int = 554):
        self.http = http
        self.rtsp_port = rtsp_port

    @staticmethod
    def detect(http: DeviceHttp) -> bool:
        return http.probe(DEVICE_INFO) in (200, 401)

    def info(self) -> tuple[RecorderInfo, datetime | None]:
        details = parse_device_info(self.http.text(DEVICE_INFO))
        clock = parse_time(self.http.text(TIME))
        info = RecorderInfo(brand=self.brand, **details)
        info.disks = parse_storage(self.http.text(STORAGE))
        return info, clock

    def channels(self, main_stream: bool = True) -> list[ChannelInfo]:
        streams = parse_streaming(self.http.text(STREAMING))
        tracks = parse_tracks(self.http.text(TRACKS))
        proxies = parse_proxy_channels(self.http.text(PROXY_CHANNELS))
        status = parse_proxy_status(self.http.text(PROXY_STATUS)) if proxies else {}
        inputs = {} if proxies else parse_video_inputs(self.http.text(VIDEO_INPUTS))

        suffix = 1 if main_stream else 2
        # Streaming ids are the most reliable list of what can actually be watched.
        channel_ids = sorted({sid // 100 for sid in streams if sid % 100 == suffix})
        channel_ids = channel_ids or sorted(proxies) or sorted(inputs)

        result = []
        for cid in channel_ids:
            stream = streams.get(cid * 100 + suffix, {})
            proxy = proxies.get(cid, {})
            source = inputs.get(cid, {})
            result.append(
                ChannelInfo(
                    channel=cid,
                    name=proxy.get("name") or source.get("name") or stream.get("name") or f"Camera {cid}",
                    camera_ip=proxy.get("ip", ""),
                    online=status.get(cid, source.get("online")),
                    width=stream.get("width"),
                    height=stream.get("height"),
                    fps=stream.get("fps"),
                    bitrate_kbps=stream.get("bitrate_kbps"),
                    codec=stream.get("codec", ""),
                    recording=tracks.get(cid),
                    stream_id=str(cid * 100 + suffix),
                )
            )
        return result

    def rtsp_url(self, channel: ChannelInfo) -> str:
        user, pw = quote(self.http.user, safe=""), quote(self.http.password, safe="")
        return f"rtsp://{user}:{pw}@{self.http.host}:{self.rtsp_port}/Streaming/Channels/{channel.stream_id}"

    def rtsp_path(self) -> str:
        return "/Streaming/Channels/101"
