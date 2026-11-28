import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _http import Base, tl
import _model


class handler(Base):
    def do_POST(self):
        req = self.body()
        self.guard(lambda: self.send_gz(_model.build_style(req)))
