"""Sert site/ sans cache, en direct : chaque page ouverte se recharge seule dès qu'un fichier de site/ change.

    python3 deploy/serve.py [port]    # 8120 par défaut
"""
import sys
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "site"

# Le direct : chaque page HTML reçoit ce script, qui écoute /__live et se recharge quand l'empreinte change.
LIVE = b'<script>(()=>{let v;const s=new EventSource("/__live");s.onmessage=(e)=>{if(v&&v!==e.data)location.reload();v=e.data}})()</script>'
stamp = "0"


def watch():
    """Empreinte de site/ : la date de modification la plus récente, relue deux fois par seconde."""
    global stamp
    while True:
        try:
            stamp = str(max(f.stat().st_mtime_ns for f in ROOT.rglob("*")))
        except (OSError, ValueError):
            pass
        time.sleep(0.5)


class Site(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path == "/__live":
            return self.live()
        file = Path(self.translate_path(path))
        if file.is_dir() and path.endswith("/"):
            file = file / "index.html"
        if file.suffix == ".html" and file.is_file():
            body = file.read_bytes().replace(b"</body>", LIVE + b"</body>", 1)
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def live(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        sent, beat = None, 0.0
        try:
            while True:
                if stamp != sent:
                    sent = stamp
                    self.wfile.write(f"data: {sent}\n\n".encode())
                    self.wfile.flush()
                elif time.monotonic() - beat > 15:
                    self.wfile.write(b": ok\n\n")
                    self.wfile.flush()
                    beat = time.monotonic()
                time.sleep(0.3)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def send_error(self, code, message=None, explain=None):
        page = ROOT / "404.html"
        if code != 404 or not page.is_file():
            return super().send_error(code, message, explain)
        body = page.read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def log_message(self, *args):
        pass


class Serveur(ThreadingHTTPServer):
    """Une page ouvre une vingtaine de connexions d'un coup ; la file par défaut (5) en refusait."""
    request_queue_size = 128


if __name__ == "__main__":
    threading.Thread(target=watch, daemon=True).start()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8120
    Serveur(("127.0.0.1", port), partial(Site, directory=ROOT)).serve_forever()
