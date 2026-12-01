"""Font data for the browser engine, and fonts built from the browser engine's outlines.

The design geometry lives in one place: public/engine.js. It runs live in the browser while you drag, and the same
code produces the outlines that are exported. Python's job is the font factory around it:
  model()        the skeleton as editable data: outlines, variation deltas (for live axis dragging), kerning, metrics
  instance()     overlap-free outlines at one axis setting (what the engine edits, for preview and export)
  build_style()  write the engine's outlines into a real font: spacing, kerning, naming, TTF, OTF, WOFF2
  extras()       licence, README, specimen and recipe for the download
"""
import io, re, json, gzip, base64, unicodedata
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates, GlyphComponent
import _typelab as tl
import _shape

PREVIEW_CODES = (list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) +
                 [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2030, 0x20AC, 0x2122,
                  0x2190, 0x2191, 0x2192, 0x2193, 0x2197, 0x2198, 0x2212, 0x00A5, 0x00A2])


def _subset(font, codes, keep_gpos=True):
    from fontTools import subset
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.glyph_names = True
    opts.hinting = False
    if not keep_gpos:
        opts.drop_tables += ["GPOS"]
    s = subset.Subsetter(opts)
    s.populate(unicodes=codes)
    s.subset(font)


def _classes(font):
    """Which glyphs are lowercase, capitals, figures or marks, so the engine knows which zones apply."""
    cmap = font.getBestCmap()
    rev = {}
    for cp, g in cmap.items():
        rev.setdefault(g, cp)
    out = {}
    for g in font.getGlyphOrder():
        cp = rev.get(g)
        if cp is None:
            cp = rev.get(g.split(".")[0])
        if cp is None:
            # alternates such as a.ss01 or uni0061.alt: guess from the name
            base = g.split(".")[0]
            if len(base) == 1:
                cp = ord(base)
        cat = unicodedata.category(chr(cp)) if cp is not None else ""
        out[g] = {"Ll": "l", "Lu": "u", "Lt": "u", "Nd": "f", "Mn": "m", "Sk": "m"}.get(cat, "o")
        if cat == "" and ("comb" in g or g.endswith(".case")):
            out[g] = "m"
    return out


def _metrics(font):
    c = _shape.Ctx(font)
    hh = font["hhea"]
    return {"xh": round(c.xh), "cap": round(c.cap), "asc": round(c.asc), "desc": round(c.desc), "fig": round(c.fig),
            "ascender": hh.ascent, "descender": hh.descent}


def _glyph_json(font, name):
    glyf = font["glyf"]
    g = glyf[name]
    adv = font["hmtx"][name][0]
    if g.isComposite():
        comps = []
        for c in g.components:
            if hasattr(c, "transform"):
                return None  # scaled or flipped components: the caller decomposes these
            comps.append([c.glyphName, int(c.x), int(c.y)])
        return {"a": adv, "k": comps}
    if g.numberOfContours <= 0:
        return {"a": adv, "p": [], "e": []}
    pts = []
    for (x, y), f in zip(g.coordinates, g.flags):
        pts += [int(round(x)), int(round(y)), f & 1]
    return {"a": adv, "p": pts, "e": list(g.endPtsOfContours)}


def _decompose(font, name):
    """Turn a transformed composite (a rotated comma used as a quote, mirrored arrows) into a simple glyph."""
    glyf = font["glyf"]
    coords, ends, flags = glyf[name].getCoordinates(glyf)  # resolves components and their transforms
    g = Glyph()
    g.numberOfContours = len(ends)
    g.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in coords])
    g.endPtsOfContours = list(ends)
    g.flags = bytearray(f & 1 for f in flags)
    from fontTools.ttLib.tables import ttProgram
    g.program = ttProgram.Program()
    g.program.fromBytecode(b"")
    glyf[name] = g
    g.recalcBounds(glyf)


