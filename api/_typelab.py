"""MRAD Type Lab core: fetch open fonts from Google Fonts, shape them, and package them.

Every outline comes from the open base font. Nothing here reads a non-open font.
"""
import io, json, math, os, re, time, zipfile, hashlib, urllib.request, urllib.parse
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

CACHE = os.environ.get("TYPELAB_CACHE", "/tmp/typelab-cache")
LOCAL = os.environ.get("TYPELAB_LOCAL_DIR")  # dev only: folder of fonts + local-manifest.json
UA = "MRAD-Type-Lab/0.1"
HOLDER = "MakeReign"
os.makedirs(CACHE, exist_ok=True)


class TypeLabError(Exception):
    pass


# ---------- fetching ----------

def _get(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def _cached(key, fetch, max_age=86400 * 7):
    path = os.path.join(CACHE, hashlib.sha1(key.encode()).hexdigest())
    if os.path.exists(path) and time.time() - os.path.getmtime(path) < max_age:
        with open(path, "rb") as f:
            return f.read()
    data = fetch()
    with open(path, "wb") as f:
        f.write(data)
    return data


def _gf_json(raw):
    t = raw.decode("utf-8")
    return json.loads(t[t.index("{"):])


CAT = {"Sans Serif": "Sans", "Serif": "Serif", "Display": "Display", "Handwriting": "Handwriting", "Monospace": "Mono"}


def catalogue():
    """Live list of open Latin families from Google Fonts, refreshed daily."""
    if LOCAL:
        with open(os.path.join(LOCAL, "local-catalogue.json")) as f:
            return json.load(f)
    raw = _cached("catalogue", lambda: _get("https://fonts.google.com/metadata/fonts"), 86400)
    rows = []
    for x in _gf_json(raw)["familyMetadataList"]:
        if x.get("isOpenSource") is False or x.get("isBrandFont") or "latin" not in x.get("subsets", []):
            continue
        if x.get("primaryScript") not in (None, "", "Latn") or x.get("colorCapabilities"):
            continue
        if x["family"].startswith("Ubuntu"):  # Ubuntu Font Licence, not OFL/Apache
            continue
        keys = list(x.get("fonts", {}).keys())
        up = [int(k) for k in keys if not k.endswith("i")] or [400]
        rows.append({
            "family": x["family"], "category": CAT.get(x["category"], x["category"]),
            "tags": [c for c in (x.get("classifications") or []) if c not in ("Display", "Handwriting", "Monospace")],
            "axes": [[a["tag"], a["min"], a["max"], a["defaultValue"]] for a in x.get("axes", [])],
            "weights": [min(up), max(up)], "italic": any(k.endswith("i") for k in keys),
            "popularity": x.get("popularity", 9999), "added": (x.get("dateAdded") or "")[:10],
        })
    return rows


def manifest(family):
    """Files and licence for one family, from Google Fonts' own download manifest."""
    if LOCAL:
        with open(os.path.join(LOCAL, "local-manifest.json")) as f:
            m = json.load(f).get(family)
        if not m:
            raise TypeLabError(f"{family} is not in the local dev set")
        return m
    raw = _cached("manifest:" + family, lambda: _get(
        "https://fonts.google.com/download/list?family=" + urllib.parse.quote(family)))
    d = _gf_json(raw)["manifest"]
    files = [{"filename": f["filename"], "url": f["url"]} for f in d.get("fileRefs", []) if f["filename"].endswith(".ttf")]
    texts = {f["filename"]: f.get("contents", "") for f in d.get("files", [])}
    return {"files": files, "texts": texts}


def licence_of(m):
    texts = m["texts"]
    for name, txt in texts.items():
        base = name.split("/")[-1].upper()
        if base == "OFL.TXT" or "SIL OPEN FONT LICENSE" in txt.upper():
            head = txt.split("This Font Software is licensed")[0]
            rfn = re.findall(r'Reserved Font Names?\s*"([^"]+)"', head)
            return {"kind": "OFL", "file": name, "text": txt, "rfn": rfn}
        if "APACHE LICENSE" in txt.upper():
            return {"kind": "Apache-2.0", "file": name, "text": txt, "rfn": []}
    raise TypeLabError("This family's licence isn't OFL or Apache, so Type Lab can't modify it.")


def pick_file(m, filename=None, italic=False):
    files = m["files"]
    if filename:
        for f in files:
            if f["filename"] == filename:
                return f
        raise TypeLabError("File not found in family")
    vf = [f for f in files if "VariableFont" in f["filename"] and (("Italic" in f["filename"]) == italic)]
    if vf:
        return vf[0]
    reg = [f for f in files if re.search(r"-Regular\.ttf$", f["filename"])]
    return (reg or files)[0]


def base_bytes(family, filename=None):
    m = manifest(family)
    f = pick_file(m, filename)
    if LOCAL:
        with open(os.path.join(LOCAL, f["filename"]), "rb") as fh:
            return fh.read(), f["filename"], m
    return _cached("font:" + f["url"], lambda: _get(f["url"], 40), 86400 * 30), f["filename"], m


def open_font(data):
    return TTFont(io.BytesIO(data))


# ---------- reading ----------

def info(family, filename=None):
    data, fname, m = base_bytes(family, filename)
    font = open_font(data)
    name = font["name"]
    axes = []
    if "fvar" in font:
        for a in font["fvar"].axes:
            axes.append({"tag": a.axisTag, "min": a.minValue, "default": a.defaultValue, "max": a.maxValue,
                         "name": name.getDebugName(a.axisNameID) or a.axisTag})
    feats = []
    if "GSUB" in font and font["GSUB"].table.FeatureList:
        seen = set()
        for fr in font["GSUB"].table.FeatureList.FeatureRecord:
            tag = fr.FeatureTag
            if tag in seen or not (re.match(r"ss\d\d", tag) or re.match(r"cv\d\d", tag) or tag in ("salt", "case", "tnum", "zero", "onum", "lnum")):
                continue
            seen.add(tag)
            label = None
            fp = getattr(fr.Feature, "FeatureParams", None)
            if fp is not None and getattr(fp, "UINameID", None):
                label = name.getDebugName(fp.UINameID)
            feats.append({"tag": tag, "label": label or FEATURE_LABELS.get(tag, tag)})
    try:
        lic = licence_of(m)
        lic_kind, rfn = lic["kind"], lic["rfn"]
    except TypeLabError:
        lic_kind, rfn = None, []
    return {
        "family": family, "file": fname,
        "files": [f["filename"] for f in m["files"]],
        "axes": axes, "features": feats,
        "glyphs": font["maxp"].numGlyphs, "upm": font["head"].unitsPerEm,
        "designer": name.getDebugName(9) or "", "copyright": name.getDebugName(0) or "",
        "licence": lic_kind, "rfn": rfn, "outline": "TrueType" if "glyf" in font else "CFF",
    }


FEATURE_LABELS = {"salt": "Stylistic alternates", "case": "Case-sensitive forms", "tnum": "Tabular figures",
                  "zero": "Slashed zero", "onum": "Old-style figures", "lnum": "Lining figures"}


# ---------- shaping ----------

def instantiate(font, axes):
    if "fvar" not in font:
        return font
    loc = {}
    for a in font["fvar"].axes:
        v = axes.get(a.axisTag, a.defaultValue)
        loc[a.axisTag] = max(a.minValue, min(a.maxValue, float(v)))
    return instancer.instantiateVariableFont(font, loc, updateFontNames=False)


def apply_tracking(font, units):
    """Change every spacing glyph's advance. Outlines, anchors and kerning stay valid."""
    units = int(round(units))
    if not units:
        return
    hmtx = font["hmtx"]
    for g in font.getGlyphOrder():
        adv, lsb = hmtx[g]
        if adv > 0:
            hmtx[g] = (max(adv + units, 0), lsb)
    ws = [a for a, _ in hmtx.metrics.values() if a > 0]
    if ws:
        font["OS/2"].xAvgCharWidth = round(sum(ws) / len(ws))


def apply_word_space(font, units):
    units = int(round(units))
    if not units:
        return
    cmap = font.getBestCmap()
    g = cmap.get(0x20)
    if g:
        adv, lsb = font["hmtx"][g]
        font["hmtx"][g] = (max(adv + units, 0), lsb)


def round_corners(font, radius):
    """Round every straight-to-straight corner with a quadratic curve. TrueType outlines only."""
    radius = float(radius)
    if radius <= 0 or "glyf" not in font:
        return 0
    from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
    glyf = font["glyf"]
    changed = 0
    for gname in font.getGlyphOrder():
        g = glyf[gname]
        if g.isComposite() or g.numberOfContours <= 0:
            continue
        coords = list(g.coordinates)
        flags = list(g.flags)
        ends = list(g.endPtsOfContours)
        new_c, new_f, new_e = [], [], []
        start = 0
        for end in ends:
            pts = coords[start:end + 1]
            fl = [f & 1 for f in flags[start:end + 1]]
            n = len(pts)
            out_p, out_f = [], []
            for i in range(n):
                p, on = pts[i], fl[i]
                pv, pn = pts[i - 1], pts[(i + 1) % n]
                if on and fl[i - 1] and fl[(i + 1) % n] and n >= 3:
                    v1 = (pv[0] - p[0], pv[1] - p[1])
                    v2 = (pn[0] - p[0], pn[1] - p[1])
                    l1, l2 = math.hypot(*v1), math.hypot(*v2)
                    if l1 > 1 and l2 > 1:
                        cosang = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)
                        if cosang > -0.94:  # a real corner, not a near-straight point
                            r = min(radius, 0.45 * l1, 0.45 * l2)
                            if r >= 1:
                                a = (round(p[0] + v1[0] / l1 * r), round(p[1] + v1[1] / l1 * r))
                                b = (round(p[0] + v2[0] / l2 * r), round(p[1] + v2[1] / l2 * r))
                                out_p += [a, p, b]
                                out_f += [1, 0, 1]
                                changed += 1
                                continue
                out_p.append(p)
                out_f.append(on)
            new_c += out_p
            new_f += out_f
            new_e.append(len(new_c) - 1)
            start = end + 1
        g.coordinates = GlyphCoordinates(new_c)
        g.flags = bytearray(new_f)
        g.endPtsOfContours = new_e
        from fontTools.ttLib.tables import ttProgram
        g.program = ttProgram.Program()
        g.program.fromBytecode(b"")
        g.recalcBounds(glyf)
    return changed


