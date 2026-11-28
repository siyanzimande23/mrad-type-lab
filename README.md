# MRAD Type Lab

Design a typeface from the bones up: pick an open-source skeleton, shape its body, add skin, download a font family.
v0.1 beta, built for MakeReign's Art Direction chapter.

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
- **Skeleton:** every open Latin family on Google Fonts (refreshed daily), filter by category, variable-only toggle.
- **Body:** any number of styles (Display, Headline, Text, Micro presets), each with the base font's own axes plus tracking and word space.
- **Skin:** corner radius (rendered server-side), built-in alternates and figure styles baked in as defaults.
- **Export:** OTF, TTF, WOFF2, licence, README, specimen and the recipe, in one zip.

## Brand fonts
The interface follows the MakeReign design system: Meso for display headings, Lay Grotesk for headers and body,
Geist Mono for overlines. Meso and Lay Grotesk are licensed fonts, so they are not in this project. Browsers use
them when they are installed on the viewer's computer, and fall back to Geist (OFL) for everyone else. Once
MakeReign has web licences, add the licensed .woff2 files to `public/fonts/brand/` and point the `@font-face`
rules in `public/style.css` at them.

## Limits in v0.1
- Corner rounding works on straight corners of TrueType-outline fonts; curves are left as drawn.
- Exports keep Latin and Latin Extended characters to stay within Vercel's 4.5 MB response limit.
- No ink traps, terminals, square dots or drawing yet: they're next.
