"""MRAD Type Lab outline engine: real changes to TrueType outlines, applied to a static instance.

All amounts are in units per 1000 em and scaled to the font's own units-per-em.
Composite glyphs (accented letters) follow their base letters: their advances and mark positions are kept in step.
"""
import math, unicodedata
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables import ttProgram


def _simple(glyf, name):
    g = glyf[name]
    return g if (not g.isComposite() and g.numberOfContours > 0) else None


def _contours(g):
    s = 0
    for e in g.endPtsOfContours:
        yield s, e
        s = e + 1


def _strip_hints(g):
    if hasattr(g, "program"):
        g.program = ttProgram.Program()
        g.program.fromBytecode(b"")


def _commit(font, name, coords, flags=None, ends=None):
    glyf = font["glyf"]
    g = glyf[name]
    g.coordinates = GlyphCoordinates(coords)
    if flags is not None:
        g.flags = bytearray(flags)
    if ends is not None:
        g.endPtsOfContours = ends
    _strip_hints(g)
    g.recalcBounds(glyf)


class Ctx:
    """Shared facts about the font, measured once."""

    def __init__(self, font):
        self.font = font
        self.glyf = font["glyf"]
        self.upm = font["head"].unitsPerEm
        self.k = self.upm / 1000.0
        cmap = font.getBestCmap()
        self.cmap = cmap
        rev = {}
        for cp, g in cmap.items():
            rev.setdefault(g, cp)
        self.rev = rev
        order = font.getGlyphOrder()

        def cat(g):
            cp = rev.get(g)
            if cp is None:
                base = g.split(".")[0]
                cp = rev.get(base)
            return unicodedata.category(chr(cp)) if cp is not None else ""

        self.lower = [g for g in order if cat(g) == "Ll"]
        self.upper = [g for g in order if cat(g) in ("Lu", "Lt")]
        self.figures = [g for g in order if cat(g) == "Nd"]
        self.letters = set(self.lower + self.upper)

        def top(ch, fallback):
            g = cmap.get(ord(ch))
            if g and _simple(self.glyf, g):
                return self.glyf[g].yMax
            return fallback

        def bottom(ch, fallback):
            g = cmap.get(ord(ch))
            if g and _simple(self.glyf, g):
                return self.glyf[g].yMin
            return fallback

        os2 = font["OS/2"]
        self.xh = getattr(os2, "sxHeight", 0) or top("x", 500 * self.k)
        self.cap = getattr(os2, "sCapHeight", 0) or top("H", 700 * self.k)
        self.asc = top("d", self.cap)
        self.desc = bottom("p", -200 * self.k)
        self.fig = top("8", self.cap)
        self.adv_delta = {}

    def bump_advance(self, name, delta):
        if not delta:
            return
        adv, lsb = self.font["hmtx"][name]
        if adv == 0:
            return
        self.font["hmtx"][name] = (max(0, int(round(adv + delta))), lsb)
        self.adv_delta[name] = self.adv_delta.get(name, 0) + delta

    def sync_composites(self):
        """Composite glyphs take their base letter's advance change; lsb follows bounds."""
        hmtx = self.font["hmtx"]
        for name in self.font.getGlyphOrder():
            g = self.glyf[name]
            if not g.isComposite():
                continue
            base = g.components[0].glyphName
            d = self.adv_delta.get(base, 0)
            if d and name not in self.adv_delta:
                adv, lsb = hmtx[name]
                if adv:
                    hmtx[name] = (max(0, int(round(adv + d))), lsb)
            g.recalcBounds(self.glyf)
        self.adv_delta = {}
        self.fix_lsb()

    def fix_lsb(self):
        hmtx = self.font["hmtx"]
        for name in self.font.getGlyphOrder():
            g = self.glyf[name]
            if g.numberOfContours != 0 or g.isComposite():
                if not hasattr(g, "xMin"):
                    g.recalcBounds(self.glyf)
                adv, _ = hmtx[name]
                hmtx[name] = (adv, getattr(g, "xMin", 0))


# ---------- proportions ----------

