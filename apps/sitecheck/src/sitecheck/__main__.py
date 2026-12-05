"""Command line: `discover` the network, `check` a recorder, or test one `stream`."""

from __future__ import annotations

import argparse
import getpass
import ipaddress
import os
import sys

from . import __version__
from .models import Status

EXIT = {Status.PASS: 0, Status.INFO: 0, Status.WARN: 1, Status.FAIL: 2}


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="sitecheck", description="UX4U SiteCheck: check CCTV cameras and recorders on site.")
    p.add_argument("--version", action="version", version=f"SiteCheck {__version__}")
    sub = p.add_subparsers(dest="command", required=True)

    d = sub.add_parser("discover", help="find cameras and recorders on this network")
    d.add_argument("--subnet", help="range to scan, e.g. 192.168.1.0/24 (default: this computer's /24)")
    d.add_argument("--timeout", type=float, default=3.0, help="seconds to wait for ONVIF replies")

    c = sub.add_parser("check", help="check a recorder (NVR/DVR) and all its cameras")
    c.add_argument("host", help="recorder IP address")
    c.add_argument("--user", default="admin")
    c.add_argument("--password", help="recorder password (asked for if left out, so it stays out of history)")
    c.add_argument("--brand", choices=["auto", "hikvision", "dahua"], default="auto")
    c.add_argument("--http-port", type=int, default=80)
    c.add_argument("--rtsp-port", type=int, default=554)
    c.add_argument("--seconds", type=float, default=4.0, help="seconds of video to check per camera")
    c.add_argument("--channels", help="only these channels, e.g. 1,2,5")
    c.add_argument("--sub-stream", action="store_true", help="check the low-resolution sub stream instead")
    c.add_argument("--snapshots", help="folder to save one picture per camera")
    c.add_argument("--json", help="also save the full result as JSON")

    s = sub.add_parser("stream", help="check one stream address (any brand) or a video file")
    s.add_argument("url", help="e.g. rtsp://admin:pass@192.168.1.64:554/Streaming/Channels/101")
    s.add_argument("--seconds", type=float, default=4.0)
    s.add_argument("--snapshot", help="save a picture to this file")
    return p


def main(argv: list[str] | None = None) -> int:
    # Windows consoles default to a legacy code page; never crash on a camera name.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    args = _parser().parse_args(argv)

    if args.command == "discover":
        from .discovery import discover, local_subnet
        from .report import format_devices

        try:
            network = ipaddress.ip_network(args.subnet, strict=False) if args.subnet else local_subnet()
        except ValueError as exc:
            print(f"Bad --subnet: {exc}", file=sys.stderr)
            return 2
        print(f"Scanning {network} …", flush=True)
        try:
            devices = discover(network, onvif_timeout=args.timeout)
        except ValueError as exc:
            print(exc, file=sys.stderr)
            return 2
        print(format_devices(devices, str(network)))
        return 0

    if args.command == "stream":
        from .checker import check_single_stream
        from .report import format_stream

        cam = check_single_stream(args.url, seconds=args.seconds, snapshot=args.snapshot)
        print(format_stream(cam))
        return EXIT[cam.worst]

    from .checker import run_check
    from .report import format_site, to_json

    password = args.password if args.password is not None else getpass.getpass(f"Password for {args.user}@{args.host}: ")
    channels = None
    if args.channels:
        try:
            channels = {int(c) for c in args.channels.split(",") if c.strip()}
        except ValueError:
            print("--channels must be numbers like 1,2,5", file=sys.stderr)
            return 2
    print(f"Checking {args.host} …", flush=True)
    report = run_check(
        args.host,
        args.user,
        password,
        brand=args.brand,
        http_port=args.http_port,
        rtsp_port=args.rtsp_port,
        seconds=args.seconds,
        snapshot_dir=args.snapshots,
        main_stream=not args.sub_stream,
        only_channels=channels,
    )
    print(format_site(report))
    if args.json:
        os.makedirs(os.path.dirname(os.path.abspath(args.json)), exist_ok=True)
        with open(args.json, "w", encoding="utf-8") as fh:
            fh.write(to_json(report))
        print(f"\nSaved {args.json}")
    return EXIT[report.worst]


if __name__ == "__main__":
    sys.exit(main())
