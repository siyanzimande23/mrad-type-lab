# MRAD Type Lab, a MakeReign project

A self-serve web tool for MakeReign's Art Direction chapter to design custom typefaces from open-source fonts.
Flow: **00 Foundation** (browse and pick an OFL/Apache family) → **01 Blueprint** (proportion) → **02 Construction**
(axes, weight and pen, geometry, spacing, posture, per style) → **03 Character** (terminals, corners, joins, ink traps,
stencil, crossbars, dots, alternates) → **04 Export** (metadata, metrics, features, zip of OTF, TTF, WOFF2, licence,
specimen, recipe). The recipe keeps its older field names (`fam`, `styles`, `skin`) so saved recipes still load.
v0.5 beta for stress-testing with the AD chapter. Includes a glyph editor (pen, points, handles, shape tools), a blank-canvas start, key weights (drawings blend between styles by weight number), auto-spacing, kerning pairs and UFO plus designspace source export. Everything is free: projects save in the browser and as a downloadable project file (.mradtype.json). No database.

## How it's built
- One design engine: `public/engine.js` does all outline geometry, live in the browser and for export. Never add a
  second geometry path in Python: the preview must stay identical to the export.
- `api/_model.py` is the font factory around it (model, instance, build_style, extras); `api/_typelab.py` handles
  catalogue, licences, instancing, subsetting, naming and formats; `api/_shape.py` only measures foundations and
  edits font-wide tables (kerning strength, line gap, vertical metrics).
- `api/index.py` is the single Vercel entrypoint (routes catalogue, info, font, model, instance, buildstyle, extras).
- Recipe v3: `fam` (xh, cap, asc, desc, fig, width, lineGap), `styles[]` (axes, track, word, vx, vy, stress, square,
  aperture, slant, sb, kern), `skin` (corner, inner, trapDepth, trapSize, termAngle, stencil, barCap, barLow,
  barTilt, dotShape, dotSize, features), `meta` (designer, version). Amounts are per 1000 em.
- Test the engine in Node: `const E = require("./public/engine.js")`, load `/api/instance` JSON with `E.fromJSON`,
  then `E.apply(font, {fam, style, skin})`.
- `scripts/dev_server.py`: run locally. `TYPELAB_LOCAL_DIR` points at a folder of fonts for offline work.

## Rules
- Only open fonts (OFL or Apache). Never accept or modify a commercial font. Reference fonts are for measuring only.
- Every export is renamed, keeps the original copyright, stays under the original licence, and refuses Reserved Font Names.
- Copy in British English, no em dashes, MakeReign tone: confident, direct, craft-conscious. Workflow language is
  architecture and craftsmanship (foundation, blueprint, construction, character), never skeleton, body or skin.