def _shift_zone_y(ctx, names, zones):
    """zones: list of (threshold, delta, seam). Points above a threshold move by delta (soft seam below it)."""
    for n in names:
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        out = []
        for x, y in g.coordinates:
            dy = 0.0
            for thr, delta, seam in zones:
                if not delta:
                    continue
                if y >= thr:
                    dy += delta
                elif y > thr - seam:
                    dy += delta * (y - (thr - seam)) / seam
            out.append((x, round(y + dy)))
        _commit(ctx.font, n, out)


def _shift_desc(ctx, names, delta):
    """Make descenders deeper (positive delta) or shorter."""
    if not delta:
        return
    thr = ctx.desc * 0.45  # negative number
    seam = abs(ctx.desc) * 0.25 + 1
    for n in names:
        g = _simple(ctx.glyf, n)
        if not g or g.yMin > thr:
            continue
        out = []
        for x, y in g.coordinates:
            if y <= thr:
                y2 = y - delta
            elif y < thr + seam:
                y2 = y - delta * ((thr + seam) - y) / seam
            else:
                y2 = y
            out.append((x, round(y2)))
        _commit(ctx.font, n, out)


def _raise_marks(ctx, names, above, delta):
    """In accented composites, move accent components that sit above `above` by delta."""
    if not delta:
        return
    for n in ctx.font.getGlyphOrder():
        g = ctx.glyf[n]
        if not g.isComposite() or g.components[0].glyphName not in names:
            continue
        for c in g.components[1:]:
            mg = ctx.glyf[c.glyphName]
            if not hasattr(mg, "yMin"):
                mg.recalcBounds(ctx.glyf)
            if getattr(mg, "yMin", 0) + c.y >= above * 0.6:
                c.y = int(round(c.y + delta))


def proportions(ctx, p):
    k = ctx.k
    dxh, dcap, dasc, ddesc, dfig = (float(p.get(key, 0)) * k for key in ("xh", "cap", "asc", "desc", "fig"))
    seam = 60 * k
    if dxh or dasc:
        mid_asc = (ctx.xh + ctx.asc) / 2
        _shift_zone_y(ctx, ctx.lower, [(ctx.xh * 0.5, dxh, seam), (mid_asc, dasc, seam)])
        _raise_marks(ctx, set(ctx.lower), ctx.xh, dxh)
    if dcap:
        _shift_zone_y(ctx, ctx.upper, [(ctx.cap * 0.5, dcap, seam)])
        _raise_marks(ctx, set(ctx.upper), ctx.cap, dcap)
    if dfig:
        _shift_zone_y(ctx, ctx.figures, [(ctx.fig * 0.5, dfig, seam)])
    if ddesc:
        _shift_desc(ctx, ctx.lower, ddesc)
    os2 = ctx.font["OS/2"]
    if dxh and getattr(os2, "sxHeight", 0):
        os2.sxHeight = int(round(os2.sxHeight + dxh))
    if dcap and getattr(os2, "sCapHeight", 0):
        os2.sCapHeight = int(round(os2.sCapHeight + dcap))


def width(ctx, amount, names=None):
    """Widen or narrow letters by moving the right-hand side of each glyph; stems keep their thickness."""
    d = float(amount) * ctx.k
    if not d:
        return
    names = names or (ctx.lower + ctx.upper + ctx.figures)
    for n in names:
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        xs = [p[0] for p in g.coordinates]
        lo, hi = min(xs), max(xs)
        mid, span = (lo + hi) / 2, max(1, hi - lo)
        band = span * 0.18
        out = []
        for x, y in g.coordinates:
            t = max(-1.0, min(1.0, (x - mid) / band))
            out.append((round(x + d / 2 + t * d / 2), y))
        _commit(ctx.font, n, out)
        ctx.bump_advance(n, d)


# ---------- weight and stroke ----------