def _kerning(font, names):
    """Pair kerning between the given glyphs, from the skeleton's default instance."""
    out = {}
    if "GPOS" not in font:
        return out
    t = font["GPOS"].table
    if not t.FeatureList or not t.LookupList:
        return out
    idx = set()
    for fr in t.FeatureList.FeatureRecord:
        if fr.FeatureTag == "kern":
            idx.update(fr.Feature.LookupListIndex)
    names = set(names)
    for i in sorted(idx):
        lk = t.LookupList.Lookup[i]
        for st in lk.SubTable:
            if lk.LookupType == 9:
                st = st.ExtSubTable
            if getattr(st, "LookupType", lk.LookupType) != 2:
                continue
            cov = [g for g in st.Coverage.glyphs]
            if st.Format == 1:
                for g1, ps in zip(cov, st.PairSet):
                    if g1 not in names:
                        continue
                    for pvr in ps.PairValueRecord:
                        v = getattr(pvr.Value1, "XAdvance", 0) if pvr.Value1 else 0
                        if v and pvr.SecondGlyph in names:
                            out.setdefault(g1, {}).setdefault(pvr.SecondGlyph, v)
            elif st.Format == 2:
                cd1, cd2 = st.ClassDef1.classDefs, st.ClassDef2.classDefs
                right_by_class = {}
                for g in names:
                    right_by_class.setdefault(cd2.get(g, 0), []).append(g)
                for g1 in cov:
                    if g1 not in names:
                        continue
                    rec = st.Class1Record[cd1.get(g1, 0)]
                    for c2, r2 in enumerate(rec.Class2Record):
                        v = getattr(r2.Value1, "XAdvance", 0) if r2.Value1 else 0
                        if not v:
                            continue
                        for g2 in right_by_class.get(c2, []):
                            out.setdefault(g1, {}).setdefault(g2, v)
    return out


def _prepare(base, features, codes, keep_gpos):
    font = tl.open_font(base)
    tl.bake_features(font, features)
    _subset(font, codes, keep_gpos)
    return font


def _axes(font):
    if "fvar" not in font:
        return [], {}
    axes = [{"tag": a.axisTag, "min": a.minValue, "def": a.defaultValue, "max": a.maxValue} for a in font["fvar"].axes]
    avar = {}
    if "avar" in font:
        for tag, seg in font["avar"].segments.items():
            if seg and any(abs(k - v) > 1e-6 for k, v in seg.items()):
                avar[tag] = sorted([round(k, 5), round(v, 5)] for k, v in seg.items())
    return axes, avar


def model(family, filename=None, features=()):
    """The skeleton for live editing: default outlines plus every variation delta, so axes move smoothly in the browser."""
    base, fname, m = tl.base_bytes(family, filename)
    font = _prepare(base, list(features), PREVIEW_CODES, keep_gpos=True)
    cmap = font.getBestCmap()
    ascii_glyphs = {cmap[c] for c in range(0x20, 0x7F) if c in cmap}
    kern = _kerning(font, ascii_glyphs)
    if "GPOS" in font:
        del font["GPOS"]
    glyf = font["glyf"] if "glyf" in font else None
    if glyf is None:
        raise tl.TypeLabError("This skeleton uses CFF outlines, which the Lab can't reshape yet. Pick a TrueType skeleton.")
    axes, avar = _axes(font)
    gvar = font["gvar"].variations if "gvar" in font else {}
    hm = font["hmtx"].metrics
    vm = font["vmtx"].metrics if "vmtx" in font else None
    glyphs = {}
    for name in font.getGlyphOrder():
        gj = _glyph_json(font, name)
        if gj is None:
            continue  # transformed composites come from the instance outlines instead
        tvs = gvar.get(name)
        if tvs:
            coords, ctrl = glyf._getCoordinatesAndControls(name, hm, vm)
            deltas = []
            for tv in tvs:
                tv.calcInferredDeltas(coords, ctrl.endPts)
                flat = []
                for d in tv.coordinates:
                    dx, dy = d if d is not None else (0, 0)
                    flat += [round(dx), round(dy)]
                if any(flat):
                    deltas.append({"r": [[t, round(s, 4), round(p, 4), round(e, 4)] for t, (s, p, e) in tv.axes.items()], "d": flat})
            if deltas:
                gj["v"] = deltas
        glyphs[name] = gj
    data = {"family": family, "upm": font["head"].unitsPerEm, "axes": axes, "avar": avar,
            "cmap": {str(k): v for k, v in cmap.items()}, "cls": _classes(font), "glyphs": glyphs, "kern": kern,
            "metrics": _metrics(tl.instantiate(font, {}) if "fvar" in font else font)}
    return data


