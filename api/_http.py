import json, traceback, urllib.parse
from http.server import BaseHTTPRequestHandler
import _typelab as tl  # noqa


class Base(BaseHTTPRequestHandler):
    def send(self, code, body, ctype="application/json", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def query(self):
        return dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query))

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n) or b"{}"
        if (self.headers.get("Content-Encoding") or "").lower() == "gzip" or raw[:2] == b"\x1f\x8b":
            import gzip
            raw = gzip.decompress(raw)  # the browser compresses big outline uploads
        return json.loads(raw)

    def send_gz(self, obj, cache=None):
        import _model
        extra = {"Content-Encoding": "gzip"}
        if cache:
            extra["Cache-Control"] = cache
        self.send(200, _model.gz(obj), "application/json", extra)

    def guard(self, fn):
        try:
            fn()
        except tl.TypeLabError as e:
            self.send(400, {"error": str(e)})
        except Exception as e:  # noqa
            traceback.print_exc()
            self.send(500, {"error": "Something went wrong building that font. " + type(e).__name__})

    def log_message(self, *a):
        pass
