import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _http import Base, tl


class handler(Base):
    def do_POST(self):
        recipe = self.body()
        def go():
            data, name = tl.build(recipe)
            self.send(200, data, "application/zip", {"Content-Disposition": f'attachment; filename="{name}"'})
        self.guard(go)