def instance(req):
    """Overlap-free outlines at one axis setting. full=True gives the whole export character set."""
    base, fname, m = tl.base_bytes(req["family"], req.get("file"))
    codes = tl.LATIN_EXT if req.get("full") else PREVIEW_CODES
    font = _prepare(base, req.get("features") or [], codes, keep_gpos=False)
    font = tl.instantiate(font, {k: float(v) for k, v in (req.get("axes") or {}).items()})
    _clean(font)
    glyphs = {}
    for name in font.getGlyphOrder():
        gj = _glyph_json(font, name)
        if gj is None:
            _decompose(font, name)
            gj = _glyph_json(font, name)
        glyphs[name] = gj
    return {"upm": font["head"].unitsPerEm, "glyphs": glyphs, "cls": _classes(font), "metrics": _metrics(font),
            "cmap": {str(k): v for k, v in font.getBestCmap().items()}}


def _clean(font):
    from fontTools.ttLib.removeOverlaps import removeOverlaps
    try:
        removeOverlaps(font, ignoreErrors=True)
    except Exception:
        pass


# ---------- building from the engine's outlines ----------

def _set_simple(glyf, name, pts, ends):
    g = Glyph()
    if not pts:
        g.numberOfContours = 0
        glyf[name] = g
        return
    g.numberOfContours = len(ends)
    g.coordinates = GlyphCoordinates([(pts[i], pts[i + 1]) for i in range(0, len(pts), 3)])
    g.flags = bytearray(pts[i + 2] & 1 for i in range(0, len(pts), 3))
    g.endPtsOfContours = list(ends)
    from fontTools.ttLib.tables import ttProgram
    g.program = ttProgram.Program()
    g.program.fromBytecode(b"")
    glyf[name] = g
    g.recalcBounds(glyf)


def _set_composite(glyf, name, comps):
    g = Glyph()
    g.numberOfContours = -1
    g.components = []
    for gname, x, y in comps:
        c = GlyphComponent()
        c.glyphName, c.x, c.y, c.flags = gname, int(round(x)), int(round(y)), 0x4  # ROUND_XY_TO_GRID
        g.components.append(c)
    glyf[name] = g


def _stencil(font, slits):
    """Cut the engine's stencil gaps out of the outlines with boolean geometry."""
    import pathops
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.pens.cu2quPen import Cu2QuPen
    glyf = font["glyf"]
    gs = font.getGlyphSet()
    for name, polys in slits.items():
        if name not in glyf or not polys or glyf[name].isComposite():
            continue
        shape = pathops.Path()
        gs[name].draw(shape.getPen())
        cut = pathops.Path()
        pen = cut.getPen()
        for poly in polys:
            pen.moveTo(tuple(poly[0]))
            for p in poly[1:]:
                pen.lineTo(tuple(p))
            pen.closePath()
        res = pathops.op(shape, cut, pathops.PathOp.DIFFERENCE, fix_winding=True)
        tt = TTGlyphPen(None)
        res.draw(Cu2QuPen(tt, 1.0, reverse_direction=False))
        glyf[name] = tt.glyph()
        glyf[name].recalcBounds(glyf)


def _dropout(font):
    """Unhinted fonts still need smart dropout control so small sizes don't lose thin strokes (what gftools fix-nonhinting does)."""
    from fontTools.ttLib import newTable
    from fontTools.ttLib.tables import ttProgram
    for t in ("fpgm", "cvt ", "hdmx", "LTSH", "VDMX"):
        if t in font:
            del font[t]
    prep = newTable("prep")
    prep.program = ttProgram.Program()
    prep.program.fromAssembly(["PUSHW[ ]", "511", "SCANCTRL[ ]", "PUSHB[ ]", "4", "SCANTYPE[ ]"])
    font["prep"] = prep
    gasp = newTable("gasp")
    gasp.version, gasp.gaspRange = 1, {0xFFFF: 0x000F}
    font["gasp"] = gasp
    font["head"].flags |= 1 << 3


