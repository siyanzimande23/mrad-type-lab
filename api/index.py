"""Single entrypoint for Vercel: routes /api/<name> to the matching handler, and serves the site from public/."""
import os, sys, mimetypes, importlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from _http import Base  # noqa: E402

PUBLIC = os.path.join(os.path.dirname(HERE), "public")
ROUTES = {"catalogue", "info", "font", "model", "instance", "buildstyle", "extras"}


class handler(Base):
    def _route(self, method):
        path = self.path.split("?")[0]
        if path.startswith("/api/"):
            name = path[5:].strip("/")
            if name not in ROUTES:
                return self.send(404, {"error": "Not found"})
            mod = importlib.import_module(name)
            fn = getattr(mod.handler, method, None)
            if not fn:
                return self.send(405, {"error": "Method not allowed"})
            return fn(self)
        if method != "do_GET":
            return self.send(405, {"error": "Method not allowed"})
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        full = os.path.normpath(os.path.join(PUBLIC, rel))
        if not full.startswith(PUBLIC) or not os.path.isfile(full):
            return self.send(404, "Not found", "text/plain")
        with open(full, "rb") as f:
            data = f.read()
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if full.endswith(".woff2"):
            ctype = "font/woff2"
        self.send(200, data, ctype, {"Cache-Control": "public, max-age=3600"})

    def do_GET(self):
        self._route("do_GET")

    def do_POST(self):
        self._route("do_POST")
