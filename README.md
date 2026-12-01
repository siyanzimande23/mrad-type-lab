# MRAD Type Lab

A typeface workshop: choose an open-source foundation, draw up the blueprint, construct the letterforms, refine the character, export a font family.
v0.5 beta, built for MakeReign's Art Direction chapter.

## Run it locally
```
pip install -r requirements.txt
python3 scripts/dev_server.py 3000
```
Open http://localhost:3000. It fetches fonts from Google Fonts, so you need to be online.

## Put it online (Vercel)
1. Push this folder to a private repo in MakeReign's GitHub (`make-reign/mrad-type-lab`).
2. In Vercel, import the repo. No framework preset, no build command: Vercel serves `public/` and runs `api/*.py`.
3. Deploy. Add the link to the MR.Labs Journey dashboard.

## What it does
Every letter on screen is drawn live from the foundation's real outlines by `public/engine.js`, on every slider move.
The same engine produces the exported outlines, so what you shape is exactly what you download.

- **00 Foundation:** browse, compare and select any open Latin family on Google Fonts (refreshed daily).
- **01 Blueprint:** proportion: lowercase size, capital height,
  ascender reach, descender depth, number height and letter width. Strokes stay rigid while counters stretch, so
  letters keep their construction.
- **02 Construction (per style):** design axes (dragged live via the font's own variation data), upright and horizontal stroke
  weight, pen angle (stress), round to square, openness (aperture), breathing room, letter and word spacing,
  kerning strength, lean.
- **03 Character (family-wide):** stroke-end angle, corner softness (up to fully round ends), join softness, ink traps,
  stencil cuts, capital crossbar height, lowercase bar height (e, t, f), crossbar tilt, dot shape and size,
  alternates and figure styles.
- **04 Export:** name, designer, version, line gap, features summary, OTF/TTF/WOFF2, licence, README, specimen and
  recipe, zipped in the browser.
- **Guidance:** every control has a plain name, the trade term, what it does to the personality, and a safe working
  range drawn on its track ("Pushing it" appears past it). Every preview mode explains what to look for.
- **Inspect:** click any letter for before and after outlines, guides, sidebearings and point count, live.
  Hold for before (or the \ key) shows the style without Lab reshaping; Compare shows both.

## How it's built
- `public/engine.js`: all design geometry (proportions, width, weight and pen, squareness, aperture, crossbars,
  terminals, corners, ink traps, dots, stencil, slant, spacing) plus live axis interpolation. Runs in the browser
  and in Node (`require`) for tests.
- `api/_model.py`: the font factory. `model` (outlines + variation deltas + kerning), `instance` (overlap-free
  outlines at one axis setting), `build_style` (writes the engine's outlines into a real font, merges overlaps,
  cuts stencils, scales kerning, names it, makes TTF/OTF/WOFF2), `extras` (licence, README, specimen, recipe).
- `api/_typelab.py`: catalogue, licences, instancing, subsetting, naming, format conversion.
- `api/index.py`: the single Vercel entrypoint; routes `/api/<name>` and serves `public/`.

## Brand fonts
The interface follows the MakeReign design system: Meso for display headings, Lay Grotesk for headers and body,
Geist Mono for overlines. Meso and Lay Grotesk are licensed fonts, so they are not in this project. Browsers use
them when they are installed on the viewer's computer, and fall back to Geist (OFL) for everyone else. Once
MakeReign has web licences, add the licensed .woff2 files to `public/fonts/brand/` and point the `@font-face`
rules in `public/style.css` at them.

## New in v0.5

- Key weights: draw a letter in your lightest and boldest styles and every style in between blends automatically. Keep the two drawings point-for-point matched (start the second from the first with Start from…).
- Shape tools in the editor: click the outline to pick a whole shape, drag the box handles to scale it, flip horizontally or vertically.
- Auto-spacing: gives each drawing the same white on both sides as your n and H (an area method, reimplemented from the published idea).
- Kerning pairs: add your own pairs, or let Type Lab suggest the common ones the foundation under-kerns. They're written into every exported font.
- UFO sources: every download can include a UFO per style plus a .designspace file, ready for Glyphs, FontLab, Fontra or RoboFont. Sources carry outlines, metrics and basic Latin kerning; stencil cuts are applied in the font files only.

## New in v0.4

- Glyph editor: double-click any letter, or press "Edit outline". Pen tool (P), select tool (V), snapping to the guides, undo and redo.
- Blank canvas: start an original typeface from nothing and draw each letter.
- Saving is free: work is kept in your browser automatically. Use Recipe > "Download project file" to keep a copy or share it, and "Open project file" to carry on elsewhere.

## Limits in v0.5
- Needs TrueType-outline foundations (nearly all Google Fonts); CFF foundations are refused with a clear message.
- Stroke weight controls add weight; to go lighter, use the foundation's Weight axis.
- Openness and stroke-end angle need stroke ends cut at an angle; foundations with rounded ends show a note.
- While an axis is being dragged, ink traps and join softness can briefly miss joins where the foundation's
  contours overlap; they return as soon as you let go (the overlap-free outlines swap in).
- Exports keep Latin and Latin Extended characters. Each style is built in its own request (up to 60s).
- Glyph work (serifs, true italics, signature letters) needs drawing: planned for a later version.