def _decode(body):
    return body if isinstance(body, dict) else json.loads(body)


def check_name(recipe, lic, family, blank=False):
    new_name = (recipe.get("familyName") or "").strip()
    if not new_name or len(new_name) > 40 or not re.match(r"^[A-Za-z0-9 ]+$", new_name):
        raise tl.TypeLabError("Give the family a name: letters, numbers and spaces, up to 40 characters.")
    if not blank and new_name.lower() == family.lower():
        raise tl.TypeLabError("Give it a new name: it can't keep the original font's name.")
    for r in lic["rfn"]:
        if r.lower() in new_name.lower():
            raise tl.TypeLabError(f'The new name can\'t contain "{r}": it is the original font\'s reserved name.')
    return new_name


def _meta(recipe, src, family):
    meta = {"family": family, "copyright": (src["name"].getDebugName(0) or "") if src else "", "designer": (src["name"].getDebugName(9) or "") if src else ""}
    m2 = recipe.get("meta") or {}
    by = re.sub(r"[^A-Za-z0-9 ,.'-]", "", str(m2.get("designer", "")))[:60].strip()
    if by:
        meta["by"] = by
    version = str(m2.get("version") or "0.100")
    if not re.match(r"^\d{1,3}\.\d{3}$", version):
        raise tl.TypeLabError("Version should look like 1.000 or 0.200.")
    return meta, version