def _single_subs(font, tag):
    out = {}
    if "GSUB" not in font:
        return out
    t = font["GSUB"].table
    if not t.FeatureList:
        return out
    idx = set()
    for fr in t.FeatureList.FeatureRecord:
        if fr.FeatureTag == tag:
            idx.update(fr.Feature.LookupListIndex)
    for i in idx:
        lk = t.LookupList.Lookup[i]
        for st in lk.SubTable:
            if lk.LookupType == 7:
                st = st.ExtSubTable
            if getattr(st, "LookupType", lk.LookupType) == 1 and hasattr(st, "mapping"):
                out.update(st.mapping)
    return out


def bake_features(font, tags):
    """Make chosen alternates the default by pointing the character map at them."""
    n = 0
    for tag in tags or []:
        mapping = _single_subs(font, tag)
        if not mapping:
            continue
        for table in font["cmap"].tables:
            if not table.isUnicode():
                continue
            for cp, g in list(table.cmap.items()):
                if g in mapping:
                    table.cmap[cp] = mapping[g]
                    n += 1
    return n


LATIN_EXT = (list(range(0x20, 0x250)) + list(range(0x1E00, 0x1F00)) + list(range(0x2000, 0x2070)) + list(range(0x20A0, 0x20D0))
             + list(range(0x2100, 0x2200)) + list(range(0x2200, 0x2300)) + list(range(0x2460, 0x2500)) + list(range(0x25A0, 0x2600)) + list(range(0xFB00, 0xFB07)))