def weight(ctx, vx, vy):
    """Thicken (positive) or thin (negative) strokes. vx = vertical stems, vy = horizontal strokes: their ratio is contrast."""
    xs, ys = max(0.0, float(vx)) * ctx.k, max(0.0, float(vy)) * ctx.k  # add weight only: use the Weight axis to go lighter
    if not xs and not ys:
        return
    for n in ctx.font.getGlyphOrder():
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        c = list(g.coordinates)
        out = list(c)
        side = _ink_side(g)
        for s, e in _contours(g):
            pts = c[s:e + 1]
            m = len(pts)
            if m < 3:
                continue
            for i in range(m):
                p, a, b = pts[i], pts[i - 1], pts[(i + 1) % m]
                d1 = (p[0] - a[0], p[1] - a[1])
                d2 = (b[0] - p[0], b[1] - p[1])
                l1 = math.hypot(*d1) or 1
                l2 = math.hypot(*d2) or 1
                n1 = (d1[1] / l1, -d1[0] / l1)
                n2 = (d2[1] / l2, -d2[0] / l2)
                nx, ny = n1[0] + n2[0], n1[1] + n2[1]
                ln = math.hypot(nx, ny) or 1
                cosv = max(0.35, (n1[0] * n2[0] + n1[1] * n2[1] + 1) / 2)
                kk = 1 / math.sqrt(cosv)
                out[s + i] = (p[0] + side * nx / ln * xs * kk / 2, p[1] + side * ny / ln * ys * kk / 2)
        # Keep the drawn sidebearings: put the left edge back where it was and grow the advance by the extra ink width.
        ox = [p[0] for p in c]
        nx_ = [p[0] for p in out]
        dx = min(ox) - min(nx_)
        out = [(round(x + dx), round(y)) for x, y in out]
        _commit(ctx.font, n, out)
        ctx.bump_advance(n, (max(nx_) - min(nx_)) - (max(ox) - min(ox)))


# ---------- construction ----------

def tension(ctx, amount):
    """Positive pushes curves toward their corners (boxier, more geometric); negative relaxes them (rounder, softer)."""
    amount = float(amount)
    if not amount:
        return
    for n in ctx.font.getGlyphOrder():
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        c = list(g.coordinates)
        f = [x & 1 for x in g.flags]
        out = list(c)
        for s, e in _contours(g):
            m = e - s + 1
            for i in range(m):
                if f[s + i]:
                    continue
                p = c[s + i]
                a, b = c[s + (i - 1) % m], c[s + (i + 1) % m]
                if not f[s + (i - 1) % m]:
                    a = ((a[0] + p[0]) / 2, (a[1] + p[1]) / 2)
                if not f[s + (i + 1) % m]:
                    b = ((b[0] + p[0]) / 2, (b[1] + p[1]) / 2)
                mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                out[s + i] = (round(p[0] + (p[0] - mx) * amount), round(p[1] + (p[1] - my) * amount))
        _commit(ctx.font, n, out)


def _area(pts):
    a = 0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return a / 2


def _ink_side(g):
    """+1 when filled areas sit to the left of each contour's direction (CCW outers), -1 for TrueType's usual CW outers."""
    best = 0
    for s, e in _contours(g):
        a = _area(list(g.coordinates)[s:e + 1])
        if abs(a) > abs(best):
            best = a
    return 1 if best > 0 else -1


def _orientation(pts):
    a = 0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return 1 if a > 0 else -1


def round_corners(ctx, radius):
    r0 = float(radius) * ctx.k
    if r0 <= 0:
        return
    for n in ctx.font.getGlyphOrder():
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        coords, flags = list(g.coordinates), [x & 1 for x in g.flags]
        nc, nf, ne = [], [], []
        for s, e in _contours(g):
            pts, fl = coords[s:e + 1], flags[s:e + 1]
            m = len(pts)
            for i in range(m):
                p, on = pts[i], fl[i]
                if on and fl[i - 1] and fl[(i + 1) % m] and m >= 3:
                    pv, pn = pts[i - 1], pts[(i + 1) % m]
                    v1, v2 = (pv[0] - p[0], pv[1] - p[1]), (pn[0] - p[0], pn[1] - p[1])
                    l1, l2 = math.hypot(*v1), math.hypot(*v2)
                    if l1 > 1 and l2 > 1 and (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2) > -0.94:
                        r = min(r0, 0.45 * l1, 0.45 * l2)
                        if r >= 1:
                            nc += [(round(p[0] + v1[0] / l1 * r), round(p[1] + v1[1] / l1 * r)), p,
                                   (round(p[0] + v2[0] / l2 * r), round(p[1] + v2[1] / l2 * r))]
                            nf += [1, 0, 1]
                            continue
                nc.append(p)
                nf.append(on)
            ne.append(len(nc) - 1)
        _commit(ctx.font, n, nc, nf, ne)


