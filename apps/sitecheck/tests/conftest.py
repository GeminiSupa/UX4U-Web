"""Shared test helpers: synthetic video files and fake recorders on localhost."""

import base64
import os
import socket
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import cv2
import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))


def textured(h=360, w=640, seed=3):
    """A detailed scene: random blocks give strong edges like a real street view."""
    rng = np.random.default_rng(seed)
    small = rng.integers(0, 256, (h // 8, w // 8, 3), dtype=np.uint8)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_NEAREST)


def write_video(path, seconds=5, fps=25, blur=False, frozen=False, dark=False, gray=False):
    """Writes an MJPG .avi with a moving square and a ticking counter, like a camera's OSD clock."""
    h, w = 360, 640
    base = textured(h, w)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), fps, (w, h))
    assert writer.isOpened()
    for i in range(int(seconds * fps)):
        if dark:
            frame = np.full((h, w, 3), 8, np.uint8)
        else:
            frame = base.copy()
            if not frozen:
                x = 20 + (i * 6) % (w - 120)
                cv2.rectangle(frame, (x, 150), (x + 80, 230), (40, 220, 200), -1)
                cv2.putText(frame, f"{i // fps:04d}", (20, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (255, 255, 255), 2)
            if blur:
                frame = cv2.GaussianBlur(frame, (0, 0), 9)
            if gray:
                frame = cv2.cvtColor(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
        writer.write(frame)
    writer.release()
    return str(path)


class FakeRecorder:
    """A tiny HTTP server answering a brand's API pages with Basic auth, counting failed logins."""

    def __init__(self, pages: dict[str, str], user="admin", password="Str0ng-Pass9"):
        self.pages = pages
        self.expected = "Basic " + base64.b64encode(f"{user}:{password}".encode()).decode()
        self.failed_logins = 0
        self.requests: list[str] = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                outer.requests.append(self.path)
                if self.path not in outer.pages:
                    self.send_response(404)
                    self.end_headers()
                    return
                auth = self.headers.get("Authorization")
                if auth != outer.expected:
                    if auth is not None:
                        outer.failed_logins += 1
                    self.send_response(401)
                    self.send_header("WWW-Authenticate", 'Basic realm="recorder"')
                    self.end_headers()
                    return
                data = outer.pages[self.path].encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


class FakeRtsp:
    """Answers every RTSP request with one fixed status line."""

    def __init__(self, status="401 Unauthorized"):
        self.sock = socket.socket()
        self.sock.bind(("127.0.0.1", 0))
        self.sock.listen()
        self.port = self.sock.getsockname()[1]
        self.status = status
        self.running = True
        threading.Thread(target=self._serve, daemon=True).start()

    def _serve(self):
        while self.running:
            try:
                conn, _ = self.sock.accept()
            except OSError:
                return
            with conn:
                conn.recv(1024)
                conn.sendall(f"RTSP/1.0 {self.status}\r\nCSeq: 1\r\n\r\n".encode())

    def close(self):
        self.running = False
        self.sock.close()


@pytest.fixture
def fake_rtsp():
    server = FakeRtsp()
    yield server
    server.close()
