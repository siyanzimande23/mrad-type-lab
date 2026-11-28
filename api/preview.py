import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _http import Base, tl


class handler(Base):
    def do_POST(self):
        req = self.body()
        self.guard(lambda: self.send(200, tl.preview(req), "font/woff2"))
