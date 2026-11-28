import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _http import Base, tl


class handler(Base):
    def do_GET(self):
        q = self.query()
        def go():
            data, fname, _ = tl.base_bytes(q["family"], q.get("file"))
            self.send(200, data, "font/ttf", {"Cache-Control": "public, s-maxage=2592000, max-age=86400", "X-Font-File": fname})
        self.guard(go)
