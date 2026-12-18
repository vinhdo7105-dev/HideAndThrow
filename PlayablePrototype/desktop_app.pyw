"""
Hide & Throw — Windowless Windows Desktop App Launcher (.pyw)
Starts or attaches to the combined HTTP + WebSocket server, opens the game in a
standalone borderless Chrome/Edge App window (no tabs/address bar, no CMD window),
and cleanly terminates the local server when the app window closes.
"""

import asyncio
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request

PROTO_DIR = os.path.dirname(os.path.abspath(__file__))
if PROTO_DIR not in sys.path:
    sys.path.insert(0, PROTO_DIR)

from online_server import HideAndThrowOnlineServer  # noqa: E402

BROWSER_CANDIDATES = [
    r"G:\VK Tools\Chrome\chrome.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"G:\VK Tools\Microsoft Edge\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft Edge\Application\msedge.exe",
]


def find_browser_exe():
    for path in BROWSER_CANDIDATES:
        if os.path.isfile(path):
            return path
    for name in ("chrome.exe", "msedge.exe"):
        found = shutil.which(name)
        if found:
            return found
    return None


def check_existing_server(port=8765):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/info", timeout=1.0) as resp:
            if resp.status == 200:
                data = json.loads(resp.read().decode("utf-8"))
                return isinstance(data, dict) and "port" in data
    except Exception:
        pass
    return False


def is_port_free(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.4)
        return s.connect_ex(("127.0.0.1", port)) != 0


class BackgroundOnlineServer:
    def __init__(self, preferred_port=8765):
        self.preferred_port = preferred_port
        self.port = None
        self.loop = None
        self.server_obj = None
        self.thread = None
        self._ready = threading.Event()
        self._error = None

    def start(self):
        bind_port = self.preferred_port if is_port_free(self.preferred_port) else 0

        def runner():
            try:
                self.loop = asyncio.new_event_loop()
                asyncio.set_event_loop(self.loop)
                self.server_obj = HideAndThrowOnlineServer(host="0.0.0.0", port=bind_port)
                self.loop.run_until_complete(self.server_obj.start())
                self.port = self.server_obj.port
                self._ready.set()
                self.loop.run_forever()
            except Exception as exc:
                self._error = exc
                self._ready.set()
            finally:
                if self.loop and self.server_obj and self.server_obj.server:
                    try:
                        self.loop.run_until_complete(self.server_obj.close())
                    except Exception:
                        pass
                if self.loop:
                    try:
                        self.loop.close()
                    except Exception:
                        pass

        self.thread = threading.Thread(target=runner, daemon=True)
        self.thread.start()
        self._ready.wait(timeout=8.0)
        if self._error:
            raise self._error
        if not self.port:
            raise RuntimeError("Timed out starting Hide & Throw server.")
        return self.port

    def stop(self):
        if self.loop and self.loop.is_running():
            self.loop.call_soon_threadsafe(self.loop.stop)
        if self.thread:
            self.thread.join(timeout=3.0)


def run_self_test():
    browser_exe = find_browser_exe()
    if not browser_exe:
        print("FAIL: Could not locate Chrome or Edge executable.", file=sys.stderr)
        return 1

    srv = BackgroundOnlineServer(preferred_port=0)
    try:
        port = srv.start()
        for path in ("/", "/api/info", "/Shared/arena_layout.json"):
            url = f"http://127.0.0.1:{port}{path}"
            with urllib.request.urlopen(url, timeout=4.0) as resp:
                if resp.status != 200:
                    print(f"FAIL: {url} returned status {resp.status}", file=sys.stderr)
                    return 1
                _ = resp.read()
        print(f"SELF-TEST OK: port={port}, browser={browser_exe}")
        return 0
    finally:
        srv.stop()


def launch_desktop_app():
    browser_exe = find_browser_exe()
    if not browser_exe:
        raise RuntimeError("Chrome/Edge not found for standalone App Mode.")

    managed_server = None
    if check_existing_server(8765):
        port = 8765
    else:
        managed_server = BackgroundOnlineServer(preferred_port=8765)
        port = managed_server.start()

    local_app_data = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    profile_dir = os.path.join(local_app_data, "HideAndThrowApp", "Profile")
    os.makedirs(profile_dir, exist_ok=True)

    app_url = f"http://127.0.0.1:{port}/"
    cmd = [
        browser_exe,
        f"--app={app_url}",
        f"--user-data-dir={profile_dir}",
        "--window-size=1280,760",
        "--no-first-run",
        "--no-default-browser-check",
    ]

    try:
        proc = subprocess.Popen(cmd, cwd=PROTO_DIR)
        proc.wait()
    finally:
        if managed_server is not None:
            managed_server.stop()


def main():
    if "--self-test" in sys.argv:
        return run_self_test()
    launch_desktop_app()
    return 0


if __name__ == "__main__":
    sys.exit(main())
