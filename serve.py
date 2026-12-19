"""Local preview server for the game folder. Sends no-store so the browser always loads fresh modules."""
import functools, http.server, os, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

port = int(os.environ.get("PORT") or (sys.argv[1] if len(sys.argv) > 1 else 8765))
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "game")
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=root)).serve_forever()
