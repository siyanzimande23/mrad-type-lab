# MRAD Type Lab

Design a typeface from the bones up: pick an open-source skeleton, shape its body, add skin, download a font family.
v0.2 beta, built for MakeReign's Art Direction chapter.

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
- **Skeleton (foundations):** every open Latin family on Google Fonts (refreshed daily), with a capability summary
  (axes, outline editing, alternates, figure options). Proportions: x-height, cap height, ascenders, descenders,
  figure height and letter width, all as real outline edits that keep stroke thickness.
- **Body:** any number of styles. Per style: design axes, weight and stroke contrast (vertical stems, horizontal
  strokes), curve tension, sidebearings, tracking, word space, kerning strength and slant.
- **Skin:** corner radius, ink traps, built-in alternates and figure styles baked in as defaults.
- **Export:** family name, designer, version, line gap, OpenType feature summary, OTF/TTF/WOFF2, licence, README,
  specimen and recipe in one zip.
- **Preview:** Alphabet (default), Consistency (n o H O, spacing fence), Words, Paragraph, Numerals & Symbols,
  Glyphs and Waterfall. Click any letter for the glyph inspector: before and after outlines, guides, advance width,
  sidebearings and point count. Hold the button (or the \ key) to see the untouched skeleton; Compare shows both.
- **Saved setups:** named snapshots in the browser, plus the recipe for sharing.

Every control is labelled with what it really does: **Axis** (the skeleton's design space), **Outline** (the engine
moves points), **Spacing** (advance widths, sidebearings, kerning), **Metrics** (vertical metrics) or **Glyph work**
(needs drawing, listed for later versions). The outline engine lives in `api/_shape.py`.

## Brand fonts
The interface follows the MakeReign design system: Meso for display headings, Lay Grotesk for headers and body,
Geist Mono for overlines. Meso and Lay Grotesk are licensed fonts, so they are not in this project. Browsers use
them when they are installed on the viewer's computer, and fall back to Geist (OFL) for everyone else. Once
MakeReign has web licences, add the licensed .woff2 files to `public/fonts/brand/` and point the `@font-face`
rules in `public/style.css` at them.

## Limits in v0.2
- Outline controls need TrueType-outline skeletons (nearly all Google Fonts). CFF skeletons get axes and spacing only.
- Weight and stroke controls add weight; to go lighter, use the skeleton's Weight axis.
- Corner rounding works on straight corners; curves are left as drawn.
- Exports keep Latin and Latin Extended characters to stay within Vercel's 4.5 MB response limit.
- Glyph work (aperture, terminals, serifs, true italics, signature letters) needs drawing: planned for v0.3.
