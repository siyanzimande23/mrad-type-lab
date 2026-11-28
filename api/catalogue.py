import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _http import Base, tl


class handler(Base):
    def do_GET(self):
        self.guard(lambda: self.send(200, tl.catalogue(), extra={"Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800"}))