def ink_traps(ctx, depth, size):
    """Cut notches into sharp inside corners (crotches), where strokes meet."""
    depth, size = float(depth) * ctx.k, float(size) * ctx.k
    if depth <= 0:
        return
    for n in ctx.font.getGlyphOrder():
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        coords, flags = list(g.coordinates), [x & 1 for x in g.flags]
        nc, nf, ne = [], [], []
        orient = _ink_side(g)
        for s, e in _contours(g):
            pts, fl = coords[s:e + 1], flags[s:e + 1]
            m = len(pts)
            for i in range(m):
                p, on = pts[i], fl[i]
                if on and m >= 3:
                    a, b = pts[i - 1], pts[(i + 1) % m]
                    v1, v2 = (a[0] - p[0], a[1] - p[1]), (b[0] - p[0], b[1] - p[1])
                    l1, l2 = math.hypot(*v1), math.hypot(*v2)
                    if l1 > 2 and l2 > 2:
                        u1, u2 = (v1[0] / l1, v1[1] / l1), (v2[0] / l2, v2[1] / l2)
                        cosang = u1[0] * u2[0] + u1[1] * u2[1]
                        cross = u1[0] * u2[1] - u1[1] * u2[0]
                        concave = cross * orient > 0
                        if concave and cosang > 0.1:  # only sharp joins (inside angle under ~85 degrees), like v, w, k, M and arches
                            w = min(size, 0.4 * l1, 0.4 * l2)
                            bx, by = u1[0] + u2[0], u1[1] + u2[1]
                            bl = math.hypot(bx, by) or 1
                            dd = depth * (0.6 + 0.4 * (cosang + 1))
                            q = (round(p[0] - bx / bl * dd), round(p[1] - by / bl * dd))
                            nc += [(round(p[0] + u1[0] * w), round(p[1] + u1[1] * w)), q,
                                   (round(p[0] + u2[0] * w), round(p[1] + u2[1] * w))]
                            nf += [1, 1, 1]
                            continue
                nc.append(p)
                nf.append(on)
            ne.append(len(nc) - 1)
        _commit(ctx.font, n, nc, nf, ne)


# ---------- posture ----------

def slant(ctx, degrees):
    deg = float(degrees)
    if not deg:
        return
    t = math.tan(math.radians(deg))
    for n in ctx.font.getGlyphOrder():
        g = _simple(ctx.glyf, n)
        if not g:
            continue
        _commit(ctx.font, n, [(round(x + y * t), y) for x, y in g.coordinates])
    for n in ctx.font.getGlyphOrder():
        g = ctx.glyf[n]
        if g.isComposite():
            for c in g.components:
                c.x = int(round(c.x + c.y * t))
    ctx.font["post"].italicAngle = -deg
    hhea = ctx.font["hhea"]
    hhea.caretSlopeRise, hhea.caretSlopeRun = 1000, int(round(t * 1000))


# ---------- spacing ----------

def sidebearings(ctx, percent):
    """Scale every glyph's built-in side spacing (100 = unchanged)."""
    f = float(percent) / 100.0
    if abs(f - 1) < 1e-3:
        return
    hmtx = ctx.font["hmtx"]
    shift = {}
    order = ctx.font.getGlyphOrder()
    for n in order:
        g = ctx.glyf[n]
        adv, _ = hmtx[n]
        if adv == 0 or g.numberOfContours == 0:
            continue
        if not hasattr(g, "xMin"):
            g.recalcBounds(ctx.glyf)
        lsb, rsb = g.xMin, adv - g.xMax
        dl, dr = lsb * (f - 1), rsb * (f - 1)
        shift[n] = int(round(dl))
        hmtx[n] = (max(0, int(round(adv + dl + dr))), hmtx[n][1])
    for n in order:
        g = ctx.glyf[n]
        if n in shift and not g.isComposite() and g.numberOfContours > 0:
            _commit(ctx.font, n, [(x + shift[n], y) for x, y in g.coordinates])
    for n in order:
        g = ctx.glyf[n]
        if g.isComposite() and n in shift:
            for c in g.components:
                c.x = int(c.x + shift[n] - shift.get(c.glyphName, 0))
            g.recalcBounds(ctx.glyf)
    ctx.fix_lsb()


