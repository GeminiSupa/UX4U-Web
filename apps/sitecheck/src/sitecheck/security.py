"""Security checks that need no password guessing: weak password, open video, old firmware."""

from __future__ import annotations

import re
import socket
from datetime import date

from .models import Finding, Status

# Factory and installer favourites seen on Hikvision, Dahua and white-label recorders.
COMMON_PASSWORDS = {
    "", "12345", "123456", "1234567", "12345678", "123456789", "1234567890", "admin", "admin123",
    "admin1234", "admin12345", "password", "pass", "888888", "666666", "111111", "000000",
    "abc123", "abcd1234", "hik12345", "hikvision", "dahua", "Admin123", "Admin@123", "admin@123",
}

FIRMWARE_MAX_AGE_YEARS = 2


def password_strength(user: str, password: str) -> Finding:
    p = password.strip()
    if p in COMMON_PASSWORDS or p.lower() in COMMON_PASSWORDS or p.lower() == user.lower():
        return Finding(
            "password",
            Status.FAIL,
            "The recorder password is a factory default or very common one. Change it before handover.",
        )
    classes = sum(bool(re.search(r, p)) for r in (r"[a-z]", r"[A-Z]", r"\d", r"[^A-Za-z0-9]"))
    if len(p) < 8 or classes < 2:
        return Finding(
            "password",
            Status.WARN,
            "The recorder password is short or simple. Use 8+ characters with letters and numbers.",
        )
    return Finding("password", Status.PASS, "Password is not a common default.")


def firmware_date(firmware: str) -> date | None:
    """Finds the build date in strings like 'V4.30.005 build 200810' or '2.800.0000000.25.R,build:2020-11-23'."""
    m = re.search(r"build[\s:]*(\d{4})-(\d{2})-(\d{2})", firmware, re.I)
    if m:
        y, mo, d = map(int, m.groups())
    else:
        m = re.search(r"build[\s:]*(\d{2})(\d{2})(\d{2})\b", firmware, re.I)
        if not m:
            m = re.search(r"\b(20\d{2})-(\d{2})-(\d{2})\b", firmware)
            if not m:
                return None
            y, mo, d = map(int, m.groups())
        else:
            yy, mo, d = map(int, m.groups())
            y = 2000 + yy
    try:
        return date(y, mo, d)
    except ValueError:
        return None


def firmware_age(firmware: str, today: date | None = None) -> Finding:
    built = firmware_date(firmware)
    if not built:
        return Finding("firmware", Status.INFO, f"Firmware '{firmware or 'unknown'}': build date not found.")
    today = today or date.today()
    years = (today - built).days / 365.25
    if years > FIRMWARE_MAX_AGE_YEARS:
        return Finding(
            "firmware",
            Status.WARN,
            f"Firmware is from {built:%B %Y} ({years:.0f} years old). Older firmware often has published "
            "security flaws: check the maker's site for an update.",
        )
    return Finding("firmware", Status.PASS, f"Firmware built {built:%B %Y}.")


def rtsp_status(host: str, port: int, path: str, timeout: float = 4.0) -> int | None:
    """Sends one RTSP DESCRIBE with no credentials and returns the status code.
    A 401 challenge is not a login attempt, so this can't lock the account."""
    request = (
        f"DESCRIBE rtsp://{host}:{port}{path} RTSP/1.0\r\n"
        "CSeq: 1\r\nAccept: application/sdp\r\nUser-Agent: UX4U-SiteCheck\r\n\r\n"
    )
    try:
        with socket.create_connection((host, port), timeout=timeout) as s:
            s.sendall(request.encode())
            reply = s.recv(1024).decode("latin-1", "replace")
    except OSError:
        return None
    m = re.match(r"RTSP/1\.\d (\d{3})", reply)
    return int(m.group(1)) if m else None


def open_video_check(host: str, port: int, path: str) -> Finding:
    code = rtsp_status(host, port, path)
    if code == 200:
        return Finding("open video", Status.FAIL, "Video can be watched without any password. Turn on RTSP authentication.")
    if code == 401:
        return Finding("open video", Status.PASS, "Video needs a password.")
    if code is None:
        return Finding("open video", Status.INFO, f"RTSP port {port} did not answer; could not check.")
    return Finding("open video", Status.INFO, f"RTSP answered {code}; could not tell if a password is required.")
