"""Local dev server: serves public/ and routes /api/* to the same handlers Vercel runs.
Usage: python3 scripts/dev_server.py [port]   (set TYPELAB_LOCAL_DIR to work offline with local fonts)
"""
import os, sys, importlib.util
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = os.path.join(ROOT, "api")
sys.path.insert(0, API)
mods = {}
for name in ("catalogue", "info", "font", "model", "instance", "buildstyle", "extras"):
    spec = importlib.util.spec_from_file_location(name, os.path.join(API, name + ".py"))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); mods[name] = m.handler


class Dev(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=os.path.join(ROOT, "public"), **k)

    def route(self, method):
        p = self.path.split("?")[0]
        if p.startswith("/api/"):
            h = mods.get(p[5:].strip("/"))
            if not h:
                self.send_error(404); return True
            getattr(h, method)(self)
            return True
        return False

    def do_GET(self):
        if not self.route("do_GET"):
            super().do_GET()

    def do_POST(self):
        if not self.route("do_POST"):
            self.send_error(405)

    def log_message(self, *a):
        pass

for name, h in mods.items():  # give dev handler access to helper methods
    for attr in ("send", "send_gz", "query", "body", "guard"):
        setattr(Dev, attr, getattr(h, attr))

port = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
print(f"MRAD Type Lab on http://localhost:{port}")
ThreadingHTTPServer(("", port), Dev).serve_forever()