def kerning(font, percent):
    f = float(percent) / 100.0
    if abs(f - 1) < 1e-3 or "GPOS" not in font:
        return
    t = font["GPOS"].table
    if not t.LookupList:
        return
    for lk in t.LookupList.Lookup:
        for st in lk.SubTable:
            if lk.LookupType == 9:
                st = st.ExtSubTable
            if getattr(st, "LookupType", lk.LookupType) != 2:
                continue
            vals = []
            if st.Format == 1:
                for ps in st.PairSet:
                    for pvr in ps.PairValueRecord:
                        vals += [pvr.Value1, getattr(pvr, "Value2", None)]
            elif st.Format == 2:
                for c1 in st.Class1Record:
                    for c2 in c1.Class2Record:
                        vals += [c2.Value1, getattr(c2, "Value2", None)]
            for v in vals:
                if v is not None and getattr(v, "XAdvance", None):
                    v.XAdvance = int(round(v.XAdvance * f))


def line_spacing(font, gap):
    if gap is None or gap == "":
        return
    k = font["head"].unitsPerEm / 1000.0
    g = int(round(float(gap) * k))
    font["hhea"].lineGap = g
    font["OS/2"].sTypoLineGap = g
    font["OS/2"].fsSelection |= 1 << 7


def fit_vertical_metrics(font):
    """Grow ascent/descent so taller ascenders or deeper descenders never clip."""
    glyf = font["glyf"]
    ymax, ymin = 0, 0
    for n in font.getGlyphOrder():
        g = glyf[n]
        if g.numberOfContours != 0 or g.isComposite():
            g.recalcBounds(glyf)
            ymax, ymin = max(ymax, getattr(g, "yMax", 0)), min(ymin, getattr(g, "yMin", 0))
    os2 = font["OS/2"]
    os2.usWinAscent = max(os2.usWinAscent, int(ymax))
    os2.usWinDescent = max(os2.usWinDescent, int(-ymin))
    font["head"].yMax, font["head"].yMin = int(ymax), int(ymin)


# ---------- the whole pass ----------

def apply(font, fam, style, skin):
    """Run every outline change in a fixed order. Returns a list of what changed, for the README."""
    if "glyf" not in font:
        return ["Outline changes skipped: this skeleton uses CFF outlines."]
    try:
        from fontTools.ttLib.removeOverlaps import removeOverlaps
        removeOverlaps(font)  # static fonts should have no overlapping contours; it also exposes the real joins
    except Exception:
        pass
    ctx = Ctx(font)
    done = []
    if any(float(fam.get(k, 0) or 0) for k in ("xh", "cap", "asc", "desc", "fig")):
        proportions(ctx, fam)
        done.append("proportions")
    if float(fam.get("width", 0) or 0):
        width(ctx, fam["width"])
        done.append("width")
    if float(style.get("vx", 0) or 0) or float(style.get("vy", 0) or 0):
        weight(ctx, style.get("vx", 0), style.get("vy", 0))
        try:
            from fontTools.ttLib.removeOverlaps import removeOverlaps
            removeOverlaps(font)
        except Exception:
            pass
        done.append("weight and contrast")
    if float(style.get("tension", 0) or 0):
        tension(ctx, style["tension"])
        done.append("curve tension")
    if float(skin.get("corner", 0) or 0):
        round_corners(ctx, skin["corner"])
        done.append("corners")
    if float(skin.get("trapDepth", 0) or 0):
        ink_traps(ctx, skin["trapDepth"], skin.get("trapSize", 24))
        done.append("ink traps")
    if float(style.get("slant", 0) or 0):
        slant(ctx, style["slant"])
        done.append("slant")
    ctx.sync_composites()
    if float(style.get("sb", 100) or 100) != 100:
        sidebearings(ctx, style["sb"])
        done.append("sidebearings")
    kerning(font, style.get("kern", 100) or 100)
    line_spacing(font, fam.get("lineGap"))
    fit_vertical_metrics(font)
    return done
