from datetime import date, datetime, timedelta, timezone

import samples
from sitecheck import dahua, hikvision, security
from sitecheck.checker import clock_finding, hide_password, retention_days
from sitecheck.discovery import parse_probe_match
from sitecheck.models import ChannelInfo, Disk, RecorderInfo, Status


def test_hikvision_device_info_ignores_namespaces():
    info = hikvision.parse_device_info(samples.HIK_DEVICE_INFO)
    assert info["model"] == "DS-7604NI-K1"
    assert info["firmware"] == "V4.22.005 build 190802"
    assert info["device_type"] == "NVR"


def test_hikvision_storage_in_gb():
    (disk,) = hikvision.parse_storage(samples.HIK_STORAGE)
    assert disk.status == "ok"
    assert disk.capacity_gb == 1863.0
    assert disk.free_gb == 0


def test_hikvision_streams_and_recording():
    streams = hikvision.parse_streaming(samples.HIK_STREAMING)
    assert streams[101]["width"] == 2560 and streams[101]["fps"] == 25
    assert streams[101]["bitrate_kbps"] == 4096
    assert streams[201]["bitrate_kbps"] == 2048
    tracks = hikvision.parse_tracks(samples.HIK_TRACKS)
    assert tracks == {1: True, 2: False}


def test_hikvision_channel_status():
    assert hikvision.parse_proxy_status(samples.HIK_PROXY_STATUS) == {1: True, 2: False}
    assert hikvision.parse_proxy_channels(samples.HIK_PROXY_CHANNELS)[1]["ip"] == "192.168.254.2"


def test_hikvision_time_has_offset():
    clock = hikvision.parse_time(samples.HIK_TIME.format(local="2026-12-05T10:00:00+05:00"))
    assert clock == datetime(2026, 12, 5, 5, 0, tzinfo=timezone.utc)


def test_bad_xml_gives_empty_results():
    assert hikvision.parse_storage("<not xml") == []
    assert hikvision.parse_device_info(None)["model"] == ""


def test_dahua_storage_encode_and_recording():
    (disk,) = dahua.parse_storage(samples.DAHUA_PAGES["/cgi-bin/storageDevice.cgi?action=getDeviceAllInfo"])
    assert disk.status == "success" and disk.capacity_gb == 931.5 and disk.free_gb == 0
    enc = dahua.parse_encode(samples.DAHUA_PAGES["/cgi-bin/configManager.cgi?action=getConfig&name=Encode"])
    assert enc[0] == {"width": 1920, "height": 1080, "fps": 25, "bitrate_kbps": 4096, "codec": "H.265"}
    sub = dahua.parse_encode(samples.DAHUA_PAGES["/cgi-bin/configManager.cgi?action=getConfig&name=Encode"], False)
    assert sub[0]["width"] == 704
    modes = dahua.parse_record_mode(samples.DAHUA_PAGES["/cgi-bin/configManager.cgi?action=getConfig&name=RecordMode"])
    assert modes == {0: True, 1: False}


def test_dahua_time_is_local():
    assert dahua.parse_time("result=2026-12-05 10:00:00\r\n") == datetime(2026, 12, 5, 10, 0)


def test_password_strength():
    assert security.password_strength("admin", "12345").status == Status.FAIL
    assert security.password_strength("admin", "Admin").status == Status.FAIL
    assert security.password_strength("admin", "shop2026").status == Status.PASS
    assert security.password_strength("admin", "abcdefg").status == Status.WARN
    assert security.password_strength("admin", "Str0ng-Pass9").status == Status.PASS


def test_firmware_dates_from_both_brands():
    assert security.firmware_date("V4.22.005 build 190802") == date(2019, 8, 2)
    assert security.firmware_date("4.001.0000000.4.R,build:2021-03-11") == date(2021, 3, 11)
    assert security.firmware_date("V5.7.3") is None
    old = security.firmware_age("V4.22.005 build 190802", today=date(2026, 12, 5))
    assert old.status == Status.WARN
    new = security.firmware_age("V5.8.0 build 260601", today=date(2026, 12, 5))
    assert new.status == Status.PASS


def test_clock_drift_levels():
    now = datetime(2026, 12, 5, 5, 0, tzinfo=timezone.utc)
    ok, _ = clock_finding(now + timedelta(seconds=30), now)
    warn, _ = clock_finding(now + timedelta(minutes=10), now)
    wrong_zone, drift = clock_finding(now - timedelta(hours=5), now)
    assert (ok.status, warn.status, wrong_zone.status) == (Status.PASS, Status.WARN, Status.FAIL)
    assert drift == -5 * 3600


def test_retention_estimate():
    info = RecorderInfo(brand="x", disks=[Disk("1", "hdd1", "ok", 1863.0, 0)])
    channels = [
        ChannelInfo(channel=1, bitrate_kbps=4096, recording=True),
        ChannelInfo(channel=2, bitrate_kbps=2048, recording=False),  # not recording: not counted
    ]
    # 1863 GB / (4096 kbps = 44.2 GB a day) ≈ 45 days
    assert retention_days(info, channels) == 45.2


def test_password_is_hidden_in_reports():
    # Passwords are percent-encoded in the address, so ":" and "@" in them never confuse the pattern.
    assert hide_password("rtsp://admin:se%3Acr%40t@10.0.0.5:554/x") == "rtsp://admin:***@10.0.0.5:554/x"


def test_onvif_probe_match():
    reply = """<?xml version="1.0"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery">
<s:Body><d:ProbeMatches><d:ProbeMatch>
<d:Scopes>onvif://www.onvif.org/type/video_encoder onvif://www.onvif.org/name/HIKVISION%20DS-2CD1023G0E onvif://www.onvif.org/hardware/DS-2CD1023G0E-I</d:Scopes>
<d:XAddrs>http://192.168.1.64/onvif/device_service http://[fe80::1]/onvif/device_service</d:XAddrs>
</d:ProbeMatch></d:ProbeMatches></s:Body></s:Envelope>"""
    info = parse_probe_match(reply)
    assert info["hardware"] == "DS-2CD1023G0E-I"
    assert info["name"] == "HIKVISION DS-2CD1023G0E"
    assert info["addresses"][0] == "http://192.168.1.64/onvif/device_service"
