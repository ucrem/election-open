"""Serve the exported site for Playwright."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class StaticServer(ThreadingHTTPServer):
    # Parallel browsers can request more assets than the default accept queue.
    request_queue_size = 128


if __name__ == "__main__":
    directory = Path(__file__).resolve().parents[1] / "out"
    handler = partial(SimpleHTTPRequestHandler, directory=directory)
    with StaticServer(("127.0.0.1", 4183), handler) as server:
        server.serve_forever()
