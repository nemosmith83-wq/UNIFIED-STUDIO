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
from urllib.request import Request, build_opener, HTTPCookieProcessor
from http.cookiejar import CookieJar

PACKAGE = "com.unifiedstudio.localsd"
ACTIVITY = "com.unifiedstudio.android.MainActivity"
API_STATUS_URL = "http://127.0.0.1:18765/api/status"
SD_URL = "http://127.0.0.1:18766/"
STATUS_LOG = Path("/tmp/unified-studio-api-status.json")
LOGCAT = Path("/tmp/unified-studio-logcat.txt")
HTTP = build_opener(HTTPCookieProcessor(CookieJar()))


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
        with HTTP.open(url, timeout=timeout) as response:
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
    run(["adb", "forward", "tcp:18766", "tcp:8766"], timeout=30)

    # The app API is authenticated. Register a fresh CI-only account and retain
    # its HttpOnly cookie for the route and page checks below.
    registration = Request(
        "http://127.0.0.1:18765/api/auth/register",
        data=json.dumps({
            "username": "android_qa",
            "display_name": "Android QA",
            "password": "AndroidQa12345",
        }).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    # The in-app server starts after the Activity; adb forward accepts the TCP
    # connection before anything listens, so retry until the server answers.
    registration_body = None
    last_error = ""
    for _ in range(180):
        try:
            with HTTP.open(registration, timeout=15) as response:
                registration_body = json.loads(response.read().decode("utf-8"))
                if response.status == 200 and registration_body.get("success"):
                    break
                last_error = f"HTTP {response.status}: {registration_body}"
        except HTTPError as error:
            last_error = f"HTTP {error.code}: {error.read().decode('utf-8', errors='replace')[:500]}"
        except (URLError, TimeoutError, OSError, ValueError) as error:
            last_error = str(error)
        registration_body = None
        time.sleep(2)
    if registration_body is None:
        raise RuntimeError(f"App account registration never succeeded: {last_error}")
    api_code, api_body = wait_for_http(API_STATUS_URL, accepted={200})
    status_json = json.loads(api_body)
    if status_json.get("status") != "healthy":
        raise RuntimeError(f"Authenticated app API is unhealthy: {status_json}")
    STATUS_LOG.write_text(api_body, encoding="utf-8")
    print(f"Authenticated API status HTTP {api_code}: {api_body[:1000]}")

    root_code, root_body = http_status("http://127.0.0.1:18765/")
    if root_code != 200 or "Unified Studio" not in root_body:
        raise RuntimeError(f"Packaged frontend did not load: HTTP {root_code}")
    abi = run(["adb", "shell", "getprop", "ro.product.cpu.abi"], timeout=30).strip()
    sd_code = "skipped"
    try:
        sd_code, sd_body = wait_for_http(
            "http://127.0.0.1:18766/sdcpp/v1/models/status",
            accepted=set(range(200, 300)),
        )
        sd_status = json.loads(sd_body)
        if not isinstance(sd_status, dict) or "state" not in sd_status:
            raise RuntimeError(f"Stable Diffusion status endpoint returned invalid data: {sd_body[:500]}")
    except Exception as error:
        sd_log = subprocess.run(
            ["adb", "shell", "run-as", PACKAGE, "cat", "files/sd-server.log"],
            text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=30,
        ).stdout or ""
        print("---- sd-server.log ----\n" + sd_log[-4000:])
        if abi.startswith("arm64"):
            raise
        # The bundled sd-server is an arm64-only executable; an x86_64 CI emulator
        # cannot be relied on to run it. Report it instead of failing the job.
        print(f"::warning::Stable Diffusion engine not verified on {abi} emulator: {error}")
        sd_code = f"unverified on {abi}"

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
        try:
            tail = LOGCAT.read_text(encoding="utf-8").splitlines()[-200:]
            print("---- logcat tail ----\n" + "\n".join(tail), file=sys.stderr)
            print(subprocess.run(["adb", "shell", "ss", "-ltnp"], text=True,
                                 stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                 timeout=30).stdout, file=sys.stderr)
        except Exception:
            pass
        print(f"Android runtime smoke failed: {error}", file=sys.stderr)
        raise
