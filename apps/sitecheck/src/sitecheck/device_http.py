"""HTTP access to a recorder's web API, built so a wrong password is tried only once.

Recorders lock the account after a few failed logins (Hikvision and Dahua both do), and a locked
recorder on a customer's site is a bad day for an installer. So:
- the auth scheme is found with an unauthenticated request (not a login attempt),
- each request makes at most one authenticated try (requests' digest auth retries once only),
- after the first rejected login every further request is refused locally.
"""

from __future__ import annotations

import requests
import urllib3
from requests.auth import HTTPBasicAuth, HTTPDigestAuth

# Recorders serve HTTPS with self-signed certificates; on the installer's own LAN that is expected.
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)


class LoginFailed(Exception):
    """The recorder rejected the username or password."""


class DeviceUnreachable(Exception):
    """Nothing answered at that address, or it isn't a web API."""


class DeviceHttp:
    def __init__(self, host: str, user: str, password: str, port: int = 80, https: bool = False, timeout: float = 8.0):
        self.host = host
        self.user = user
        self.password = password
        self.port = port
        self.base = f"{'https' if https else 'http'}://{host}:{port}"
        self.timeout = timeout
        self.session = requests.Session()
        self.session.verify = False  # recorders use self-signed certificates on their own LAN
        self._auth: requests.auth.AuthBase | None = None
        self._login_failed = False
        self.login_attempts = 0

    def _choose_auth(self, path: str) -> None:
        try:
            res = self.session.get(self.base + path, timeout=self.timeout, allow_redirects=False)
        except requests.RequestException as exc:
            raise DeviceUnreachable(f"No answer from {self.base}: {exc.__class__.__name__}") from exc
        challenge = res.headers.get("WWW-Authenticate", "").lower()
        if "digest" in challenge:
            self._auth = HTTPDigestAuth(self.user, self.password)
        elif "basic" in challenge:
            self._auth = HTTPBasicAuth(self.user, self.password)
        elif res.status_code == 401:
            self._auth = HTTPDigestAuth(self.user, self.password)
        else:
            self._auth = HTTPBasicAuth(self.user, self.password)

    def probe(self, path: str) -> int:
        """Status code for an unauthenticated request. Used to tell brands apart without logging in."""
        try:
            return self.session.get(self.base + path, timeout=self.timeout, allow_redirects=False).status_code
        except requests.RequestException:
            return 0

    def get(self, path: str) -> requests.Response:
        """Authenticated GET. Raises LoginFailed on a rejected login; returns other responses as they are."""
        if self._login_failed:
            raise LoginFailed("Login already failed once; not trying again so the account is not locked.")
        if self._auth is None:
            self._choose_auth(path)
        self.login_attempts += 1
        try:
            res = self.session.get(self.base + path, auth=self._auth, timeout=self.timeout)
        except requests.RequestException as exc:
            raise DeviceUnreachable(f"No answer from {self.base}{path}: {exc.__class__.__name__}") from exc
        if res.status_code == 401:
            self._login_failed = True
            raise LoginFailed("The recorder rejected the username or password.")
        # A working login doesn't count towards the lockout.
        self.login_attempts = 0
        return res

    def text(self, path: str) -> str | None:
        """Body of a successful request, or None if the recorder doesn't support that page."""
        res = self.get(path)
        if res.status_code != 200:
            return None
        res.encoding = res.encoding or "utf-8"
        return res.text
