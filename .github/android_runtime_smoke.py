#!/usr/bin/env python3
"""Install the ARM64 Unified Studio APK and verify its Android runtime endpoints."""
from __future__ import annotations

import json
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

PACKAGE = "com.unifiedstudio.localsd"
ACTIVITY = "com.unifiedstudio.android.MainActivity"
API_STATUS_URL = "http://127.0.0.1:18765/api/status"
SD_URL = "http://127.0.0.1:18766/"
STATUS_LOG = Path("/tmp/unified-studio-api-status.json")
LOGCAT = Path("/tmp/unified-studio-logcat.txt")


def run(command: list[str], *, timeout: int = 180) -> str:
    result = subprocess.run(command, text=True, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, timeout=timeout)
    output = result.stdout or ""
    if result.returncode:
        raise RuntimeError(
            f"Command failed ({result.returncode}): {' '.join(command)}\n{output}"
        )
    return output


def save_diagnostics() -> None:
    try:
        STATUS_LOG.parent.mkdir(parents=True, exist_ok=True)
        run(["adb", "logcat", "-d", "-t", "2000"], timeout=60)
        result = subprocess.run(["adb", "logcat", "-d", "-t", "2000"],
                                text=True, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, timeout=60)
        LOGCAT.write_text(result.stdout or "", encoding="utf-8")
    except Exception as error:
        print(f"Could not collect logcat: {error}", file=sys.stderr)


def http_status(url: str, timeout: int = 3) -> tuple[int, str]:
    try:
        with urlopen(url, timeout=timeout) as response:
            body = response.read().decode("utf-8", errors="replace")
            return response.status, body
    except HTTPError as error:
        return error.code, error.read().decode("utf-8", errors="replace")


def wait_for_http(url: str, *, accepted: set[int], attempts: int = 60) -> tuple[int, str]:
    last = (0, "")
    for _ in range(attempts):
        try:
            last = http_status(url)
            if last[0] in accepted:
                return last
        except (URLError, TimeoutError, OSError) as error:
            last = (0, str(error))
        time.sleep(1)
    raise RuntimeError(f"Endpoint did not respond as expected: {url}; last={last}")


def main() -> None:
    apks = sorted(Path("delivery").rglob("*.apk"))
    if len(apks) != 1 or not apks[0].is_file() or apks[0].stat().st_size == 0:
        raise RuntimeError(f"Expected one non-empty APK under delivery/, found: {apks}")
    apk = apks[0]
    print(f"Installing {apk} ({apk.stat().st_size} bytes)")
    run(["adb", "install", "-r", str(apk)], timeout=300)

    launch = run(["adb", "shell", "am", "start", "-W", "-n",
                  f"{PACKAGE}/{ACTIVITY}"], timeout=180)
    print(launch)
    match = re.search(r"TotalTime:\s*(\d+)", launch)
    if not match:
        raise RuntimeError(f"Android did not report Activity TotalTime:\n{launch}")
    total_ms = int(match.group(1))
    if total_ms > 120000:
        raise RuntimeError(f"Activity startup exceeded 120000 ms: {total_ms}")
    run(["adb", "shell", "pidof", PACKAGE], timeout=30)

    run(["adb", "forward", "tcp:18765", "tcp:8765"], timeout=30)
    api_code, api_body = wait_for_http(API_STATUS_URL, accepted=set(range(200, 400)))
    STATUS_LOG.write_text(api_body, encoding="utf-8")
    try:
        status_json = json.loads(api_body)
    except json.JSONDecodeError:
        status_json = None
    print(f"API status HTTP {api_code}: {api_body[:1000]}")

    run(["adb", "forward", "tcp:18766", "tcp:8766"], timeout=30)
    sd_code, _ = wait_for_http(SD_URL, accepted=set(range(100, 600)))
    if sd_code == 0:
        raise RuntimeError("Stable Diffusion local service did not respond")

    meminfo = run(["adb", "shell", "dumpsys", "meminfo", PACKAGE], timeout=60)
    pss_match = re.search(r"TOTAL PSS:\s*(\d+)", meminfo)
    pss_kb = pss_match.group(1) if pss_match else "unknown"
    logcat = run(["adb", "logcat", "-d", "-t", "2000"], timeout=60)
    LOGCAT.write_text(logcat, encoding="utf-8")
    if f"Process: {PACKAGE}, PID" in logcat:
        raise RuntimeError("Android logcat reports a fatal app process crash")

    print(
        f"ARM64 runtime smoke passed: Activity TotalTime={total_ms} ms; "
        f"PSS={pss_kb} KB; API HTTP={api_code}; SD HTTP={sd_code}; "
        f"status JSON={'valid' if status_json is not None else 'non-JSON'}."
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        save_diagnostics()
        print(f"Android runtime smoke failed: {error}", file=sys.stderr)
        raise
