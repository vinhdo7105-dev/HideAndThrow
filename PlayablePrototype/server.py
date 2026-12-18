"""
Lightweight local HTTP server for Hide & Throw 3D Playable Prototype.
Serves both PlayablePrototype/ (at /) and Shared/ (at /Shared/) so the prototype
loads the exact same Shared/game_constants.json and Shared/arena_layout.json used by UE5.
"""

import http.server
import os
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
PROTO_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(PROTO_DIR, ".."))
SHARED_DIR = os.path.join(PROJECT_ROOT, "Shared")


class HideAndThrowHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
    }

    def translate_path(self, path):
        clean_path = path.split("?", 1)[0].split("#", 1)[0]
        if clean_path.startswith("/Shared/"):
            rel = clean_path[len("/Shared/"):].lstrip("/")
            return os.path.normpath(os.path.join(SHARED_DIR, rel))
        rel = clean_path.lstrip("/")
        if rel == "":
            rel = "index.html"
        return os.path.normpath(os.path.join(PROTO_DIR, rel))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format, *args):
        sys.stdout.write(f"[HideAndThrowServer] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    with ReusableTCPServer(("127.0.0.1", PORT), HideAndThrowHandler) as httpd:
        print(f"Hide & Throw 3D Prototype serving at http://127.0.0.1:{PORT}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")


if __name__ == "__main__":
    main()
