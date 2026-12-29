# SPDX-License-Identifier: GPL-3.0-only
"""Local launcher for an extracted OIRP Web kit. Requires only Python 3."""
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# kit.py pins exactly the public site. Never serve files added by the user.
FILES = {}  # replaces at build time
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript",
         ".webmanifest": "application/manifest+json", ".png": "image/png",
         ".svg": "image/svg+xml", ".txt": "text/plain"}


def make_server(port=8765):
    root = Path(__file__).resolve().parent
    if not FILES:
        raise ValueError("Run serve.py from an extracted OIRP Web kit.")
    routes = {}
    for name, digest in FILES.items():
        path = root / name
        if not path.is_file() or path.resolve() != path:
            raise ValueError(f"Missing or linked file / 文件缺失或为链接 {name}")
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Extract the kit again / 请重新解压 {name}")
        mime = TYPES[path.suffix]
        routes["/" + name] = data, mime + ("; charset=utf-8" if mime.startswith("text/") else "")
    routes["/"] = routes["/index.html"]
    routes["/app/"] = routes["/app/index.html"]

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
                return self.send_error(403)
            route = self.path.partition("?")[0]
            if route == "/app":
                self.send_response(308)
                self.send_header("Location", "/app/")
                self.end_headers()
                return
            if route not in routes:
                return self.send_error(404)
            body, content_type = routes[route]
            self.send_response(200)
            # ZIP timestamps are deliberately identical between builds. Never
            # validate the worker by file date. Its own offline cache still works.
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            if self.command == "GET":
                self.wfile.write(body)

        do_HEAD = do_GET

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    try:
        with make_server() as httpd:
            print("OIRP  http://127.0.0.1:8765/app/   Ctrl+C", flush=True)
            httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    except (ValueError, OSError) as error:
        raise SystemExit(f"Could not start OIRP / 无法启动 OIRP — {error}") from None