def subset_latin(font):
    """Keep Latin, accents, punctuation and symbols with every layout feature, so downloads stay small."""
    from fontTools import subset
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.glyph_names = True
    s = subset.Subsetter(opts)
    s.populate(unicodes=LATIN_EXT)
    s.subset(font)


def subset_basic(font):
    from fontTools import subset
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    s = subset.Subsetter(opts)
    s.populate(unicodes=list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2197, 0x2198])
    s.subset(font)


# ---------- naming ----------

RIBBI = {"Regular", "Italic", "Bold", "Bold Italic"}


def rename(font, family, style, base_meta, licence_kind, version="0.100"):
    n = font["name"]
    fam_ps = re.sub(r"[^A-Za-z0-9]", "", family)
    sty_ps = re.sub(r"[^A-Za-z0-9]", "", style)
    ps = f"{fam_ps}-{sty_ps}"[:63]
    rib = style in RIBBI
    base_copy = base_meta.get("copyright", "").strip()
    lic_desc = ("This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org"
                if licence_kind == "OFL" else "Licensed under the Apache License, Version 2.0")
    lic_url = "https://openfontlicense.org" if licence_kind == "OFL" else "https://www.apache.org/licenses/LICENSE-2.0"
    keep = [r for r in n.names if r.nameID >= 256]
    n.names = keep
    vals = {0: f"{base_copy}\nModifications Copyright 2026 {HOLDER}.".strip(),
            1: family if rib else f"{family} {style}", 2: style if rib else "Regular",
            3: f"{version};{HOLDER};{ps}", 4: f"{family} {style}",
            5: f"Version {version}; made with MRAD Type Lab from {base_meta['family']}",
            6: ps, 8: HOLDER, 9: f"{base_meta.get('designer','')} (original design); shaped in MRAD Type Lab",
            13: lic_desc, 14: lic_url, 16: family, 17: style}
    for k, v in vals.items():
        n.setName(v, k, 3, 1, 0x409)
    italic = "Italic" in style
    os2 = font["OS/2"]
    os2.achVendID = "NONE"
    sel = os2.fsSelection & ~0b1100001
    if italic:
        sel |= 1
    if style in ("Bold", "Bold Italic"):
        sel |= 1 << 5
    if vals[2] == "Regular" and not italic:
        sel |= 1 << 6
    os2.fsSelection = sel
    font["head"].macStyle = (1 if style in ("Bold", "Bold Italic") else 0) | (2 if italic else 0)
    font["head"].fontRevision = float(version)
    for t in ("STAT", "DSIG"):
        if t in font:
            del font[t]
    return ps


