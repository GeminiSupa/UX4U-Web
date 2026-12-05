"""Finds cameras and recorders on the local network.

Two methods, because neither finds everything on its own:
- ONVIF WS-Discovery: a multicast "who is a camera?" message most devices answer (if ONVIF is on).
- A port check across the subnet for the ports cameras and recorders listen on.
Then a light fingerprint asks each web server which brand API it speaks, without logging in.
"""

from __future__ import annotations

import ipaddress
import re
import socket
import time
import uuid
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

import requests

WS_DISCOVERY_ADDR = ("239.255.255.250", 3702)

# Ports worth checking, with what an open port usually means.
CAMERA_PORTS = {
    80: "web",
    443: "web (https)",
    554: "RTSP video",
    8000: "Hikvision SDK",
    37777: "Dahua SDK",
}

MAX_HOSTS = 1024  # refuse to sweep anything bigger than a /22 by accident

_PROBE = """<?xml version="1.0" encoding="UTF-8"?>
<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope"
 xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing"
 xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"
 xmlns:dn="http://www.onvif.org/ver10/network/wsdl"
 xmlns:tds="http://www.onvif.org/ver10/device/wsdl">
 <e:Header>
  <w:MessageID>uuid:{id}</w:MessageID>
  <w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>
  <w:Action e:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action>
 </e:Header>
 <e:Body><d:Probe><d:Types>{types}</d:Types></d:Probe></e:Body>
</e:Envelope>"""


@dataclass
class Device:
    ip: str
    open_ports: dict[int, str] = field(default_factory=dict)
    onvif_name: str = ""
    onvif_hardware: str = ""
    onvif_addresses: list[str] = field(default_factory=list)
    api: str = ""  # "hikvision-isapi", "dahua-cgi" or ""

    @property
    def likely_brand(self) -> str:
        if self.api == "hikvision-isapi" or 8000 in self.open_ports:
            return "Hikvision (or compatible)"
        if self.api == "dahua-cgi" or 37777 in self.open_ports:
            return "Dahua (or compatible)"
        return ""


def local_subnet() -> ipaddress.IPv4Network:
    """The /24 this computer is on. No packet is sent: connecting a UDP socket only picks a route."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("192.0.2.1", 9))  # TEST-NET address, never contacted
        ip = s.getsockname()[0]
    return ipaddress.ip_network(f"{ip}/24", strict=False)


def parse_probe_match(xml_text: str) -> dict:
    """Pulls the service addresses and the name/hardware scopes out of a ProbeMatch reply."""
    out = {"addresses": [], "name": "", "hardware": ""}
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return out
    for el in root.iter():
        tag = el.tag.split("}", 1)[-1]
        text = (el.text or "").strip()
        if tag == "XAddrs" and text:
            out["addresses"].extend(text.split())
        elif tag == "Scopes" and text:
            for scope in text.split():
                m = re.match(r"onvif://www\.onvif\.org/(name|hardware)/(.+)", scope)
                if m:
                    out[m.group(1)] = requests.utils.unquote(m.group(2))
    return out


def ws_discover(timeout: float = 3.0) -> dict[str, dict]:
    """Sends ONVIF probes and collects replies by IP address."""
    found: dict[str, dict] = {}
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    try:
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        sock.settimeout(0.5)
        for types in ("dn:NetworkVideoTransmitter", "tds:Device"):
            sock.sendto(_PROBE.format(id=uuid.uuid4(), types=types).encode(), WS_DISCOVERY_ADDR)
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                data, (ip, _port) = sock.recvfrom(65535)
            except socket.timeout:
                continue
            info = parse_probe_match(data.decode("utf-8", "replace"))
            entry = found.setdefault(ip, {"addresses": [], "name": "", "hardware": ""})
            entry["addresses"] = sorted(set(entry["addresses"]) | set(info["addresses"]))
            entry["name"] = entry["name"] or info["name"]
            entry["hardware"] = entry["hardware"] or info["hardware"]
    except OSError:
        pass  # no network, or multicast blocked: the port scan still runs
    finally:
        sock.close()
    return found


def _port_open(ip: str, port: int, timeout: float) -> bool:
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def port_scan(
    network: ipaddress.IPv4Network, ports: dict[int, str] = CAMERA_PORTS, timeout: float = 0.4, workers: int = 128
) -> dict[str, dict[int, str]]:
    hosts = [str(h) for h in network.hosts()] or [str(network.network_address)]
    if len(hosts) > MAX_HOSTS:
        raise ValueError(f"{network} has {len(hosts)} addresses; scan a smaller range (at most /22).")
    jobs = [(ip, port) for ip in hosts for port in ports]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(lambda job: _port_open(job[0], job[1], timeout), jobs))
    open_by_host: dict[str, dict[int, str]] = {}
    for (ip, port), is_open in zip(jobs, results):
        if is_open:
            open_by_host.setdefault(ip, {})[port] = ports[port]
    return open_by_host


def fingerprint(ip: str, port: int = 80, timeout: float = 2.0) -> str:
    """Asks for each brand's API page without credentials: 401 means the API is there."""
    base = f"http://{ip}:{port}"
    checks = (
        ("hikvision-isapi", "/ISAPI/System/deviceInfo"),
        ("dahua-cgi", "/cgi-bin/magicBox.cgi?action=getDeviceType"),
    )
    for api, path in checks:
        try:
            res = requests.get(base + path, timeout=timeout, allow_redirects=False)
        except requests.RequestException:
            return ""
        if res.status_code in (200, 401):
            return api
    return ""


def discover(network: ipaddress.IPv4Network | None = None, onvif_timeout: float = 3.0) -> list[Device]:
    network = network or local_subnet()
    onvif = ws_discover(onvif_timeout)
    ports = port_scan(network)

    devices: dict[str, Device] = {}
    for ip, open_ports in ports.items():
        devices[ip] = Device(ip=ip, open_ports=open_ports)
    for ip, info in onvif.items():
        dev = devices.setdefault(ip, Device(ip=ip))
        dev.onvif_name = info["name"]
        dev.onvif_hardware = info["hardware"]
        dev.onvif_addresses = info["addresses"]

    # Only devices that look like video gear: RTSP, a brand SDK port, or an ONVIF reply.
    video = [
        d for d in devices.values()
        if d.onvif_addresses or {554, 8000, 37777} & set(d.open_ports)
    ]
    for dev in video:
        if 80 in dev.open_ports:
            dev.api = fingerprint(dev.ip)
    return sorted(video, key=lambda d: ipaddress.ip_address(d.ip))
