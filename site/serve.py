"""Sert le site en local, sans cache : chaque modification est en ligne au rechargement suivant."""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8120
    root = Path(__file__).resolve().parent
    ThreadingHTTPServer(("127.0.0.1", port), partial(NoCache, directory=root)).serve_forever()