def weight_class(axes, font):
    if "wght" in axes:
        return int(max(1, min(1000, round(float(axes["wght"])))))
    return font["OS/2"].usWeightClass


# ---------- output formats ----------

def to_otf(ttf_bytes):
    """Convert a static TrueType font to CFF-flavoured OpenType (.otf)."""
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.t2CharStringPen import T2CharStringPen
    from fontTools.pens.boundsPen import BoundsPen
    font = TTFont(io.BytesIO(ttf_bytes))
    gs = font.getGlyphSet()
    order = font.getGlyphOrder()
    hmtx = font["hmtx"]
    charstrings = {}
    for g in order:
        pen = T2CharStringPen(hmtx[g][0], gs)
        gs[g].draw(pen)
        charstrings[g] = pen.getCharString()
    ps = font["name"].getDebugName(6) or "Font"
    for t in ("glyf", "loca", "gvar", "cvt ", "fpgm", "prep", "hdmx", "LTSH", "VDMX", "gasp", "cvar", "fvar", "avar", "HVAR", "MVAR", "STAT"):
        if t in font:
            del font[t]
    fb = FontBuilder(font=font)
    fb.isTTF = False
    fb.setupCFF(ps, {"FullName": font["name"].getDebugName(4) or ps}, charstrings, {})
    font.sfntVersion = "OTTO"
    font["maxp"].tableVersion = 0x00005000
    gs2 = font.getGlyphSet()
    for g in order:
        bp = BoundsPen(gs2)
        gs2[g].draw(bp)
        lsb = int(round(bp.bounds[0])) if bp.bounds else 0
        hmtx[g] = (hmtx[g][0], lsb)
    font["post"].formatType = 3.0
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


def to_woff2(ttf_bytes):
    f = TTFont(io.BytesIO(ttf_bytes))
    f.flavor = "woff2"
    out = io.BytesIO()
    f.save(out)
    return out.getvalue()


def _save(font):
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


# ---------- the two jobs ----------

def make_style(base, meta, licence_kind, family_name, style, skin, preview=False):
    font = open_font(base)
    axes = {k: float(v) for k, v in (style.get("axes") or {}).items()}
    font = instantiate(font, axes)
    if preview:
        subset_basic(font)
    else:
        subset_latin(font)
    upm = font["head"].unitsPerEm
    apply_tracking(font, float(style.get("track", 0)) * upm)
    apply_word_space(font, float(style.get("word", 0)) * upm)
    round_corners(font, float(skin.get("corner", 0)) * upm / 1000)
    bake_features(font, skin.get("features"))
    font["OS/2"].usWeightClass = weight_class(axes, font)
    rename(font, family_name, style.get("name", "Regular"), meta, licence_kind)
    return _save(font)


def preview(req):
    base, fname, m = base_bytes(req["family"], req.get("file"))
    meta = {"family": req["family"], "copyright": "", "designer": ""}
    ttf = make_style(base, meta, "OFL", "Type Lab Preview", req.get("style", {}), req.get("skin", {}), preview=True)
    return to_woff2(ttf)


