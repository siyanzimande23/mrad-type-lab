# MRAD Type Lab, a MakeReign project

A self-serve web tool for MakeReign's Art Direction chapter to design custom typefaces from open-source fonts.
Flow: **Skeleton** (pick any OFL/Apache family, set proportions) → **Body** (axes, weight and contrast, construction,
spacing, posture, per style) → **Skin** (corners, ink traps, alternates, figures) → **Export** (metadata, metrics,
features, zip of OTF, TTF, WOFF2, licence, specimen, recipe).
v0.2 beta for stress-testing with the AD chapter and the creative tech director. Drawing comes later (v0.3).

## How it's built
- `public/`: static front end (vanilla HTML/CSS/JS, MakeReign brand tokens; Geist stands in for the licensed Meso and Lay Grotesk).
- `api/*.py`: Vercel Python functions. `api/_typelab.py` is the font engine (fontTools): catalogue, base font fetch,
  instancing, tracking, alternates, renaming, TTF→OTF, WOFF2, zip, glyph inspection. `api/_shape.py` is the outline
  engine: proportions, width, weight/contrast, tension, corners, ink traps, slant, sidebearings, kerning, metrics.
- `api/index.py` is the single Vercel entrypoint; it routes `/api/<name>` to the handler modules and serves `public/`.
- Recipe v2: `fam` (family-wide proportions, width, lineGap), `styles[]` (axes, track, word, vx, vy, tension, slant, sb, kern),
  `skin` (corner, trapDepth, trapSize, features), `meta` (designer, version). All outline amounts are per 1000 em.
- Fonts and licences come from Google Fonts' own manifest (`fonts.google.com/download/list`), so the catalogue updates itself.
- `scripts/dev_server.py`: run locally. `TYPELAB_LOCAL_DIR` points at a folder of fonts for offline work.

## Rules
- Only open fonts (OFL or Apache). Never accept or modify a commercial font. Reference fonts are for measuring only.
- Every export is renamed, keeps the original copyright, stays under the original licence, and refuses Reserved Font Names.
- Copy in British English, no em dashes, MakeReign tone: confident, direct, craft-conscious.
