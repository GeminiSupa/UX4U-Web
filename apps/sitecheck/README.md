# UX4U SiteCheck (prototype)

Command-line prototype of the CCTV installer kit. On site, it finds cameras and recorders on the
network, logs in to a Hikvision or Dahua NVR/DVR **once**, and checks the recorder and every camera.
The desktop app, PDF handover report and monitoring agent come later and will reuse this code.

## What it checks

| Area | Checks |
|---|---|
| Recorder | Model, serial, firmware, hard disks working, clock and time zone, estimated days of footage |
| Security | Default or weak password, video watchable without a password (RTSP), firmware older than 2 years |
| Each camera | Video arrives (and how fast), resolution, real frame rate vs. configured, focus/blur, dark or covered lens, washed-out glare, night (IR) mode, frozen picture, recording on/off, a snapshot |

## Setup (Windows, Python 3.11+)

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python -m pytest -q tests
```

## Use

```powershell
# 1. Find cameras and recorders on this laptop's network (or give --subnet 192.168.1.0/24)
.\.venv\Scripts\python run.py discover

# 2. Check a recorder and all its cameras (asks for the password)
.\.venv\Scripts\python run.py check 192.168.1.64 --user admin --snapshots snapshots --json site.json

# 3. Check one stream address directly, any brand
.\.venv\Scripts\python run.py stream "rtsp://admin:PASSWORD@192.168.1.64:554/Streaming/Channels/101"
```

Exit code: `0` all good, `1` warnings, `2` problems. Useful later for scripting and the agent.

**Login safety:** the password is tried once. If the recorder rejects it, SiteCheck stops instead of
retrying, so it never locks the account. It never guesses passwords. Passwords are hidden in all
output and JSON.

## Field testing (needed before the desktop app)

The recorder API parsers were written from Hikvision ISAPI and Dahua CGI documentation and tested
against fake recorders (`tests/samples.py`). Real firmware differs, so each model needs a real run:

1. Connect the laptop to the recorder's network. Run `discover`; note what it finds.
2. Run `check <ip> --snapshots snapshots --json site.json` with the real password.
3. Compare the output with the recorder's own screens: disk size, channel names, which cameras are
   offline, recording schedule, clock.
4. Try the bad cases on a test camera: cover the lens, turn the focus, unplug the camera, turn
   recording off for one channel, set the clock wrong.
5. For anything wrong or missing, save the recorder's raw reply (open the API address in a browser,
   e.g. `http://<ip>/ISAPI/ContentMgmt/Storage`), add it to `tests/samples.py` and fix the parser.
6. Add the model and firmware to the table below.

**Thresholds to calibrate** (in `src/sitecheck/analysis.py`): focus `BLUR_WARN`/`BLUR_FAIL`,
darkness, flat picture, glare, night mode. Run `stream` on known-good and known-bad cameras, day
and night, and set the limits between them.

### Tested models

| Brand | Model | Firmware | Result | Notes |
|---|---|---|---|---|
| — | — | — | — | Not tested on real hardware yet |

## Layout

| File | What it does |
|---|---|
| `src/sitecheck/discovery.py` | ONVIF WS-Discovery, port check, brand fingerprint (no login) |
| `src/sitecheck/device_http.py` | Recorder web API access with the one-try login rule |
| `src/sitecheck/hikvision.py` | Hikvision ISAPI: device, time, disks, channels, streams, recording |
| `src/sitecheck/dahua.py` | Dahua CGI: the same for Dahua |
| `src/sitecheck/streamcheck.py` | Opens RTSP streams (or video files) and samples frames |
| `src/sitecheck/analysis.py` | Picture checks: focus, dark, covered, glare, night mode, frozen |
| `src/sitecheck/security.py` | Weak password, open RTSP, firmware age |
| `src/sitecheck/checker.py` | Runs a full site check and builds the result |
| `src/sitecheck/report.py` | Console summary and JSON (input for the PDF report later) |
| `src/sitecheck/__main__.py` | Command line |