def build(recipe):
    family = recipe["base"]["family"]
    base, fname, m = base_bytes(family, recipe["base"].get("file"))
    lic = licence_of(m)
    new_name = (recipe.get("familyName") or "").strip()
    if not new_name or len(new_name) > 40 or not re.match(r"^[A-Za-z0-9 ]+$", new_name):
        raise TypeLabError("Give the family a name: letters, numbers and spaces, up to 40 characters.")
    if new_name.lower() == family.lower():
        raise TypeLabError("Give it a new name: it can't keep the original font's name.")
    for r in lic["rfn"]:
        if r.lower() in new_name.lower():
            raise TypeLabError(f'The new name can\'t contain "{r}": it is the original font\'s reserved name.')
    src = open_font(base)
    meta = {"family": family, "copyright": src["name"].getDebugName(0) or "", "designer": src["name"].getDebugName(9) or ""}
    formats = set(recipe.get("formats") or ["otf", "ttf", "woff2"])
    styles = recipe.get("styles") or [{"name": "Regular", "axes": {}}]
    names = [s.get("name", "Regular").strip() or "Regular" for s in styles]
    if len(set(names)) != len(names):
        raise TypeLabError("Two styles share a name. Give each style its own name.")
    folder = re.sub(r"[^A-Za-z0-9]", "", new_name)
    buf = io.BytesIO()
    z = zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED)
    built = []
    for s in styles:
        ttf = make_style(base, meta, lic["kind"], new_name, s, recipe.get("skin", {}))
        ps = TTFont(io.BytesIO(ttf))["name"].getDebugName(6)
        if "ttf" in formats:
            z.writestr(f"{folder}/TTF/{ps}.ttf", ttf)
        if "otf" in formats:
            z.writestr(f"{folder}/OTF/{ps}.otf", to_otf(ttf))
        w2 = to_woff2(ttf)
        if "woff2" in formats:
            z.writestr(f"{folder}/WOFF2/{ps}.woff2", w2)
        built.append((ps, s, w2))
    lic_name = "OFL.txt" if lic["kind"] == "OFL" else "LICENSE.txt"
    header = f"Modifications Copyright 2026 {HOLDER}. Shaped in MRAD Type Lab from {family}.\n\n" if lic["kind"] == "OFL" else ""
    z.writestr(f"{folder}/{lic_name}", header + lic["text"])
    z.writestr(f"{folder}/recipe.json", json.dumps(recipe, indent=2))
    z.writestr(f"{folder}/README.md", readme(new_name, family, lic, built, recipe))
    z.writestr(f"{folder}/specimen.html", specimen(new_name, built))
    z.close()
    if buf.tell() > 4_300_000:
        raise TypeLabError("That family is too big to download in one go. Untick a format or remove a style, then build again.")
    return buf.getvalue(), f"{folder}.zip"


def readme(name, base, lic, built, recipe):
    rows = "\n".join(f"| {s.get('name')} | " + ", ".join(f"{k} {v:g}" for k, v in (s.get('axes') or {}).items()) + f" | {s.get('track',0):g} em |" for _, s, _ in built)
    skin = recipe.get("skin", {})
    return f"""# {name}

Made with MRAD Type Lab (v0.1 beta) by {HOLDER}.

Built on **{base}**, licensed {lic['kind']}. Every outline comes from {base}; Type Lab instanced it at the
settings below{', rounded its corners' if skin.get('corner') else ''}{', switched on alternates' if skin.get('features') else ''}, and renamed it.
The family stays under the {lic['kind']} licence (see the licence file): free to use, including for clients,
but it can't be sold on its own.

| Style | Axis settings | Tracking |
|---|---|---|
{rows}

Corner radius: {skin.get('corner', 0)} units per 1000. Alternates: {', '.join(skin.get('features') or []) or 'none'}.

Folders: OTF and TTF for desktop apps, WOFF2 for the web. Open specimen.html to preview.
"""


def specimen(name, built):
    import base64
    faces, rows = [], []
    for i, (ps, s, w2) in enumerate(built):
        faces.append(f"@font-face{{font-family:'S{i}';src:url(data:font/woff2;base64,{base64.b64encode(w2).decode()}) format('woff2');}}")
        rows.append(f"<section><p class='k'>{s.get('name')}</p><p style=\"font-family:'S{i}';font-size:96px;line-height:1\">Aa Gg Rr 0123</p><p style=\"font-family:'S{i}';font-size:22px;max-width:900px\">The quick brown fox jumps over the lazy dog. Every journey starts with a wide horizon.</p></section>")
    return f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>{name} specimen</title><style>{''.join(faces)}body{{margin:48px;background:#FFFFF8;color:#0E0E0F;font-family:system-ui}}section{{border-top:1px solid #0E0E0F;padding:18px 0 28px}}.k{{font:12px ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase}}</style></head><body><h1>{name}</h1>{''.join(rows)}</body></html>"
