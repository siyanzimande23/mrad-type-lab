import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _http import Base, tl
import _model


class handler(Base):
    def do_GET(self):
        q = self.query()
        feats = [f for f in (q.get("features") or "").split(",") if f]
        self.guard(lambda: self.send_gz(_model.model(q.get("family", ""), q.get("file"), feats), "public, max-age=86400"))