def _blank_font(out, upm=1000):
    """A new font from the editor's drawings alone (blank-canvas projects): no foundation involved."""
    from fontTools.fontBuilder import FontBuilder
    M = out.get("metrics") or {}
    asc, desc = int(M.get("ascender", 900)), int(M.get("descender", -250))
    glyphs = out.get("glyphs") or {}
    order = [".notdef"] + [n for n in glyphs if n != ".notdef"]
    fb = FontBuilder(upm, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({int(cp): n for cp, n in (out.get("cmap") or {}).items() if n in glyphs})
    from fontTools.ttLib.tables._g_l_y_f import Glyph as G
    built = {}
    for n in order:
        g = glyphs.get(n) or {"a": upm // 2, "p": [], "e": []}
        if n == ".notdef" and not g.get("p"):
            w = upm // 2  # a plain box, as fonts expect
            g = {"a": w, "p": [50, 0, 1, 50, 700, 1, w - 50, 700, 1, w - 50, 0, 1], "e": [3]}
        tmp = G()
        if g.get("p"):
            tmp.numberOfContours = len(g["e"])
            tmp.coordinates = GlyphCoordinates([(g["p"][i], g["p"][i + 1]) for i in range(0, len(g["p"]), 3)])
            tmp.flags = bytearray(g["p"][i + 2] & 1 for i in range(0, len(g["p"]), 3))
            tmp.endPtsOfContours = list(g["e"])
            from fontTools.ttLib.tables import ttProgram
            tmp.program = ttProgram.Program()
            tmp.program.fromBytecode(b"")
        else:
            tmp.numberOfContours = 0
        built[n] = tmp
    fb.setupGlyf(built)
    fb.setupHorizontalMetrics({n: (int(round((glyphs.get(n) or {}).get("a", upm // 2))), 0) for n in order})
    fb.setupHorizontalHeader(ascent=asc, descent=desc)
    fb.setupNameTable({"familyName": "Untitled", "styleName": "Regular"})
    fb.setupOS2(sTypoAscender=asc, sTypoDescender=desc, sTypoLineGap=0, usWinAscent=asc, usWinDescent=-desc,
                sxHeight=int(M.get("xh", 500)), sCapHeight=int(M.get("cap", 700)), usWeightClass=400, achVendID="NONE")
    fb.setupPost()
    from fontTools.misc.timeTools import timestampNow
    fb.setupHead(unitsPerEm=upm, created=timestampNow(), modified=timestampNow())
    return fb.font


LIG_NAME = re.compile(r"^[A-Za-z_.][A-Za-z0-9_.]{0,62}$")


def _add_ligatures(font, ligs, glyphs):
    """Ligature glyphs drawn in the editor: add any that are new to the font, then a substitution (liga: always on,
    dlig: optional) merged into the font's own GSUB, so apps swap them in when those letters are typed."""
    glyf, hmtx = font["glyf"], font["hmtx"]
    rules = {"liga": [], "dlig": []}
    for lg in ligs:
        name, comps, feat = lg.get("name"), list(lg.get("comps") or []), lg.get("feat")
        order = font.getGlyphOrder()
        if not name or not LIG_NAME.match(name) or name not in glyphs or len(comps) < 2 or not all(c in order for c in comps):
            continue
        if name not in order:
            gj = glyphs[name]
            new_order = order + [name]
            font.setGlyphOrder(new_order)
            glyf.glyphOrder = new_order
            _set_simple(glyf, name, gj.get("p") or [], gj.get("e") or [])
            hmtx[name] = (max(0, int(round(gj["a"]))), 0)
            font.getReverseGlyphMap(rebuild=True)
        rules["dlig" if feat == "dlig" else "liga"].append((comps, name))
    if not any(rules.values()):
        return
    for t in ("hdmx", "LTSH", "VDMX"):  # per-glyph tables that would no longer match the glyph count
        if t in font:
            del font[t]
    if "GDEF" in font and getattr(font["GDEF"].table, "GlyphClassDef", None) is not None:
        cd = font["GDEF"].table.GlyphClassDef.classDefs
        for rows in rules.values():
            for _, name in rows:
                cd[name] = 2  # ligature
    if "GSUB" not in font:
        from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
        fea = "languagesystem DFLT dflt;\nlanguagesystem latn dflt;\n"
        for tag, rows in rules.items():
            if rows:
                rows = sorted(rows, key=lambda r: -len(r[0]))
                fea += f"feature {tag} {{\n" + "".join(f"    sub {' '.join(c)} by {n};\n" for c, n in rows) + f"}} {tag};\n"
        addOpenTypeFeaturesFromString(font, fea)
        return
    from fontTools.ttLib.tables import otTables as ot
    t = font["GSUB"].table
    if t.LookupList is None:
        t.LookupList = ot.LookupList(); t.LookupList.Lookup = []
    if t.FeatureList is None:
        t.FeatureList = ot.FeatureList(); t.FeatureList.FeatureRecord = []
    if t.ScriptList is None or not t.ScriptList.ScriptRecord:
        t.ScriptList = ot.ScriptList(); sr = ot.ScriptRecord(); sr.ScriptTag = "DFLT"; sr.Script = ot.Script()
        sr.Script.DefaultLangSys = ot.LangSys(); sr.Script.DefaultLangSys.ReqFeatureIndex = 0xFFFF; sr.Script.DefaultLangSys.FeatureIndex = []
        sr.Script.LangSysRecord = []; t.ScriptList.ScriptRecord = [sr]
    new_feats = []
    for tag, rows in rules.items():
        if not rows:
            continue
        st = ot.LigatureSubst()
        st.ligatures = {}
        for comps, name in sorted(rows, key=lambda r: -len(r[0])):  # longest first
            lig = ot.Ligature(); lig.LigGlyph = name; lig.Component = comps[1:]; lig.CompCount = len(comps)
            st.ligatures.setdefault(comps[0], []).append(lig)
        lk = ot.Lookup(); lk.LookupType = 4; lk.LookupFlag = 0; lk.SubTable = [st]; lk.SubTableCount = 1
        t.LookupList.Lookup.append(lk); t.LookupList.LookupCount = len(t.LookupList.Lookup)
        li = len(t.LookupList.Lookup) - 1
        # shapers read only the first feature of each tag in a language system, so join the font's own liga/dlig when it has one
        existing = [fr for fr in t.FeatureList.FeatureRecord if fr.FeatureTag == tag]
        if existing:
            for fr in existing:
                fr.Feature.LookupListIndex = list(fr.Feature.LookupListIndex) + [li]; fr.Feature.LookupCount = len(fr.Feature.LookupListIndex)
            continue
        fr = ot.FeatureRecord(); fr.FeatureTag = tag; fr.Feature = ot.Feature(); fr.Feature.FeatureParams = None
        fr.Feature.LookupListIndex = [li]; fr.Feature.LookupCount = 1
        new_feats.append(fr)
    if not new_feats:
        return
    recs = t.FeatureList.FeatureRecord
    old = list(range(len(recs)))
    allrecs = [(r, i) for r, i in zip(recs, old)] + [(r, None) for r in new_feats]
    allrecs.sort(key=lambda ri: ri[0].FeatureTag)  # feature records stay in tag order
    remap = {i: k for k, (r, i) in enumerate(allrecs) if i is not None}
    added = [k for k, (r, i) in enumerate(allrecs) if i is None]
    t.FeatureList.FeatureRecord = [r for r, _ in allrecs]; t.FeatureList.FeatureCount = len(allrecs)
    for sr in t.ScriptList.ScriptRecord:
        systems = [sr.Script.DefaultLangSys] + [r.LangSys for r in (sr.Script.LangSysRecord or [])]
        for ls in systems:
            if ls is None:
                continue
            ls.FeatureIndex = sorted([remap[i] for i in ls.FeatureIndex] + added)
            ls.FeatureCount = len(ls.FeatureIndex)
            if getattr(ls, "ReqFeatureIndex", 0xFFFF) != 0xFFFF:
                ls.ReqFeatureIndex = remap.get(ls.ReqFeatureIndex, 0xFFFF)


def build_style(req):
    """One style: the foundation instance (or a new blank font) with the engine's outlines written in. Returns font files as base64."""
    recipe, style, out = req["recipe"], req["style"], req["outlines"]
    base_info = recipe.get("base") or {}
    blank = bool(base_info.get("blank"))
    family = base_info.get("family", "Untitled")
    skin = recipe.get("skin") or {}
    axes = {k: float(v) for k, v in (style.get("axes") or {}).items()}
    if blank:
        lic = {"kind": "Original", "rfn": [], "text": ""}
        new_name = check_name(recipe, lic, family, blank=True)
        meta, version = _meta(recipe, None, family)
        font = _blank_font(out)
    else:
        base, fname, m = tl.base_bytes(family, base_info.get("file"))
        lic = tl.licence_of(m)
        new_name = check_name(recipe, lic, family)
        meta, version = _meta(recipe, tl.open_font(base), family)
        font = _prepare(base, skin.get("features") or [], tl.LATIN_EXT, keep_gpos=True)
        font = tl.instantiate(font, axes)
    glyf, hmtx = font["glyf"], font["hmtx"]
    order = set(font.getGlyphOrder())
    glyphs = out.get("glyphs") or {}
    for name, gj in glyphs.items():
        if name not in order:
            continue
        if "k" in gj:
            _set_composite(glyf, name, gj["k"])
        else:
            _set_simple(glyf, name, gj.get("p") or [], gj.get("e") or [])
        hmtx[name] = (max(0, int(round(gj["a"]))), 0)
    _add_ligatures(font, out.get("ligatures") or [], glyphs)
    for name in font.getGlyphOrder():
        glyf[name].recalcBounds(glyf)
    _clean(font)
    if out.get("slits"):
        _stencil(font, out["slits"])
    for name in font.getGlyphOrder():
        g = glyf[name]
        g.recalcBounds(glyf)
        hmtx[name] = (hmtx[name][0], getattr(g, "xMin", 0) if g.numberOfContours != 0 else 0)
    _dropout(font)
    upm = font["head"].unitsPerEm
    fam = recipe.get("fam") or {}
    os2 = font["OS/2"]
    if getattr(os2, "sxHeight", 0):
        os2.sxHeight = int(round(os2.sxHeight + float(fam.get("xh") or 0) * upm / 1000))
    if getattr(os2, "sCapHeight", 0):
        os2.sCapHeight = int(round(os2.sCapHeight + float(fam.get("cap") or 0) * upm / 1000))
    tl.apply_tracking(font, float(style.get("track", 0)) * upm)
    tl.apply_word_space(font, float(style.get("word", 0)) * upm)
    _shape.kerning(font, style.get("kern", 100) or 100)
    _shape.add_pairs(font, recipe.get("kern") or [])
    _shape.line_spacing(font, fam.get("lineGap"))
    _shape.fit_vertical_metrics(font)
    slant = float(style.get("slant", 0) or 0)
    if slant:
        import math
        font["post"].italicAngle = -slant
        font["hhea"].caretSlopeRise, font["hhea"].caretSlopeRun = 1000, int(round(math.tan(math.radians(slant)) * 1000))
    font["OS/2"].usWeightClass = tl.weight_class(axes, font)
    for t in ("gvar", "fvar", "avar", "HVAR", "MVAR", "STAT", "cvar"):
        if t in font:
            del font[t]
    tl.rename(font, new_name, style.get("name", "Regular"), meta, lic["kind"], version)
    buf = io.BytesIO()
    font.save(buf)
    ttf = buf.getvalue()
    ps = font["name"].getDebugName(6)
    formats = set(recipe.get("formats") or ["otf", "ttf", "woff2"])
    files = {}
    if "ttf" in formats:
        files[f"TTF/{ps}.ttf"] = base64.b64encode(ttf).decode()
    if "otf" in formats:
        files[f"OTF/{ps}.otf"] = base64.b64encode(tl.to_otf(ttf)).decode()
    w2 = tl.to_woff2(ttf)
    files[f"WOFF2/{ps}.woff2"] = base64.b64encode(w2).decode()  # always made: the specimen uses it
    return {"ps": ps, "files": files, "keepWoff2": "woff2" in formats}


def extras(req):
    """Licence, README, specimen and recipe for the download."""
    recipe = req["recipe"]
    base_info = recipe.get("base") or {}
    family = base_info.get("family", "Untitled")
    built = [(s["ps"], s["style"], base64.b64decode(s["woff2"])) for s in req.get("built", [])]
    if base_info.get("blank"):
        lic = {"kind": "Original", "rfn": [], "text": ""}
        new_name = check_name(recipe, lic, family, blank=True)
        lic_name, lic_text = "LICENSE.txt", f"Copyright 2026 {tl.HOLDER}. All rights reserved.\n\nDrawn in MRAD Type Lab from a blank canvas. No third-party font outlines are included.\n"
    else:
        base, fname, m = tl.base_bytes(family, base_info.get("file"))
        lic = tl.licence_of(m)
        new_name = check_name(recipe, lic, family)
        lic_name = "OFL.txt" if lic["kind"] == "OFL" else "LICENSE.txt"
        header = f"Modifications Copyright 2026 {tl.HOLDER}. Shaped in MRAD Type Lab from {family}.\n\n" if lic["kind"] == "OFL" else ""
        lic_text = header + lic["text"]
    return {"folder": re.sub(r"[^A-Za-z0-9]", "", new_name), "files": {
        lic_name: lic_text,
        "recipe.json": json.dumps(recipe, indent=2),
        "README.md": readme(new_name, family, lic, built, recipe, req.get("changes") or []),
        "specimen.html": tl.specimen(new_name, built),
    }}


def readme(name, base, lic, built, recipe, changes):
    rows = "\n".join(f"| {s.get('name')} | " + (", ".join(f"{k} {v:g}" for k, v in (s.get('axes') or {}).items()) or "fixed") + " |" for _, s, _ in built)
    ch = "\n".join(f"- {c}" for c in changes) or "- Instanced and renamed, no outline changes."
    if lic["kind"] == "Original":
        origin = f"Drawn from a blank canvas in MRAD Type Lab. Copyright 2026 {tl.HOLDER}, all rights reserved (see LICENSE.txt)."
    else:
        origin = (f"Built on **{base}**, licensed {lic['kind']}. Every outline started from {base} and was reshaped in the Lab.\n"
                  f"The family stays under the {lic['kind']} licence (see the licence file): free to use, including for clients,\nbut it can't be sold on its own.")
    return f"""# {name}

Made with MRAD Type Lab (v0.5 beta) by {tl.HOLDER}.

{origin}

## Styles

| Style | Axis settings |
|---|---|
{rows}

## What the Lab changed

{ch}

Open recipe.json in MRAD Type Lab (Recipe › Load) to pick up where you left off.
Folders: OTF and TTF for desktop apps, WOFF2 for the web. Open specimen.html to preview.
"""


def gz(obj):
    return gzip.compress(json.dumps(obj, separators=(",", ":")).encode(), 6)
