"""Font-level helpers for MRAD Type Lab.

All design geometry (proportions, weight, construction, terminals, corners, stencil...) lives in public/engine.js,
which runs live in the browser and also produces the exported outlines. This module only measures skeletons and
handles font-wide tables: kerning strength, line gap and vertical metrics.
"""
import unicodedata


def _simple(glyf, name):
    g = glyf[name]
    return g if (not g.isComposite() and g.numberOfContours > 0) else None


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


def add_pairs(font, pairs):
    """Designer's own kerning pairs ([{l, r, v}] in units per 1000), added on top of any kerning the font already has."""
    cmap = font.getBestCmap() or {}
    k = font["head"].unitsPerEm / 1000.0
    vals = {}
    for p in pairs or []:
        try:
            a, b, v = cmap.get(ord(p["l"])), cmap.get(ord(p["r"])), int(round(float(p["v"]) * k))
        except (KeyError, TypeError, ValueError):
            continue
        if a and b and v:
            vals[(a, b)] = vals.get((a, b), 0) + v
    if not vals:
        return 0
    if "GPOS" not in font:
        from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
        body = "\n".join(f"  pos \\{a} \\{b} {v};" for (a, b), v in vals.items())
        fea = f"languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nfeature kern {{\n{body}\n}} kern;\n"
        addOpenTypeFeaturesFromString(font, fea)
        return len(vals)
    from fontTools.otlLib import builder as otl
    from fontTools.ttLib.tables import otTables as ot
    gpos = font["GPOS"].table
    pairs_map = {ab: (otl.buildValue({"XAdvance": v}), None) for ab, v in vals.items()}
    subtables = otl.buildPairPosGlyphs(pairs_map, font.getReverseGlyphMap())
    lookup = otl.buildLookup(subtables)
    if gpos.LookupList is None:
        gpos.LookupList = ot.LookupList()
        gpos.LookupList.Lookup = []
    gpos.LookupList.Lookup.append(lookup)
    gpos.LookupList.LookupCount = len(gpos.LookupList.Lookup)
    idx = gpos.LookupList.LookupCount - 1
    recs = [fr for fr in (gpos.FeatureList.FeatureRecord if gpos.FeatureList else []) if fr.FeatureTag == "kern"]
    if recs:
        for fr in recs:
            fr.Feature.LookupListIndex.append(idx)
            fr.Feature.LookupCount = len(fr.Feature.LookupListIndex)
    else:
        if gpos.FeatureList is None:
            gpos.FeatureList = ot.FeatureList()
            gpos.FeatureList.FeatureRecord = []
        fr = ot.FeatureRecord()
        fr.FeatureTag = "kern"
        fr.Feature = ot.Feature()
        fr.Feature.FeatureParams = None
        fr.Feature.LookupListIndex = [idx]
        fr.Feature.LookupCount = 1
        gpos.FeatureList.FeatureRecord.append(fr)
        gpos.FeatureList.FeatureCount = len(gpos.FeatureList.FeatureRecord)
        fi = gpos.FeatureList.FeatureCount - 1
        if gpos.ScriptList is None or not gpos.ScriptList.ScriptRecord:
            gpos.ScriptList = ot.ScriptList()
            sr = ot.ScriptRecord()
            sr.ScriptTag = "DFLT"
            sr.Script = ot.Script()
            sr.Script.LangSysRecord = []
            sr.Script.LangSysCount = 0
            sr.Script.DefaultLangSys = ot.LangSys()
            sr.Script.DefaultLangSys.LookupOrder = None
            sr.Script.DefaultLangSys.ReqFeatureIndex = 0xFFFF
            sr.Script.DefaultLangSys.FeatureIndex = []
            gpos.ScriptList.ScriptRecord = [sr]
            gpos.ScriptList.ScriptCount = 1
        for sr in gpos.ScriptList.ScriptRecord:
            lss = [sr.Script.DefaultLangSys] + [r.LangSys for r in sr.Script.LangSysRecord]
            for ls in lss:
                if ls is not None:
                    ls.FeatureIndex.append(fi)
                    ls.FeatureCount = len(ls.FeatureIndex)
    return len(vals)
