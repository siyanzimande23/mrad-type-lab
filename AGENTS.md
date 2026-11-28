# MRAD Type Lab, a MakeReign project

A self-serve web tool for MakeReign's Art Direction chapter to design custom typefaces from open-source fonts.
Flow: **Skeleton** (pick any OFL/Apache family from Google Fonts) → **Body** (axis sliders and spacing, per style)
→ **Skin** (corner radius, built-in alternates) → **Export** (zip of OTF, TTF, WOFF2, licence, specimen, recipe).
v0.1 beta for stress-testing with the AD chapter and the creative tech director. Drawing comes later.

## How it's built
- `public/`: static front end (vanilla HTML/CSS/JS, MakeReign brand tokens; Geist stands in for the licensed Meso and Lay Grotesk).
- `api/*.py`: Vercel Python functions. `api/_typelab.py` is the font engine (fontTools): catalogue, base font fetch,
  instancing, tracking, corner rounding, alternates, renaming, TTF→OTF, WOFF2, zip.
- Fonts and licences come from Google Fonts' own manifest (`fonts.google.com/download/list`), so the catalogue updates itself.
- `scripts/dev_server.py`: run locally. `TYPELAB_LOCAL_DIR` points at a folder of fonts for offline work.

## Rules
- Only open fonts (OFL or Apache). Never accept or modify a commercial font. Reference fonts are for measuring only.
- Every export is renamed, keeps the original copyright, stays under the original licence, and refuses Reserved Font Names.
- Copy in British English, no em dashes, MakeReign tone: confident, direct, craft-conscious.
