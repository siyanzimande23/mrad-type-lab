/* MRAD Type Lab v0.3: Foundation → Blueprint → Construction → Character → Export
   Every letter on screen is drawn by engine.js from the foundation's real outlines, on every slider move.
   The same engine produces the exported fonts, so what you shape is exactly what you download. */
const $ = (s, el = document) => el.querySelector(s);
const SVGNS = "http://www.w3.org/2000/svg";
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
};
const sv = (tag, attrs = {}) => { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
const E = window.TLEngine;

const STEPS = [["foundation", "Foundation"], ["blueprint", "Blueprint"], ["construction", "Construction"], ["character", "Character"], ["export", "Export"]];
const STAGE = {
  foundation: ["00 Foundation", "Choose your foundation", "Browse, compare and select the open-source typeface your design is built on. Variable fonts make the strongest starting points: they bring their own design axes as well as everything the Lab does to outlines."],
  blueprint: ["01 Blueprint", "Set the specifications", "Establish the typeface's proportions and dimensions: how big the lowercase is, how tall the capitals stand, how far strokes reach up and down, how wide letters sit. This is the voice of the typeface."],
  construction: ["02 Construction", "Build the letterforms", "Develop the structure of every letter: weight and stroke, geometry, spacing and posture. Each style in the family is constructed on its own, from the same blueprint."],
  character: ["03 Character", "Refine the personality", "The details people remember: terminals and joins, crossbars, dots, alternates and numerals. Character applies to the whole family, so every style shares one personality."],
  export: ["04 Export", "Package and export", "Name, credit and validate the finished typeface. You get desktop and web fonts, a specimen, the licence and a recipe to reopen your work."],
};
const CATS = ["All", "Sans", "Serif", "Display", "Handwriting", "Mono"];
const VIEWS = [
  ["alphabet", "Alphabet", "Check the overall character of the family. Do capitals and lowercase feel like they belong together? Click any letter to inspect it."],
  ["consistency", "Consistency", "Compare the key relationships. n o H O hold the weight, curves and proportions every other letter copies; the spacing fence should read as an even rhythm."],
  ["words", "Words", "Test the texture of real words at headline size: shapes, spaces and how letters lock together."],
  ["paragraph", "Paragraph", "Test reading rhythm. Squint: an even grey with no dark spots or holes means the weight and spacing are working."],
  ["numerals", "Numerals & Symbols", "Make sure the practical characters (figures, currency, punctuation, arrows) belong to the same system as the letters."],
  ["glyphs", "Glyphs", "Inspect individual construction and details. Click any glyph to see its outline before and after."],
  ["waterfall", "Waterfall", "See it at every size, from microcopy to billboard. Details that sing big can clog small."],
];
const TAGS = {
  axis: ["Axis", "Moves through the foundation's own design space, drawn by its original designer."],
  outline: ["Outline", "The Lab moves the real points of every letter. Ships in your fonts."],
  spacing: ["Spacing", "Changes the space around and between letters."],
  metrics: ["Metrics", "Changes the line spacing apps use."],
  glyph: ["Glyph work", "Needs drawing. Planned for a later version."],
};
const AXIS = {
  wght: ["Weight", "Overall thickness, light to heavy."], wdth: ["Width", "Condensed to extended, as drawn by the designer."],
  opsz: ["Optical size", "Small sizes get sturdier details and looser spacing; large sizes get finer details."],
  slnt: ["Slant", "Leans the letters (oblique)."], ital: ["Italic", "Switches to the italic drawing."],
  GRAD: ["Grade", "Heavier or lighter without changing width."], XOPQ: ["Thick strokes", "Vertical stems only."],
  YOPQ: ["Thin strokes", "Horizontals only. Lower means more contrast."], XTRA: ["Counter width", "Space inside the letters."],
  YTUC: ["Cap height", "Height of the capitals."], YTLC: ["x-height", "Height of the lowercase."],
  YTAS: ["Ascenders", "Rise of b, d, h, k, l."], YTDE: ["Descenders", "Depth of g, j, p, q, y."],
  YTFI: ["Figure height", "Height of the numbers."], SOFT: ["Softness", "Rounds the shapes."], WONK: ["Wonky forms", "Quirky alternate shapes."],
  CASL: ["Casual", "Rational to brushy."], CRSV: ["Cursive", "Switches to cursive forms."], MONO: ["Monospace", "Proportional to fixed width."],
  ROND: ["Roundness", "Sharp to rounded corners."], SHRP: ["Sharpness", "Soft to sharp joins."],
};

/* Every control: a plain name, the trade term, what it does to the eye, and where the safe range ends.
   scope: fam (whole family), style (this style), skin (whole family). Amounts are per 1000 em. */
const C = {
  xh: { scope: "fam", label: "Lowercase size", term: "x-height", min: -140, max: 140, step: 2, def: 0, unit: "u", tag: "outline", metric: "xh", why: "Bigger lowercase feels larger, friendlier and easier to read small. Smaller feels classical and refined." },
  cap: { scope: "fam", label: "Capital height", term: "cap height", min: -140, max: 140, step: 2, def: 0, unit: "u", tag: "outline", metric: "cap", why: "Shorter capitals sit quietly in a sentence. Taller ones feel formal and commanding." },
  asc: { scope: "fam", label: "Ascender reach", term: "ascenders", min: -120, max: 160, step: 2, def: 0, unit: "u", tag: "outline", metric: "asc", why: "How far b, d, h, k and l rise. Long reach feels elegant and airy; short feels compact and sturdy." },
  desc: { scope: "fam", label: "Descender depth", term: "descenders", min: -120, max: 160, step: 2, def: 0, unit: "u", tag: "outline", metric: "desc", why: "How far g, j, p, q and y drop. Deep feels literary and graceful; shallow lets lines sit tighter." },
  fig: { scope: "fam", label: "Number height", term: "figure height", min: -140, max: 140, step: 2, def: 0, unit: "u", tag: "outline", metric: "fig", why: "Numbers shorter than capitals blend into text; taller numbers stand out in data and pricing." },
  width: { scope: "fam", label: "Letter width", term: "set width", min: -120, max: 140, step: 1, def: 0, unit: "u", tag: "outline", why: "Widens or narrows the spaces inside letters while strokes keep their weight. Wide feels calm and stable; narrow feels urgent and editorial." },
  vx: { scope: "style", label: "Upright stroke weight", term: "stems", min: 0, max: 120, step: 1, def: 0, unit: "u", tag: "outline", why: "Adds weight to upright strokes. With no extra horizontal weight, this builds thick-thin contrast." },
  vy: { scope: "style", label: "Horizontal stroke weight", term: "hairlines", min: 0, max: 120, step: 1, def: 0, unit: "u", tag: "outline", why: "Adds weight to crossbars and the tops and bottoms of curves. Matching the upright weight gives even, engineered strokes." },
  stress: { scope: "style", label: "Pen angle", term: "stress", min: -45, max: 45, step: 1, def: 0, unit: "°", tag: "outline", why: "Tilts where strokes swell, like a broad pen held at an angle. Upright stress feels rational; angled stress feels human and calligraphic. Works with the two weights above." },
  square: { scope: "style", label: "Round to square", term: "curve construction", min: -50, max: 100, step: 1, def: 0, unit: "%", tag: "outline", why: "Pulls bowls toward squares (technical, architectural, think Eurostile) or relaxes them toward open, pointed curves." },
  aperture: { scope: "style", label: "Openness", term: "aperture", min: -15, max: 20, step: 0.5, def: 0, unit: "°", tag: "outline", why: "Swings the ends of c, e, s, a, C and S open or closed. Open reads clearly at small sizes and feels generous; closed feels compact and solid." },
  sb: { scope: "style", label: "Breathing room", term: "sidebearings", min: 70, max: 150, step: 1, def: 100, unit: "%", tag: "spacing", why: "The space each letter carries on its left and right. Scales the drawn spacing, so the rhythm stays intact." },
  track: { scope: "style", label: "Letter spacing", term: "tracking", min: -0.12, max: 0.3, step: 0.005, def: 0, unit: "em", tag: "spacing", why: "Even space between every letter. Tight for headlines, open for small caps and labels." },
  word: { scope: "style", label: "Word spacing", term: "word space", min: -0.15, max: 0.5, step: 0.01, def: 0, unit: "em", tag: "spacing", why: "Extra space between words." },
  kern: { scope: "style", label: "Kerning strength", term: "kerning", min: 0, max: 150, step: 5, def: 100, unit: "%", tag: "spacing", why: "How hard awkward pairs like AV, To and Ty tuck together. 0 switches kerning off." },
  slant: { scope: "style", label: "Lean", term: "slant", min: -12, max: 20, step: 0.5, def: 0, unit: "°", tag: "outline", why: "Leans every letter forward (or back). Forward feels dynamic; backward feels unusual and retro." },
  termAngle: { scope: "skin", label: "Stroke-end angle", term: "terminals", min: -35, max: 35, step: 1, def: 0, unit: "°", tag: "outline", why: "Tilts the cut where curved strokes end in c, e, s, a, r, j. Angled ends feel lively and humanist; flat ends feel calm and rational." },
  corner: { scope: "skin", label: "Corner softness", term: "outer radius", min: 0, max: 250, step: 1, def: 0, unit: "u", tag: "outline", why: "Rounds outside corners. A little feels friendly and approachable; all the way gives fully round stroke ends." },
  inner: { scope: "skin", label: "Join softness", term: "inner fillets", min: 0, max: 120, step: 1, def: 0, unit: "u", tag: "outline", why: "Rounds the inside corners where strokes meet. Softens the joins for a smoother, poured look." },
  trapDepth: { scope: "skin", label: "Ink traps", term: "trap depth", min: 0, max: 80, step: 1, def: 0, unit: "u", tag: "outline", why: "Notches cut into sharp inside joins (v, w, k, M). Originally kept ink from clogging; today a sharp, engineered signature." },
  trapSize: { scope: "skin", label: "Ink trap width", term: "trap size", min: 10, max: 70, step: 1, def: 24, unit: "u", tag: "outline", why: "How wide each notch opens.", needs: "trapDepth" },
  stencil: { scope: "skin", label: "Stencil cuts", term: "stencil", min: 0, max: 60, step: 1, def: 0, unit: "u", tag: "outline", why: "Cuts bridges through the strokes around every counter, like a spray-paint stencil. Industrial, utilitarian, unmistakable." },
  barCap: { scope: "skin", label: "Capital crossbar height", term: "A H E F B P R", min: -160, max: 160, step: 2, def: 0, unit: "u", tag: "outline", why: "Moves the middle strokes of A, H, E, F and the waist of B, P, R. High waists feel elegant, even Art Deco; low waists feel sturdy and grounded." },
  barLow: { scope: "skin", label: "Lowercase bar height", term: "e t f", min: -100, max: 100, step: 2, def: 0, unit: "u", tag: "outline", why: "Moves the bar of e and the crossbars of t and f. A high e-bar gives a big, open eye; a low one feels old-style." },
  barTilt: { scope: "skin", label: "Crossbar tilt", term: "bar angle", min: -14, max: 14, step: 0.5, def: 0, unit: "°", tag: "outline", why: "Angles the crossbars. A tilted e-bar is a Venetian, old-world signal; tilted capitals feel hand-made." },
  dotSize: { scope: "skin", label: "Dot size", term: "tittles and points", min: 50, max: 180, step: 1, def: 100, unit: "%", tag: "outline", why: "Size of the dots on i, j and punctuation. Big dots feel playful; small ones precise." },
  lineGap: { scope: "fam", label: "Line gap", term: "line gap", min: 0, max: 500, step: 5, def: null, unit: "u", tag: "metrics", why: "Extra space apps add between lines by default. Leave on Original to keep the foundation's." },
};
const DOTS = [["drawn", "As drawn"], ["round", "Round"], ["square", "Square"], ["diamond", "Diamond"], ["tall", "Tall"]];
const LOCKED = {
  construction: [["Storey of a and g", "Single or double storey. Use the foundation's alternates in Character where they exist."]],
  posture: [["True italic", "Cursive letterforms, drawn with a pen logic. Use an italic foundation or an ital axis today."]],
  terminals: [["Serifs and spurs", "Bracketed, slab or wedge serifs."], ["Flared terminals", "Stroke ends that swell outward."]],
  glyphs: [["Signature letters", "Your own drawn R, G, &, ß and the like."]],
};
const SECTIONS = {
  prop: ["Proportion", "Sets the voice. A big lowercase feels open, modern and easy to read small; a small one feels classical. Wide letters feel calm and stable; narrow ones feel urgent and editorial."],
  axes: ["Design axes", "The foundation's own variations, drawn by its designer. Start here for weight and width: they give the cleanest results."],
  weight: ["Weight & stroke", "Weight is volume; contrast is tone. Even strokes feel engineered and neutral. Strong thick-thin contrast feels editorial, even fashion. An angled pen adds human rhythm."],
  construction: ["Geometry", "The logic of the shapes. Circular bowls feel friendly; squared bowls feel technical and architectural. Open letters read clearly; closed ones feel compact and solid."],
  spacing: ["Spacing & rhythm", "Spacing is half of type. Tight spacing feels punchy and confident at big sizes; generous spacing reads easily small. Check the spacing fence in Consistency."],
  posture: ["Posture", "How the letters stand. Upright feels stable; a forward lean feels fast and expressive."],
  terminals: ["Terminals & detailing", "Details are what people remember. Angled stroke ends feel lively; flat ones calm. Soft corners feel friendly; sharp ones precise. Ink traps and stencils add an engineered edge."],
  character: ["Glyph features", "Personality lives in a few letters. Where crossbars sit, how they tilt and what the dots look like can make a familiar foundation unrecognisable."],
};
const PRESETS = {
  Display: { opsz: "max", wght: 0.85, track: -0.03, word: -0.02 },
  Headline: { opsz: 0.45, wght: 0.68, track: -0.015, word: 0 },
  Text: { opsz: "min+", wght: 0.38, track: 0, word: 0 },
  Micro: { opsz: "min", wght: 0.48, track: 0.04, word: 0.04, sb: 108 },
};
const SAMPLES = {
  words: "Wide open signal",
  paragraph: "Every journey starts with a clear line. A good typeface keeps its counters open and its rhythm even, so long reading feels easy and headlines land with confidence. The quick brown fox jumps over the lazy dog. 0123456789",
};
const UPPER = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"], LOWER = [..."abcdefghijklmnopqrstuvwxyz"], NUMS = [..."0123456789"];
const SYMBOLS = [["Currency", "$€£¥¢"], ["Maths", "+−×÷=<>±%‰"], ["Punctuation", ".,:;!?¡¿…·•"], ["Quotes and dashes", "‘’“”«»-–—"], ["Brackets and marks", "()[]{}/\\|@&#*§¶©®™"], ["Arrows", "←↑→↓↗↘"], ["Accents", "ÀÁÂÄÅÇÉÈÊËÍÏÑÓÖØÚÜàáâäåçéèêëíïñóöøúüß"]];
const GLYPHS = [...UPPER, ...LOWER, ...NUMS, ..."&@#%*?!()€£$→".split("")];
const DEV_NO_GOOGLE = location.hostname === "localhost" || location.hostname === "127.0.0.1";

const newStyle = (name = "Regular") => ({ name, axes: {}, track: 0, word: 0, vx: 0, vy: 0, stress: 0, square: 0, aperture: 0, slant: 0, sb: 100, kern: 100, glyphs: {} });
const blank = () => ({
  v: 3, step: "foundation", base: null,
  fam: { xh: 0, cap: 0, asc: 0, desc: 0, fig: 0, width: 0, lineGap: null },
  styles: [], active: 0, kern: [], ligs: [],
  skin: { corner: 0, inner: 0, trapDepth: 0, trapSize: 24, termAngle: 0, stencil: 0, barCap: 0, barLow: 0, barTilt: 0, dotShape: "drawn", dotSize: 100, features: [] },
  exp: { familyName: "", formats: ["otf", "ttf", "woff2", "ufo"], designer: "", version: "0.100" },
  ui: { cat: "All", q: "", variableOnly: true, sort: "popular", view: "alphabet", sample: "", open: { prop: true, drawings: true, axes: true, weight: true, construction: true, spacing: true, kerning: true, terminals: true, character: true, ligs: true, name: true } },
});
function migrate(s) {
  const b = blank();
  if (!s || ![1, 2, 3].includes(s.v)) return b;
  const out = { ...b, ...s, v: 3, fam: { ...b.fam, ...(s.fam || {}) }, skin: { ...b.skin, ...(s.skin || {}) }, exp: { ...b.exp, ...(s.exp || {}) }, ui: { ...b.ui, ...(s.ui || {}), open: { ...b.ui.open, ...((s.ui || {}).open || {}) } } };
  out.styles = (s.styles || []).map(x => { const n = { ...newStyle(x.name), ...x }; if (x.tension && !x.square) n.square = Math.round(x.tension * 200); delete n.tension; return n; });
  if (out.ui.view === "letters") out.ui.view = "alphabet";
  out.kern = Array.isArray(s.kern) ? s.kern.filter(p => p && p.l && p.r) : [];
  out.ligs = Array.isArray(s.ligs) ? s.ligs.filter(l => l && l.seq && l.name) : [];
  out.step = { skeleton: s.base ? "blueprint" : "foundation", body: "construction", skin: "character" }[out.step] || out.step;
  return out;
}
let S = load();
function load() { try { return migrate(JSON.parse(localStorage.getItem("mrad-type-lab"))); } catch (e) { return blank(); } }
function save() { try { localStorage.setItem("mrad-type-lab", JSON.stringify(S)); } catch (e) { toast("Browser storage is full: download the project file from Recipe to keep your work safe"); } }
let saveTimer = null;
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2600); }
const style = () => S.styles[S.active];
const scopeObj = scope => scope === "fam" ? S.fam : scope === "skin" ? S.skin : style();
const getV = k => { const v = scopeObj(C[k].scope)?.[k]; return v == null ? C[k].def : v; };
const isDef = k => getV(k) === C[k].def;

/* ---------- live data ---------- */
let CAT = null, INFO = null, MODEL = null, MODEL_KEY = "", shown = 80, holding = false;
const SETTLED = new Map();   // axis setting → overlap-free outlines from the server
let FRAME = null;            // { base, out } for the current settings
const G = { ch: null, mode: "overlay" };

async function api(path, opts) {
  const r = await fetch(path, opts);
  if (!r.ok) { let m = "Request failed"; try { m = (await r.json()).error || m; } catch (e) {} throw new Error(m); }
  return r;
}
const post = (path, body) => api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function postBig(path, obj) {
  // big outline uploads go compressed when the browser can
  const json = JSON.stringify(obj);
  if (window.CompressionStream) {
    const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
    return api(path, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: buf });
  }
  return api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: json });
}
async function loadCatalogue() { if (!CAT) CAT = await (await api("/api/catalogue")).json(); return CAT; }
const featKey = () => [...S.skin.features].sort().join(",");
/* ---------- blank canvas: a new font with no foundation ---------- */
const BLANK_CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?'\"-–—()[]{}&@#%*/\\+=<>€£$→‘’“”•…";
const DIGIT_NAMES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const glyphNameFor = ch => /[A-Za-z]/.test(ch) ? ch : /[0-9]/.test(ch) ? DIGIT_NAMES[+ch] : ch === " " ? "space" : "uni" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
const BLANK_METRICS = { xh: 500, cap: 700, asc: 750, desc: -250, fig: 700, ascender: 900, descender: -250 };
function blankModel(name) {
  const glyphs = { ".notdef": { a: 500, p: [], e: [] } }, cmap = {}, cls = {};
  for (const ch of BLANK_CHARS) {
    const n = glyphNameFor(ch); glyphs[n] = { a: ch === " " ? 250 : 600, p: [], e: [] }; cmap[ch.codePointAt(0)] = n;
    cls[n] = /\p{Ll}/u.test(ch) ? "l" : /\p{Lu}/u.test(ch) ? "u" : /\p{Nd}/u.test(ch) ? "f" : "o";
  }
  return E.fromJSON({ family: name, upm: 1000, axes: [], avar: {}, cmap, cls, glyphs, kern: {}, metrics: { ...BLANK_METRICS } });
}
function blankInfo(name) {
  return { family: name, blank: true, licence: "Original", axes: [], features: [], glyphs: BLANK_CHARS.length, upm: 1000, rfn: [], outline: "TrueType", file: null };
}
function startBlank(name) {
  name = (name || "").trim() || "Untitled Sans";
  S = { ...blank(), ui: S.ui, step: "blueprint", base: { blank: true, family: name } };
  S.styles = [newStyle("Regular")]; S.active = 0; S.exp.familyName = name;
  INFO = blankInfo(name); MODEL = blankModel(name); MODEL_KEY = `blank|${name}`; FRAME = null; SETTLED.clear();
  save(); render(); toast(`${name} started: click any letter, then Edit outline (or double-click it) to draw`);
}
const isBlank = () => !!(S.base && S.base.blank);
async function loadModel() {
  if (isBlank()) { if (!MODEL || MODEL_KEY !== `blank|${S.base.family}`) { MODEL = blankModel(S.base.family); MODEL_KEY = `blank|${S.base.family}`; } return; }
  const key = `${S.base.family}|${featKey()}`;
  if (MODEL && MODEL_KEY === key) return;
  setStatus("Loading the foundation's outlines…");
  const j = await (await api(`/api/model?family=${encodeURIComponent(S.base.family)}&features=${encodeURIComponent(featKey())}`)).json();
  MODEL = E.fromJSON(j); MODEL_KEY = key; SETTLED.clear();
}
async function selectBase(fam) {
  const same = S.base?.family === fam.family;
  S.base = { family: fam.family, category: fam.category };
  INFO = null; MODEL = null; FRAME = null;
  if (!same) S.skin.features = [];
  setStatus(`Loading ${fam.family}…`); render();
  try {
    INFO = await (await api(`/api/info?family=${encodeURIComponent(fam.family)}`)).json();
    if (!INFO.licence) throw new Error("This family's licence isn't OFL or Apache, so it can't be modified here.");
    if (INFO.outline !== "TrueType") throw new Error("This foundation uses CFF outlines, which the Lab can't reshape yet. Pick another: most Google Fonts are TrueType.");
    S.base.file = INFO.file;
    await loadModel();
    if (!S.styles.length || S.styles.some(s => Object.keys(s.axes).some(k => !INFO.axes.find(a => a.tag === k)))) { S.styles = [makeStyle("Regular")]; S.active = 0; }
    if (!S.exp.familyName) S.exp.familyName = "MRAD Untitled";
    S.ui.open.prop = true;
    save(); render(); settle();
  } catch (e) { setStatus(e.message, true); toast(e.message); }
}
async function restoreBase() {
  if (!S.base) return;
  if (isBlank()) { INFO = blankInfo(S.base.family); await loadModel(); if (!S.styles.length) S.styles = [newStyle("Regular")]; render(); return; }
  try {
    INFO = await (await api(`/api/info?family=${encodeURIComponent(S.base.family)}`)).json();
    if (INFO.file && S.base.file !== INFO.file) { S.base.file = INFO.file; save(); }  // keep the saved file name current
    await loadModel();
    if (!S.styles.length) S.styles = [makeStyle("Regular")];
    render(); settle();
  } catch (e) { setStatus(e.message, true); }
}
/* After axes stop moving, swap in the server's overlap-free outlines (only ink traps and fillets at overlaps differ). */
const axesKey = s => JSON.stringify(Object.entries(s.axes).sort());
let settleTimer = null;
function settle() {
  clearTimeout(settleTimer);
  if (!MODEL || !style() || isBlank()) return;
  const key = `${MODEL_KEY}|${axesKey(style())}`;
  if (SETTLED.has(key)) return;
  settleTimer = setTimeout(async () => {
    try {
      const j = await (await post("/api/instance", { family: S.base.family, file: S.base.file, axes: style().axes, features: S.skin.features })).json();
      if (SETTLED.size > 12) SETTLED.clear();
      SETTLED.set(key, E.fromJSON({ ...j, kern: MODEL.raw.kern, axes: [], avar: {} }));
      if (`${MODEL_KEY}|${axesKey(style())}` === key) schedule();
    } catch (e) { /* the live outlines stay on screen */ }
  }, 260);
}
/* Drawings made in the editor replace the base glyphs before the engine runs, for preview and export alike. */
const quadCache = new WeakMap();
function quadOf(d) { let q = quadCache.get(d); if (!q) { q = E.cubicToQuad(d.c, 0.75); quadCache.set(d, q); } return q; }
function withDrawings(font, drawings) {
  const names = Object.keys(drawings || {}); if (!names.length) return font;
  const glyphs = new Map(font.glyphs), cls = { ...font.cls }, ligs = new Map((S.ligs || []).map(l => [l.name, l]));
  for (const n of names) {
    if (glyphs.has(n)) glyphs.set(n, { a: drawings[n].a, c: quadOf(drawings[n]) });
    else if (ligs.has(n) && drawings[n].c.length) { // a ligature: a new glyph, shaped like its first letter's kind (lowercase, capital…)
      glyphs.set(n, { a: drawings[n].a, c: quadOf(drawings[n]) });
      const first = font.cmap.get(ligs.get(n).seq.codePointAt(0)); cls[n] = cls[n] || font.cls[first] || "o";
    }
  }
  return { ...font, glyphs, cls, _m: null };
}

/* ---------- ligatures: letter sequences replaced by one drawn glyph, for flowing joins and swashes ---------- */
const ligBySeq = seq => (S.ligs || []).find(l => l.seq === seq);
function ligNameFor(seq, font) {
  const parts = [...seq].map(ch => font.cmap.get(ch.codePointAt(0)));
  return parts.every(Boolean) ? parts.join("_") : null;
}
function addLig(seq, feat) {
  seq = (seq || "").trim();
  if ([...seq].length < 2 || [...seq].length > 6 || /\s/.test(seq)) { toast("Type 2 to 6 letters, with no spaces, e.g. ct or Th"); return; }
  if (ligBySeq(seq)) { openEditor(seq); return; }
  const name = ligNameFor(seq, MODEL);
  if (!name) { toast("One of those characters isn't in this font yet"); return; }
  S.ligs = [...(S.ligs || []), { seq, name, feat: feat || "liga" }]; save(); renderPanel();
  openEditor(seq);
}
function removeLig(seq) {
  const l = ligBySeq(seq); if (!l) return;
  if (!confirm(`Remove the ${seq} ligature and its drawings in every style?`)) return;
  S.ligs = S.ligs.filter(x => x !== l); for (const st of S.styles) if (st.glyphs) delete st.glyphs[l.name];
  save(); renderPanel(); changed();
}
// the letters of a ligature, set side by side, as a starting drawing
function composeLig(l, found, st) {
  const editable = n => E.simplifyCubic(E.quadToCubic(E.contoursOf(n, found)), found.upm / 500);
  let x = 0; const c = [];
  for (const ch of l.seq) {
    const n = found.cmap.get(ch.codePointAt(0)); if (!n) continue;
    const d = (st.glyphs && st.glyphs[n]) || drawingsFor(st)[n] || (found.glyphs.has(n) ? { a: found.glyphs.get(n).a, c: isBlank() ? [] : editable(n) } : null);
    if (!d) continue;
    for (const ct of d.c) c.push(ct.map(p => ({ ...p, x: p.x + x })));
    x += d.a;
  }
  return { a: Math.round(x), c };
}
function baseFont() {
  const s = style();
  const settled = SETTLED.get(`${MODEL_KEY}|${axesKey(s)}`);
  if (settled) return settled;
  return MODEL.axes.length ? E.atLocation(MODEL, s.axes) : MODEL;
}

/* ---------- key weights: draw a letter in two styles, every style between gets it automatically ---------- */
const WEIGHT_WORDS = [["hairline", 100], ["thin", 100], ["extralight", 200], ["ultralight", 200], ["semilight", 350], ["light", 300], ["book", 400], ["regular", 400], ["medium", 500], ["semibold", 600], ["demibold", 600], ["extrabold", 800], ["ultrabold", 800], ["bold", 700], ["black", 900], ["heavy", 900]];
function styleWeight(s) {
  if (s.axes && s.axes.wght != null) return +s.axes.wght;
  if (s.weight != null && s.weight !== "") return +s.weight;
  const n = (s.name || "").toLowerCase().replace(/[\s_-]/g, "");
  for (const [k, w] of WEIGHT_WORDS) if (n.includes(k)) return w;
  return 400;
}
const hasWghtAxis = () => !!(INFO && INFO.axes.some(a => a.tag === "wght"));
const drawSig = d => d.c.map(ct => ct.map(p => p.on ? "o" : "c").join("")).join("|");
const compatible = (a, b) => drawSig(a) === drawSig(b);
function keysFor(n, except) {
  const ks = S.styles.filter(x => x !== except && x.glyphs && x.glyphs[n]).map(x => ({ s: x, w: styleWeight(x), d: x.glyphs[n] })).sort((a, b) => a.w - b.w);
  return ks.filter((k, i) => i === 0 || k.w !== ks[i - 1].w);
}
const interpCache = new Map();
function interpDrawing(n, w, ks) {
  if (!ks.length) return null;
  const near = () => ks.reduce((b, k) => Math.abs(k.w - w) < Math.abs(b.w - w) ? k : b).d;
  if (ks.length === 1 || w <= ks[0].w || w >= ks[ks.length - 1].w) return isBlank() ? near() : null;
  let i = 0; while (ks[i + 1].w < w) i++;
  const A = ks[i], B = ks[i + 1];
  if (!compatible(A.d, B.d)) return near();
  const key = `${n}@${w}`, hit = interpCache.get(key);
  if (hit && hit.a === A.d && hit.b === B.d) return hit.d;
  const t = (w - A.w) / (B.w - A.w), L = (u, v) => u + (v - u) * t;
  const d = { a: Math.round(L(A.d.a, B.d.a)), c: A.d.c.map((ct, ci) => ct.map((p, pi) => { const q = B.d.c[ci][pi]; return { x: L(p.x, q.x), y: L(p.y, q.y), on: p.on, smooth: p.smooth }; })), between: [A.s.name, B.s.name] };
  interpCache.set(key, { a: A.d, b: B.d, d });
  return d;
}
/* Everything a style shows: its own drawings (key weights), plus letters drawn in other styles, blended to its weight. */
function drawingsFor(s) {
  const own = s.glyphs || {}, names = new Set();
  for (const x of S.styles) if (x !== s) for (const n of Object.keys(x.glyphs || {})) if (!own[n]) names.add(n);
  if (!names.size) return own;
  const out = { ...own }, w = styleWeight(s);
  for (const n of names) { const d = interpDrawing(n, w, keysFor(n, s)); if (d) out[n] = d; }
  return out;
}
function keyProblems() {
  const names = new Set(); for (const x of S.styles) for (const n of Object.keys(x.glyphs || {})) names.add(n);
  const bad = [];
  for (const n of names) { const ks = keysFor(n, null); for (let i = 1; i < ks.length; i++) if (!compatible(ks[i - 1].d, ks[i].d)) { bad.push([n, ks[i - 1].s.name, ks[i].s.name]); break; } }
  return bad;
}

/* ---------- auto-spacing: equal white area beside every letter (area method, reimplemented) ---------- */
function zoneOf(font, n) {
  const M = font.metrics, c = (font.cls || {})[n];
  return c === "u" ? [0, M.cap] : c === "f" ? [0, M.fig || M.cap] : [0, M.xh];
}
function whiteOf(contours, lo, hi, depth) {
  const P = E.profile(contours, lo, hi); if (P.xmin == null) return null;
  let l = 0, r = 0; const m = P.L.length;
  for (let i = 0; i < m; i++) { l += P.L[i] == null ? depth : Math.min(P.L[i] - P.xmin, depth); r += P.R[i] == null ? depth : Math.min(P.xmax - P.R[i], depth); }
  return { inL: l / m, inR: r / m, xmin: P.xmin, xmax: P.xmax };
}
function spacingTarget(font, cls) {
  const M = font.metrics, ref = { u: "H", f: "0" }[cls] || "n", n = font.cmap.get(ref.codePointAt(0)), g = n && font.glyphs.get(n);
  const [lo, hi] = zoneOf(font, n || ""), depth = M.xh * 0.15;
  const cts = n ? E.resolve(n, font.glyphs, font) : [];
  const w = cts.length ? whiteOf(cts, lo, hi, depth) : null;
  if (w) return ((w.xmin + w.inL) + (g.a - w.xmax + w.inR)) / 2;
  return { u: 0.12 * M.cap, f: 0.1 * (M.fig || M.cap) }[cls] || 0.1 * M.xh;
}
/* returns the drawing moved to its new sidebearings, or null when there's nothing to space */
function autoSpaceDrawing(n, d, font, air = 100) {
  const cls = (font.cls || {})[n] || "o", [lo, hi] = zoneOf(font, n), depth = font.metrics.xh * 0.15;
  const w = whiteOf(E.cubicToQuad(d.c, 1), lo, hi, depth); if (!w) return null;
  const t = spacingTarget(font, cls === "l" || cls === "o" ? "l" : cls) * air / 100;
  const L = Math.round(t - w.inL), R = Math.round(t - w.inR), dx = L - w.xmin;
  return { a: Math.max(0, Math.round(w.xmax + dx + R)), c: d.c.map(ct => ct.map(p => ({ ...p, x: Math.round(p.x + dx) }))) };
}

/* ---------- kerning pairs: added on top of the foundation's own kerning, in every style ---------- */
function extraKern(font) {
  const m = new Map(), k = font.upm / 1000;
  for (const p of S.kern || []) { const a = font.cmap.get(p.l.codePointAt(0)), b = font.cmap.get(p.r.codePointAt(0)); if (a && b && p.v) m.set(a + "\u0000" + b, (m.get(a + "\u0000" + b) || 0) + p.v * k); }
  return m;
}
const KERN_SUGGEST = ["AV", "AW", "AY", "AT", "AO", "LT", "LV", "LW", "LY", "TA", "Ta", "Te", "To", "Tr", "Ty", "Tu", "VA", "Va", "Ve", "Vo", "WA", "Wa", "We", "Wo", "YA", "Ya", "Ye", "Yo", "FA", "Fa", "Fo", "PA", "Pa", "Po", "rv", "ry", "r.", "y.", "v.", "w.", "T.", "V.", "Y.", "P.", "F.", "L'", "f.", "ff"];
/* how much a pair needs: compare the white between the two letters with the white between two of the reference letters */
function suggestKern(font, l, r) {
  const a = font.cmap.get(l.codePointAt(0)), b = font.cmap.get(r.codePointAt(0)); if (!a || !b) return null;
  const ga = font.glyphs.get(a), gb = font.glyphs.get(b); if (!ga || !gb) return null;
  const up = /\p{Lu}/u.test(l) && /\p{Lu}/u.test(r), mixed = !up && /\p{Lu}/u.test(l), M = font.metrics, lo = 0, hi = up ? M.cap : M.xh, depth = hi * 0.15;
  const gap = (A, B, gA) => { const pa = E.profile(E.resolve(A, font.glyphs, font), lo, hi), pb = E.profile(E.resolve(B, font.glyphs, font), lo, hi); if (pa.xmax == null || pb.xmin == null) return null; let s = 0; for (let i = 0; i < pa.R.length; i++) { const ra = pa.R[i] == null ? depth : Math.min(pa.xmax - pa.R[i], depth), lb = pb.L[i] == null ? depth : Math.min(pb.L[i] - pb.xmin, depth); s += ra + lb; } return (gA.a - pa.xmax) + pb.xmin + s / pa.R.length; };
  const refCh = up ? "H" : "n", rn = font.cmap.get(refCh.codePointAt(0)); if (!rn) return null;
  const ref = gap(rn, rn, font.glyphs.get(rn)), mine = gap(a, b, ga); if (ref == null || mine == null) return null;
  // what the pair needs in total, minus what the foundation (and the style's kerning strength) already gives it
  const st = style(), have = ((font.kern[a] || {})[b] || 0) * ((st.kern ?? 100) / 100);
  const v = Math.round(((ref - mine) * (mixed ? 0.5 : 1) - have) / font.k / 5) * 5;
  return Math.max(-200, Math.min(40, v));
}

/* ---------- UFO sources: keep drawing in Glyphs, FontLab, Fontra or RoboFont ---------- */
const xmlEsc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function plist(obj) {
  const val = (v, ind) => {
    const p = "  ".repeat(ind);
    if (Array.isArray(v)) return v.length ? `${p}<array>\n${v.map(x => val(x, ind + 1)).join("\n")}\n${p}</array>` : `${p}<array/>`;
    if (v && typeof v === "object") { const ks = Object.keys(v); return ks.length ? `${p}<dict>\n${ks.map(k => `${p}  <key>${xmlEsc(k)}</key>\n${val(v[k], ind + 1)}`).join("\n")}\n${p}</dict>` : `${p}<dict/>`; }
    if (typeof v === "number") return Number.isInteger(v) ? `${p}<integer>${v}</integer>` : `${p}<real>${+v.toFixed(3)}</real>`;
    if (typeof v === "boolean") return `${p}<${v}/>`;
    return `${p}<string>${xmlEsc(v)}</string>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${val(obj, 0)}\n</plist>\n`;
}
function glifFile(name, used) {
  let f = name.replace(/[\x00-\x1f"*+/:<>?[\]\\|\x7f]/g, "_").replace(/[A-Z]/g, c => c + "_");
  if (f.startsWith(".")) f = "_" + f.slice(1);
  let out = f, i = 1; while (used.has(out.toLowerCase())) out = `${f}${String(i++).padStart(2, "0")}`;
  used.add(out.toLowerCase()); return out + ".glif";
}
function glifXml(name, g, unis) {
  const r = v => Math.round(v);
  let o = `<?xml version="1.0" encoding="UTF-8"?>\n<glyph name="${xmlEsc(name)}" format="2">\n  <advance width="${r(g.a)}"/>\n`;
  for (const u of unis) o += `  <unicode hex="${u.toString(16).toUpperCase().padStart(4, "0")}"/>\n`;
  o += "  <outline>\n";
  if (g.k) for (const [b, x, y] of g.k) o += `    <component base="${xmlEsc(b)}"${x ? ` xOffset="${r(x)}"` : ""}${y ? ` yOffset="${r(y)}"` : ""}/>\n`;
  else for (const ct of g.c || []) {
    if (!ct.length) continue;
    o += "    <contour>\n";
    ct.forEach((p, i) => { const prev = ct[(i - 1 + ct.length) % ct.length]; o += `      <point x="${r(p[0])}" y="${r(p[1])}"${p[2] ? ` type="${prev[2] ? "line" : "qcurve"}"` : ""}/>\n`; });
    o += "    </contour>\n";
  }
  return o + "  </outline>\n</glyph>\n";
}
function ufoFiles(dir, R, inst, s, family) {
  const enc = t => new TextEncoder().encode(t), files = [], used = new Set(), contents = {}, unis = new Map();
  for (const [cp, n] of inst.cmap) { if (!unis.has(n)) unis.set(n, []); unis.get(n).push(cp); }
  const order = [...R.glyphs.keys()];
  for (const n of order) { const f = glifFile(n, used); contents[n] = f; files.push([`${dir}/glyphs/${f}`, enc(glifXml(n, R.glyphs.get(n), (unis.get(n) || []).sort((a, b) => a - b)))]); }
  const M = R.metrics, [maj, min] = (S.exp.version || "0.100").split(".").map(Number);
  const info = { familyName: family, styleName: s.name, unitsPerEm: R.upm, xHeight: Math.round(M.xh), capHeight: Math.round(M.cap), ascender: Math.round(M.asc), descender: Math.round(M.desc), versionMajor: maj || 0, versionMinor: min || 0, openTypeOS2WeightClass: Math.max(1, Math.min(1000, Math.round(styleWeight(s)))), italicAngle: -(+s.slant || 0) };
  info.copyright = isBlank() ? "Copyright 2026 MakeReign. All rights reserved." : `Copyright 2026 MakeReign. Based on ${S.base.family} (${INFO.licence}).`;
  if (S.exp.designer.trim()) info.openTypeNameDesigner = S.exp.designer.trim();
  const kern = {}, kf = (s.kern ?? 100) / 100, add = (a, b, v) => { if (!R.glyphs.has(a) || !R.glyphs.has(b) || !v) return; (kern[a] = kern[a] || {})[b] = Math.round(((kern[a] || {})[b] || 0) + v); };
  for (const [a, row] of Object.entries((MODEL && MODEL.kern) || {})) for (const [b, v] of Object.entries(row)) add(a, b, v * kf);
  for (const [ab, v] of extraKern(R)) { const [a, b] = ab.split("\u0000"); add(a, b, v); }
  files.push([`${dir}/metainfo.plist`, enc(plist({ creator: "com.makereign.typelab", formatVersion: 3 }))],
    [`${dir}/fontinfo.plist`, enc(plist(info))],
    [`${dir}/layercontents.plist`, enc(plist([["public.default", "glyphs"]]))],
    [`${dir}/glyphs/contents.plist`, enc(plist(contents))],
    [`${dir}/kerning.plist`, enc(plist(kern))],
    [`${dir}/lib.plist`, enc(plist({ "public.glyphOrder": order }))]);
  const ligs = (S.ligs || []).filter(l => R.glyphs.has(l.name)).map(l => ({ ...l, comps: [...l.seq].map(ch => inst.cmap.get(ch.codePointAt(0))) })).filter(l => l.comps.every(Boolean));
  if (ligs.length) {
    const fea = ["liga", "dlig"].map(t => { const rows = ligs.filter(l => (l.feat === "dlig" ? "dlig" : "liga") === t).sort((a, b) => b.comps.length - a.comps.length); return rows.length ? `feature ${t} {\n${rows.map(l => `    sub ${l.comps.join(" ")} by ${l.name};`).join("\n")}\n} ${t};\n` : ""; }).join("");
    files.push([`${dir}/features.fea`, enc(fea)]);
  }
  return files;
}
function designspace(family, entries) {
  const ws = entries.map(e => Math.round(styleWeight(e.s)));
  if (entries.length < 2 || new Set(ws).size !== ws.length) return null;
  const def = ws.reduce((b, w) => Math.abs(w - 400) < Math.abs(b - 400) ? w : b);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<designspace format="4.1">\n  <axes>\n    <axis tag="wght" name="Weight" minimum="${Math.min(...ws)}" maximum="${Math.max(...ws)}" default="${def}"/>\n  </axes>\n  <sources>\n${entries.map((e, i) => `    <source filename="${xmlEsc(e.dir)}" name="${xmlEsc(e.s.name)}" familyname="${xmlEsc(family)}" stylename="${xmlEsc(e.s.name)}">\n      <location><dimension name="Weight" xvalue="${ws[i]}"/></location>\n    </source>`).join("\n")}\n  </sources>\n</designspace>\n`;
}

/* ---------- styles ---------- */
function axisVal(a, spec) {
  if (spec === "max") return a.max;
  if (spec === "min") return a.min;
  if (spec === "min+") return Math.min(a.max, Math.max(a.min, a.min <= 14 && a.max >= 14 ? 14 : a.min));
  return Math.round(a.min + (a.max - a.min) * spec);
}
function makeStyle(name, preset) {
  const s = newStyle(name);
  for (const a of (INFO?.axes || [])) s.axes[a.tag] = a.default;
  const wq = (INFO?.axes || []).find(a => a.tag === "wght");
  if (wq && name === "Regular" && wq.min <= 400 && wq.max >= 400) s.axes.wght = 400;
  if (preset && PRESETS[preset]) {
    const p = PRESETS[preset];
    for (const a of INFO.axes) if (p[a.tag] != null && a.tag !== "wght") s.axes[a.tag] = axisVal(a, p[a.tag]);
    if (wq) s.axes.wght = Math.round(wq.min + (wq.max - wq.min) * p.wght);
    s.track = p.track; s.word = p.word; if (p.sb) s.sb = p.sb;
    if (!wq) s.weight = Math.round((100 + 800 * p.wght) / 10) * 10;
  }
  return s;
}

/* ---------- safe ranges: where each control still makes a coherent typeface ---------- */
function safeRange(k) {
  if (!FRAME) return null;
  const M = E.measure(FRAME.base), u = FRAME.base.k, f = S.fam;
  const xh2 = M.xh + (f.xh || 0) * u, cap2 = M.cap + (f.cap || 0) * u;
  const d = C[k]?.def ?? 0;
  // the foundation's own drawing is always inside the safe range
  const r = (lo, hi, why) => ({ lo: Math.round(Math.min(lo, d)), hi: Math.round(Math.max(hi, d)), why });
  switch (k) {
    case "xh": return r((0.6 * cap2 - M.xh) / u, (0.8 * cap2 - M.xh) / u, "Lowercase this far from the capitals stops reading as one family.");
    case "cap": return r((xh2 / 0.8 - M.cap) / u, (xh2 / 0.6 - M.cap) / u, "Capitals this far from the lowercase start to feel like a different typeface.");
    case "asc": return r(((xh2 * 1.28) - (M.asc + (f.xh || 0) * u)) / u, ((xh2 * 1.6) - (M.asc + (f.xh || 0) * u)) / u, "Ascenders this short blur b and p, h and n; this long and lines collide.");
    case "desc": return r((xh2 * 0.3 - Math.abs(M.desc)) / u, (xh2 * 0.6 - Math.abs(M.desc)) / u, "Descenders this short clip g and y; this long and lines collide.");
    case "fig": return r((cap2 * 0.85 - M.fig) / u, (cap2 * 1.05 - M.fig) / u, "Numbers this far from the capitals look borrowed from another font.");
    case "width": return r(-0.45 * M.nCounter / u, 0.6 * M.nCounter / u, "Past this, counters close up or letters fall apart.");
    case "vx": return r(0, 0.32 * M.nCounter / u, "Past this, the insides of n, m and u start to close.");
    case "vy": return r(0, 0.28 * M.oCounterH / u, "Past this, the eyes of e and a start to close.");
    case "square": return r(-30, 75, "At the extremes curves turn into corners or points.");
    case "aperture": return r(-8, 14, "Further than this and stroke ends collide with the letter.");
    case "termAngle": return r(-22, 22, "Steeper cuts start to look like mistakes rather than a style.");
    case "corner": return r(0, 0.6 * M.stem / u, "Beyond this, stroke ends turn fully round: a strong rounded style.");
    case "inner": return r(0, 0.45 * M.stem / u, "Large fillets start to fill in counters.");
    case "trapDepth": return r(0, 0.4 * M.stem / u, "Deeper traps cut into the strokes themselves.");
    case "stencil": return r(0, 0.35 * M.stem / u, "Wide gaps break letters into separate pieces.");
    case "barCap": return r(-0.14 * M.cap / u, 0.14 * M.cap / u, "Further and bowls of B, P, R get lopsided.");
    case "barLow": return r(-0.1 * M.xh / u, 0.1 * M.xh / u, "Further and the e's eye closes or opens too far.");
    case "barTilt": return r(-7, 7, "Steeper tilts read as broken letters.");
    case "slant": return r(-4, 14, "Beyond this, letters strain; real italics use their own drawings.");
    case "sb": return r(85, 125, "Spacing this far from the original fights the drawn rhythm.");
    case "dotSize": return r(70, 140, "Dots this size compete with the letters.");
    case "stress": return null;
    default: return null;
  }
}

/* ---------- render ---------- */
function render() { renderSteps(); renderPanel(); renderViews(); schedule(); setStatus(); $("#sample").value = S.ui.sample; }
function changed() { save(); schedule(); }
function renderSteps() {
  const nav = $("#steps"); nav.innerHTML = "";
  STEPS.forEach(([id, label], i) => nav.append(h("button", { "aria-current": S.step === id ? "step" : false, disabled: i > 0 && !MODEL, onclick: () => go(id) }, h("span", { class: "mono" }, `0${i}`), label)));
}
function renderPanel() {
  const p = $("#panel"), top = p.scrollTop; p.innerHTML = "";
  if (S.step !== "foundation" && !MODEL) { p.append(h("p", { class: "hint" }, S.base ? `Loading ${S.base.family}…` : "Choose a foundation first.")); return; }
  const [n, t, intro] = STAGE[S.step];
  p.append(h("span", { class: "mono quiet" }, n), h("h2", {}, t), h("p", { class: "hint" }, intro));
  ({ foundation: panelFoundation, blueprint: panelBlueprint, construction: panelBody, character: panelSkin, export: panelExport })[S.step](p);
  p.scrollTop = top;
}
function go(step) { S.step = step; save(); render(); $("#panel").scrollTop = 0; }
const tag = t => h("span", { class: `tag t-${t}`, title: TAGS[t][1] }, TAGS[t][0]);

function section(id, { tags = [], keys = [], onReset, extraChanged = 0 } = {}, ...body) {
  let [title, personality] = SECTIONS[id] || [id, ""];
  const open = !!S.ui.open[id];
  const nChanged = keys.filter(k => !isDef(k)).length + extraChanged;
  const resetBtn = (keys.length || onReset) ? h("button", {
    class: "link", disabled: !nChanged, onclick: e => {
      e.stopPropagation();
      keys.forEach(k => { scopeObj(C[k].scope)[k] = C[k].def; });
      onReset && onReset(); renderPanel(); changed(); toast(`${title} reset`);
    },
  }, "Reset") : null;
  const hd = h("div", { class: "sec-h", role: "button", tabindex: 0, "aria-expanded": open },
    h("span", { class: "caret" }, open ? "–" : "+"), h("b", {}, title),
    nChanged ? h("span", { class: "dot", title: `${nChanged} changed` }, nChanged) : null,
    h("span", { class: "sec-tags" }, tags.filter(t => t !== "glyph").map(tag)), resetBtn);
  const toggle = () => { S.ui.open[id] = !open; save(); renderPanel(); };
  hd.onclick = toggle; hd.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
  return h("section", { class: `sec${open ? " open" : ""}` }, hd,
    open ? h("div", { class: "sec-b" }, personality ? h("p", { class: "personality" }, personality) : null, ...body) : null);
}
function fmtV(k, v) {
  const c = C[k];
  if (v == null) return "Original";
  if (c.unit === "%") return `${Math.round(v)}%`;
  if (c.unit === "em") return `${v > 0 ? "+" : ""}${(+v).toFixed(3)} em`;
  if (c.unit === "°") return `${v > 0 && c.min < 0 ? "+" : ""}${(+v).toFixed(c.step < 1 ? 1 : 0)}°`;
  return `${v > 0 && c.min < 0 ? "+" : ""}${Math.round(v)}`;
}
/* One slider: plain label, trade term, safe band on the track, and a note when you push past it. */
function control(k) {
  const c = C[k], disabled = !!(c.needs && !getV(c.needs));
  const v = getV(k), safe = safeRange(k);
  const val = h("span", { class: "val" }, fmtV(k, v));
  const metric = c.metric && FRAME ? h("span", { class: "metric" }) : null;
  const note = h("div", { class: "push" });
  const r = h("input", { type: "range", min: c.min, max: c.max, step: c.step, value: v ?? c.min, "aria-label": c.label, disabled });
  if (safe) {
    const pct = x => ((clampN(x, c.min, c.max) - c.min) / (c.max - c.min)) * 100;
    r.style.setProperty("--s0", `${pct(safe.lo)}%`); r.style.setProperty("--s1", `${pct(safe.hi)}%`); r.classList.add("banded");
  }
  const update = () => {
    const cur = getV(k);
    val.textContent = fmtV(k, cur);
    if (metric) {
      const M = E.measure(FRAME.base), u = FRAME.base.k, b = c.metric === "desc" ? Math.abs(M.desc) : M[c.metric];
      const extra = c.metric === "asc" ? (S.fam.xh || 0) : 0;
      metric.textContent = `${Math.round(b / u)} → ${Math.round((b + (cur + extra) * u) / u)} per 1000`;
    }
    const out = safe && cur != null && cur !== c.def && (cur < safe.lo - 0.5 || cur > safe.hi + 0.5);
    note.textContent = out ? `Pushing it. ${safe.why}` : "";
    wrap.classList.toggle("pushing", !!out);
  };
  r.oninput = () => { scopeObj(c.scope)[k] = parseFloat(r.value); update(); changed(); };
  r.onchange = () => renderPanel();
  const reset = h("button", { class: "link sm", title: "Reset this control", disabled: isDef(k) || disabled, onclick: () => { scopeObj(c.scope)[k] = c.def; renderPanel(); changed(); } }, "↺");
  const wrap = h("div", { class: `ctl${disabled ? " off" : ""}${isDef(k) ? "" : " changed"}` },
    h("div", { class: "top-line" }, h("span", { class: "lbl" }, c.label, h("span", { class: "term" }, c.term), tag(c.tag)), h("span", { class: "row tight" }, val, reset)),
    r, h("div", { class: "why" }, c.why, metric ? " " : null, metric), note);
  update();
  return wrap;
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function axisControl(a) {
  const [label, why] = AXIS[a.tag] || [a.name, ""];
  const step = (a.max - a.min) > 20 ? 1 : 0.1;
  const get = () => style().axes[a.tag] ?? a.default;
  const fmt = () => step < 1 ? (+get()).toFixed(1) : Math.round(get());
  const val = h("span", { class: "val" }, fmt());
  const r = h("input", { type: "range", min: a.min, max: a.max, step, value: get(), "aria-label": label });
  r.oninput = () => { style().axes[a.tag] = parseFloat(r.value); val.textContent = fmt(); changed(); settle(); };
  r.onchange = () => renderPanel();
  return h("div", { class: `ctl${get() !== a.default ? " changed" : ""}` },
    h("div", { class: "top-line" }, h("span", { class: "lbl" }, label, h("span", { class: "term" }, a.tag), tag("axis")), val),
    r, h("div", { class: "why" }, why, ` Range ${Math.round(a.min)} to ${Math.round(a.max)}.`));
}
const locked = list => h("div", { class: "locked" }, list.map(([l, w]) => h("div", { class: "lock-row" }, h("div", { class: "top-line" }, h("span", { class: "lbl" }, l), tag("glyph")), h("div", { class: "why" }, w))));
function reportLine(key, none) {
  const n = FRAME?.out?.report?.[key];
  return n === 0 ? h("p", { class: "fine warnline" }, none) : null;
}

/* ---------- 00 Foundation ---------- */
function pickedCard(withChange) {
  if (isBlank()) {
    const drawn = Object.keys(style().glyphs || {}).length;
    return h("div", { class: "picked" },
      h("div", { class: "row", style: "justify-content:space-between" }, h("b", {}, INFO.family), h("span", { class: "pill" }, "Original")),
      h("div", { class: "fine" }, `Blank canvas · ${drawn} of ${BLANK_CHARS.length - 1} characters drawn · 1000 units per em`),
      h("div", { class: "metrics-row mono" }, [["x-height", BLANK_METRICS.xh], ["Caps", BLANK_METRICS.cap], ["Asc", BLANK_METRICS.asc], ["Desc", Math.abs(BLANK_METRICS.desc)]].map(([l, v]) => h("span", {}, h("i", {}, l), v))),
      h("div", { class: "fine" }, "Starting guides. Draw to them, then move them later with the proportion controls: your drawings follow."),
      withChange ? h("button", { class: "btn ghost sm change", onclick: () => go("foundation") }, "Change foundation") : null);
  }
  const M = E.measure(baseFont()), u = MODEL.k;
  return h("div", { class: "picked" },
    h("div", { class: "row", style: "justify-content:space-between" }, h("b", {}, INFO.family), h("span", { class: "pill" }, INFO.licence)),
    h("div", { class: "fine" }, `${INFO.axes.length ? INFO.axes.length + " axes · " : "Static · "}${INFO.glyphs} glyphs · ${INFO.upm} units per em`),
    h("div", { class: "metrics-row mono" }, [["x-height", M.xh], ["Caps", M.cap], ["Asc", M.asc], ["Desc", Math.abs(M.desc)], ["Stem", M.stem]].map(([l, v]) => h("span", {}, h("i", {}, l), Math.round(v / u)))),
    h("div", { class: "fine" }, "Measured per 1000 units, so foundations compare fairly."),
    h("div", { class: "caps" }, capList()),
    withChange ? h("button", { class: "btn ghost sm change", onclick: () => go("foundation") }, "Change foundation") : null);
}
function blankCard() {
  const nm = h("input", { class: "input wide", placeholder: "Name it, e.g. Exploration Sans", maxlength: 40, "aria-label": "New typeface name" });
  return h("div", { class: "blank-card" },
    h("b", {}, "Start from a blank canvas"),
    h("p", { class: "fine" }, "Draw an original typeface with the pen and point tools. Everything you draw is MakeReign's own, all rights reserved."),
    h("div", { class: "row" }, nm, h("button", { class: "btn sm", onclick: () => { if (MODEL && !confirm("Start a new blank typeface? Your current settings stay saved in Setups only if you saved them.")) return; startBlank(nm.value); } }, "Start blank")));
}
function panelFoundation(p) {
  p.append(blankCard());
  if (MODEL && INFO && !isBlank()) {
    p.append(h("div", { class: "mono quiet sel-lbl" }, "Your foundation"), pickedCard(false),
      h("button", { class: "btn sm next-top", onclick: () => go("blueprint") }, "Next: Blueprint"),
      h("p", { class: "fine" }, "Switch at any time: your blueprint, construction and character settings carry over to the new foundation."));
  }
  if (isBlank()) p.append(h("div", { class: "mono quiet sel-lbl" }, "Your blank typeface"), pickedCard(false), h("button", { class: "btn sm next-top", onclick: () => go("blueprint") }, "Next: Blueprint"));
  p.append(h("div", { class: "mono quiet sel-lbl" }, "Or build on an open-source foundation"), ...pickerBody());
}

/* ---------- 01 Blueprint ---------- */
function panelBlueprint(p) {
  p.append(pickedCard(true));
  p.append(section("prop", { tags: ["outline"], keys: ["xh", "cap", "asc", "desc", "fig", "width"] },
    h("p", { class: "fine sec-note" }, "Strokes keep their thickness while the spaces between them stretch, so letters keep their construction. The darker part of each track is the safe working range."),
    ...["xh", "cap", "asc", "desc", "fig", "width"].map(control)));
  p.append(h("button", { class: "btn sm next", onclick: () => go("construction") }, "Next: Construction"));
}
function capList() {
  const has = t => INFO.axes.some(a => a.tag === t);
  const items = [["Weight axis", has("wght")], ["Width axis", has("wdth")], ["Optical size", has("opsz")], ["Alternates", INFO.features.some(f => /^(ss|cv)|salt/.test(f.tag))], ["Figure options", INFO.features.some(f => /tnum|onum|lnum|zero/.test(f.tag))]];
  return h("div", { class: "chips" }, h("span", { class: "cap-chip ok" }, "✓ Every Lab control"), items.map(([l, ok]) => h("span", { class: `cap-chip${ok ? " ok" : ""}` }, ok ? "✓ " : "– ", l)));
}
function pickerBody() {
  const q = h("input", { class: "input", type: "search", placeholder: "Search families", value: S.ui.q, style: "width:100%" });
  q.oninput = () => { S.ui.q = q.value; shown = 80; save(); drawList(); };
  const cats = h("div", { class: "chips", style: "margin:12px 0" }, CATS.map(c => h("button", { class: "chip", "aria-pressed": S.ui.cat === c, onclick: () => { S.ui.cat = c; shown = 80; save(); renderPanel(); } }, c)));
  const vo = h("input", { type: "checkbox" }); vo.checked = S.ui.variableOnly;
  vo.onchange = () => { S.ui.variableOnly = vo.checked; shown = 80; save(); drawList(); };
  const sort = h("select", { class: "input" }, [["popular", "Popular"], ["new", "Newest"], ["az", "A to Z"]].map(([v, l]) => h("option", { value: v, selected: S.ui.sort === v }, l)));
  sort.onchange = () => { S.ui.sort = sort.value; save(); drawList(); };
  const list = h("div", { class: "list", id: "famList" }), more = h("div", { id: "famMore" });
  loadCatalogue().then(drawList).catch(e => list.append(h("p", { class: "err" }, e.message)));
  return [q, cats, h("div", { class: "row", style: "justify-content:space-between" }, h("label", { class: "check" }, vo, "Variable fonts only"), sort), list, more];
}
function drawList() {
  const list = $("#famList"); if (!list || !CAT) return;
  let rows = CAT.filter(f => (S.ui.cat === "All" || f.category === S.ui.cat) && (!S.ui.variableOnly || f.axes.length) && (!S.ui.q || f.family.toLowerCase().includes(S.ui.q.toLowerCase())));
  rows.sort(S.ui.sort === "az" ? (a, b) => a.family.localeCompare(b.family) : S.ui.sort === "new" ? (a, b) => b.added.localeCompare(a.added) : (a, b) => a.popularity - b.popularity);
  list.innerHTML = "";
  rows.slice(0, shown).forEach(f => {
    const nm = h("span", { class: "nm" }, f.family);
    list.append(h("button", { class: "fam", "aria-selected": S.base?.family === f.family, onclick: () => selectBase(f) }, nm, h("span", { class: "ax" }, f.axes.length ? axList(f.axes) : `${f.weights[0]}–${f.weights[1]}`)));
    lazyName(nm, f.family);
  });
  const more = $("#famMore"); more.innerHTML = "";
  if (rows.length > shown) more.append(h("button", { class: "btn ghost sm more", onclick: () => { shown += 120; drawList(); } }, `Show more (${rows.length - shown})`));
  if (!rows.length) list.append(h("p", { class: "hint" }, "No families match."));
}
const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; io.unobserve(e.target); if (DEV_NO_GOOGLE) return;
  const fam = e.target.dataset.fam;
  document.head.append(h("link", { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam).replace(/%20/g, "+")}&text=${encodeURIComponent(fam)}&display=swap` }));
  e.target.style.fontFamily = `"${fam}", var(--sans)`;
})) : null;
function axList(ax) { const t = ax.map(a => a[0]); return t.length > 4 ? `${t.slice(0, 3).join(" ")} +${t.length - 3}` : t.join(" "); }
function lazyName(el, fam) { el.dataset.fam = fam; io?.observe(el); }

/* ---------- 02 Construction ---------- */
function stylesBar() {
  const chips = h("div", { class: "chips" }, S.styles.map((s, i) => h("button", { class: "chip", "aria-pressed": i === S.active, onclick: () => { S.active = i; save(); render(); settle(); } }, s.name)));
  const add = h("select", { class: "input sel-sm" }, h("option", { value: "" }, "+ Add style"), Object.keys(PRESETS).concat("Duplicate current", "Blank").map(n => h("option", { value: n }, n)));
  add.onchange = () => {
    const n = add.value; if (!n) return;
    const root = n === "Blank" ? "Style" : n === "Duplicate current" ? style().name : n;
    let name = root, k = 2; while (S.styles.some(s => s.name === name)) name = `${root} ${k++}`;
    const ns = n === "Duplicate current" ? { ...JSON.parse(JSON.stringify(style())), name } : makeStyle(name, PRESETS[n] ? n : null);
    if (isBlank() && n !== "Duplicate current") ns.glyphs = JSON.parse(JSON.stringify(style().glyphs || {}));
    S.styles.push(ns); S.active = S.styles.length - 1; save(); render(); settle();
  };
  chips.append(add);
  const nm = h("input", { class: "input style-name", value: style().name, "aria-label": "Style name", maxlength: 30 });
  nm.onchange = () => { style().name = nm.value.trim() || "Regular"; save(); render(); };
  let wt = null;
  if (!hasWghtAxis()) {
    wt = h("input", { class: "input", type: "number", min: 1, max: 1000, step: 10, value: styleWeight(style()), style: "width:84px", "aria-label": "Weight number", title: "Weight number (100 Thin to 900 Black): places this style between your key weights" });
    wt.onchange = () => { const v = clampN(Math.round(+wt.value || 400), 1, 1000); style().weight = v; wt.value = v; save(); schedule(); renderPanel(); };
  }
  return h("div", { class: "styles-bar" }, h("div", { class: "mono quiet" }, "Styles in the family"), chips,
    h("div", { class: "row" }, nm, wt ? h("label", { class: "fine wt-lbl" }, "Weight ", wt) : null, S.styles.length > 1 ? h("button", { class: "btn ghost sm", onclick: () => { S.styles.splice(S.active, 1); S.active = 0; save(); render(); settle(); } }, "Remove") : null),
    h("p", { class: "fine" }, "Everything in Construction shapes the selected style only. Make a Display, a Text and a Micro and tune each for its job."));
}
SECTIONS.drawings = ["Drawings & key weights", "Your own letterforms. Draw a letter in your lightest and boldest styles (the key weights) and every style in between gets it automatically. Every control above still works on them."];
function drawingsSection() {
  const st = style(), own = Object.keys(st.glyphs || {}), all = drawingsFor(st), blended = Object.keys(all).filter(n => !st.glyphs[n]);
  const rev = new Map(); for (const [cp, n] of FRAME ? FRAME.foundation.cmap : []) if (!rev.has(n)) rev.set(n, String.fromCodePoint(cp));
  const chip = (n, cls) => h("button", { class: `chip ${cls}`, title: cls === "blend" ? `Blended from ${(all[n].between || []).join(" and ") || "another style"}: edit it to make it a key drawing` : "Key drawing", onclick: () => openEditor(rev.get(n) || n) }, rev.get(n) || n);
  const bad = keyProblems();
  const air = h("input", { type: "range", min: 70, max: 140, step: 1, value: st.air || 100, "aria-label": "Spacing tightness" });
  const airV = h("span", { class: "mono" }, `${st.air || 100}%`);
  air.oninput = () => { airV.textContent = `${air.value}%`; };
  air.onchange = () => { st.air = +air.value; save(); };
  const spaceAll = () => {
    const font = FRAME.foundation; let k = 0;
    for (const n of own) { const d = autoSpaceDrawing(n, st.glyphs[n], withDrawings(font, drawingsFor(st)), st.air || 100); if (d) { st.glyphs[n] = d; k++; } }
    save(); schedule(); renderPanel(); toast(k ? `Spaced ${k} drawing${k > 1 ? "s" : ""} in ${st.name}` : "Nothing to space yet");
  };
  return section("drawings", { tags: ["outline", "spacing"], extraChanged: own.length, onReset: () => { st.glyphs = {}; } },
    own.length ? h("div", {}, h("div", { class: "mono quiet sub-lbl" }, `Key drawings in ${st.name} (weight ${Math.round(styleWeight(st))})`), h("div", { class: "chips" }, own.map(n => chip(n, "key"))))
      : h("p", { class: "fine" }, isBlank() ? "Nothing drawn in this style yet. Click a letter in the preview, then Draw this letter, or double-click any letter." : "No glyphs redrawn in this style yet. Click a letter in the preview, then Edit outline, or double-click any letter."),
    blended.length ? h("div", {}, h("div", { class: "mono quiet sub-lbl" }, "Blended from your key weights"), h("div", { class: "chips" }, blended.map(n => chip(n, "blend")))) : null,
    bad.length ? h("div", { class: "err" }, `${bad.map(([n, a, b]) => `${rev.get(n) || n} (${a} and ${b})`).join(", ")}: the drawings don't match point for point, so the weights between them can't blend. Open the heavier one, choose Start from… and pick the lighter style's drawing, then reshape it without adding or deleting points.`) : null,
    S.styles.length > 1 ? h("p", { class: "fine" }, `Styles blend by their weight number${hasWghtAxis() ? " (the Weight axis)" : ""}. A letter drawn in only one style ${isBlank() ? "is used as it is in the others" : "stays in that style"} until you draw a second key.`) : h("p", { class: "fine" }, "Add a second style (a Bold, say) and draw the same letters there: everything between blends automatically."),
    own.length ? h("div", { class: "row space-row" }, h("button", { class: "btn ghost sm", onclick: spaceAll }, "Auto-space my drawings"), h("label", { class: "fine" }, "Tightness ", air, " ", airV)) : null,
    own.length ? h("p", { class: "fine" }, `Gives each drawing the same amount of white on both sides as your ${isBlank() ? "n and H" : "foundation's n and H"}, so round letters sit closer and straight ones further apart.`) : null);
}
SECTIONS.kerning = ["Kerning pairs", "Fix the gaps that spacing alone can't: AV, To, LT, r. These add to the foundation's own kerning and apply to every style."];
function kernSection() {
  const font = FRAME ? FRAME.out : null;
  const list = h("div", { class: "kern-list" });
  const pairRow = (p, i) => {
    const prev = h("div", { class: "kern-prev" });
    const paint = () => { prev.innerHTML = ""; if (font) prev.append(lineSvg(FRAME.out, `${/\p{Lu}/u.test(p.l) ? "H" : "n"}${p.l}${p.r}${/\p{Lu}/u.test(p.r) ? "H" : "n"}`, 34)); };
    const val = h("span", { class: "mono kern-v" }, p.v > 0 ? `+${p.v}` : `${p.v}`);
    const rg = h("input", { type: "range", min: -200, max: 100, step: 5, value: p.v, "aria-label": `Kerning ${p.l}${p.r}` });
    rg.oninput = () => { p.v = +rg.value; val.textContent = p.v > 0 ? `+${p.v}` : `${p.v}`; frame(); paint(); };
    rg.onchange = () => save();
    setTimeout(paint);
    return h("div", { class: "kern-row" }, h("b", { class: "kern-pair" }, p.l + p.r), prev, rg, val, h("button", { class: "x", "aria-label": "Remove pair", onclick: () => { S.kern.splice(i, 1); save(); schedule(); renderPanel(); } }, "×"));
  };
  (S.kern || []).forEach((p, i) => list.append(pairRow(p, i)));
  const inp = h("input", { class: "input", maxlength: 2, placeholder: "AV", style: "width:64px", "aria-label": "Pair to kern" });
  const add = () => {
    const t = [...inp.value]; if (t.length !== 2) { toast("Type two characters, like AV"); return; }
    if (S.kern.some(p => p.l === t[0] && p.r === t[1])) { toast("That pair is already in the list"); return; }
    const v = font ? suggestKern(font, t[0], t[1]) : 0;
    S.kern.unshift({ l: t[0], r: t[1], v: v || 0 }); inp.value = ""; save(); schedule(); renderPanel();
  };
  inp.onkeydown = e => { if (e.key === "Enter") add(); };
  const suggest = () => {
    if (!font) return; let k = 0;
    for (const pr of KERN_SUGGEST) { const [l, r] = [...pr]; if (S.kern.some(p => p.l === l && p.r === r)) continue; const v = suggestKern(font, l, r); if (v && v <= -10) { S.kern.push({ l, r, v }); k++; } }
    save(); schedule(); renderPanel(); toast(k ? `Added ${k} pairs: check each one by eye and adjust` : "No common pairs need extra kerning");
  };
  return section("kerning", { tags: ["spacing"], extraChanged: (S.kern || []).filter(p => p.v).length, onReset: () => { S.kern = []; } },
    h("div", { class: "row" }, inp, h("button", { class: "btn ghost sm", onclick: add }, "Add pair"), h("button", { class: "btn ghost sm", onclick: suggest }, "Suggest common pairs")),
    list.childNodes.length ? list : h("p", { class: "fine" }, "No pairs yet. Type a pair and press Add: Type Lab suggests a starting value from the white between the letters, then you adjust by eye."),
    h("p", { class: "fine" }, "Units per 1000. Negative pulls the letters together."));
}
function panelBody(p) {
  p.append(stylesBar());
  p.append(drawingsSection());
  const axChanged = INFO.axes.filter(a => (style().axes[a.tag] ?? a.default) !== a.default).length;
  p.append(section("axes", { tags: ["axis"], extraChanged: axChanged, onReset: () => { for (const a of INFO.axes) style().axes[a.tag] = a.default; settle(); } },
    ...(INFO.axes.length ? INFO.axes.map(axisControl) : [h("p", { class: "hint" }, "This foundation has fixed styles, so it has no axes. Everything below still works.")])));
  p.append(section("weight", { tags: ["outline"], keys: ["vx", "vy", "stress"] }, control("vx"), control("vy"), control("stress"),
    h("p", { class: "fine sec-note" }, "To go lighter, use the Weight axis above: these add weight by direction, so you control the contrast.")));
  p.append(section("construction", { tags: ["outline", "glyph"], keys: ["square", "aperture"] }, control("square"), control("aperture"),
    reportLine("apertures", "This foundation's stroke ends are curved, so Openness has nothing to grip. Try another foundation for this."), locked(LOCKED.construction)));
  p.append(section("spacing", { tags: ["spacing"], keys: ["sb", "track", "word", "kern"] }, ...["sb", "track", "word", "kern"].map(control)));
  p.append(kernSection());
  p.append(section("posture", { tags: ["outline", "glyph"], keys: ["slant"] }, control("slant"), locked(LOCKED.posture)));
  p.append(h("button", { class: "btn sm next", onclick: () => go("character") }, "Next: Character"));
}

/* ---------- 03 Character ---------- */
function panelSkin(p) {
  p.append(section("terminals", { tags: ["outline", "glyph"], keys: ["termAngle", "corner", "inner", "trapDepth", "trapSize", "stencil"] },
    control("termAngle"), reportLine("terminals", "No angled stroke ends found in this foundation: its curves end in rounded or flat-to-the-curve cuts."),
    control("corner"), control("inner"), control("trapDepth"), control("trapSize"), control("stencil"), locked(LOCKED.terminals)));
  const alts = INFO.features.filter(f => !/tnum|onum|lnum|zero|case/.test(f.tag)), figs = INFO.features.filter(f => /tnum|onum|lnum|zero|case/.test(f.tag));
  const chipset = list => h("div", { class: "chips" }, list.map(f => h("button", {
    class: "chip", "aria-pressed": S.skin.features.includes(f.tag), title: f.tag,
    onclick: async () => { const on = S.skin.features.includes(f.tag); S.skin.features = on ? S.skin.features.filter(x => x !== f.tag) : [...S.skin.features, f.tag]; save(); renderPanel(); try { await loadModel(); setStatus(); schedule(); settle(); } catch (e) { toast(e.message); } },
  }, f.label)));
  const dotChips = h("div", { class: "chips" }, DOTS.map(([v, l]) => h("button", { class: "chip", "aria-pressed": (S.skin.dotShape || "drawn") === v, onclick: () => { S.skin.dotShape = v; renderPanel(); changed(); } }, l)));
  const featCount = S.skin.features.length + (S.skin.dotShape && S.skin.dotShape !== "drawn" ? 1 : 0);
  p.append(section("character", { tags: ["outline", "glyph"], keys: ["barCap", "barLow", "barTilt", "dotSize"], extraChanged: featCount, onReset: () => { S.skin.dotShape = "drawn"; } },
    control("barCap"), control("barLow"), control("barTilt"),
    h("div", { class: "ctl" }, h("div", { class: "top-line" }, h("span", { class: "lbl" }, "Dot shape", h("span", { class: "term" }, "i j . : ! ?"), tag("outline"))), dotChips,
      h("div", { class: "why" }, "Square dots feel digital and engineered; round ones warm; diamonds sharp and decorative.")),
    control("dotSize"),
    h("div", { class: "ctl" }, h("div", { class: "top-line" }, h("span", { class: "lbl" }, "Alternate letters", h("span", { class: "term" }, "stylistic sets"), tag("outline"))),
      alts.length ? chipset(alts) : h("p", { class: "hint" }, "This foundation has no built-in alternates."), h("div", { class: "why" }, "Shapes the foundation's designer drew as options. Switched on, they become your default letters.")),
    h("div", { class: "ctl" }, h("div", { class: "top-line" }, h("span", { class: "lbl" }, "Figure style", h("span", { class: "term" }, "numerals"), tag("outline"))),
      figs.length ? chipset(figs) : h("p", { class: "hint" }, "No figure options in this foundation."), h("button", { class: "btn ghost sm", onclick: () => { S.ui.view = "numerals"; save(); renderViews(); schedule(); } }, "Show Numerals & Symbols")),
    locked(LOCKED.glyphs)));
  p.append(panelLigs());
  p.append(h("button", { class: "btn sm next", onclick: () => go("export") }, "Next: Export"));
}
SECTIONS.ligs = ["Ligatures & flow", "Where letters meet, they can flow into each other: a joined ct, a swashed Th, an AL that shares a stroke. Draw the joined form once; apps swap it in whenever someone types those letters."];
function panelLigs() {
  const inp = h("input", { class: "input", placeholder: "Letters, e.g. ct, Th, AL", maxlength: 6, "aria-label": "Ligature letters" });
  const feat = h("select", { class: "input sel-sm", "aria-label": "When it's used", title: "Always on: apps use it automatically. Optional: only when someone turns on discretionary ligatures." }, h("option", { value: "liga" }, "Always on"), h("option", { value: "dlig" }, "Optional"));
  const go2 = () => addLig(inp.value, feat.value);
  inp.onkeydown = e => { if (e.key === "Enter") go2(); };
  const list = (S.ligs || []).map(l => {
    const drawn = S.styles.filter(st => st.glyphs && st.glyphs[l.name] && st.glyphs[l.name].c.length).map(st => st.name);
    return h("li", { class: "lig-row" },
      h("span", { class: "lig-seq" }, l.seq),
      h("span", { class: "fine" }, `${l.feat === "dlig" ? "Optional" : "Always on"} · ${drawn.length ? `drawn in ${drawn.join(", ")}` : "not drawn yet"}`),
      h("button", { class: "btn ghost sm", onclick: () => openEditor(l.seq) }, drawn.length ? "Edit" : "Draw"),
      h("button", { class: "btn ghost sm", onclick: () => { l.feat = l.feat === "dlig" ? "liga" : "dlig"; save(); renderPanel(); }, title: "Switch between always on and optional" }, l.feat === "dlig" ? "Make always on" : "Make optional"),
      h("button", { class: "link", onclick: () => removeLig(l.seq) }, "Remove"));
  });
  return section("ligs", { tags: ["glyph"] },
    h("div", { class: "row lig-new" }, inp, feat, h("button", { class: "btn sm", onclick: go2 }, "Create")),
    list.length ? h("ul", { class: "lig-list" }, list) : h("p", { class: "hint" }, "No ligatures yet. Classic ones: ct, st, fi, fl, ff, Th. For display faces, try pairs that share a stroke, like LA, AV or NE."),
    h("div", { class: "why" }, "The editor opens with the letters side by side: join them with the Pen or Brush, add a swash with Detail, then preview them in Words. A ligature drawn in one style only is exported in that style only."));
}

/* ---------- 04 Export ---------- */
function nameProblem(v) {
  const n = v.trim().toLowerCase();
  if (isBlank()) return /^[A-Za-z0-9 ]{1,40}$/.test(v.trim()) ? null : "Letters, numbers and spaces only, up to 40 characters.";
  const bad = (INFO.rfn || []).find(r => n.includes(r.toLowerCase()));
  if (bad) return `"${bad}" is the original font's reserved name, so it can't be in yours.`;
  if (n === S.base.family.toLowerCase()) return "Give it a new name, different from the original.";
  if (!/^[A-Za-z0-9 ]{1,40}$/.test(v.trim())) return "Letters, numbers and spaces only, up to 40 characters.";
  return null;
}
SECTIONS.name = ["Name & credits", "What people will see in their font menus, and who made it."];
SECTIONS.weights = ["Styles in the family", "Each style becomes its own font file."];
SECTIONS.metrics = ["Line spacing & technical", "How apps space lines by default, plus the technical facts of your fonts."];
SECTIONS.features = ["OpenType features", "Alternates you switched on are baked in as the default letters, so they work everywhere, even in apps without an OpenType menu."];
SECTIONS.formats = ["Formats & specimen", "Desktop fonts for design apps, web fonts for sites, and a specimen page to share."];
function panelExport(p) {
  const nm = h("input", { class: "input wide", value: S.exp.familyName, maxlength: 40, "aria-label": "Family name" });
  const warn = h("div"), check = () => { warn.innerHTML = ""; const e = nameProblem(nm.value); if (e) warn.append(h("div", { class: "err" }, e)); };
  nm.oninput = () => { S.exp.familyName = nm.value; save(); check(); };
  const des = h("input", { class: "input wide", value: S.exp.designer, maxlength: 60, placeholder: "Your name", "aria-label": "Designer" });
  des.oninput = () => { S.exp.designer = des.value; save(); };
  const ver = h("input", { class: "input", value: S.exp.version, maxlength: 7, style: "width:110px", "aria-label": "Version" });
  ver.oninput = () => { S.exp.version = ver.value.trim(); save(); };
  p.append(section("name", {}, h("label", { class: "fld" }, h("span", { class: "mono quiet" }, "Family name"), nm), warn,
    h("label", { class: "fld" }, h("span", { class: "mono quiet" }, "Designer"), des),
    h("label", { class: "fld" }, h("span", { class: "mono quiet" }, "Version"), ver, h("span", { class: "fine" }, "0.100 for a first draft, 1.000 for release.")),
    h("p", { class: "fine" }, `Written into every font: copyright MakeReign, the original designer's credit and the ${INFO.licence} licence.`)));
  p.append(section("weights", { tags: ["axis"] },
    h("ul", { class: "sum" }, S.styles.map((s, i) => h("li", {}, h("button", { class: "link", onclick: () => { S.active = i; go("construction"); } }, s.name), h("span", { class: "fine" }, styleSummary(s))))),
    h("button", { class: "btn ghost sm", onclick: () => go("construction") }, "Add or edit styles")));
  p.append(section("metrics", { tags: ["metrics"], keys: ["lineGap"] }, control("lineGap"),
    h("p", { class: "fine" }, `TrueType outlines, ${INFO.upm} units per em. Vertical metrics are recalculated to fit every glyph, so taller ascenders or deeper descenders never clip in apps. Overlaps are merged and hinting is removed (modern screens don't need it).`)));
  const feats = S.skin.features.map(t => INFO.features.find(f => f.tag === t)?.label || t);
  p.append(section("features", {}, feats.length ? h("div", { class: "chips" }, feats.map(f => h("span", { class: "chip static" }, f))) : h("p", { class: "fine" }, "No alternates switched on. Kerning and the foundation's standard features (ligatures and the like) are kept."),
    h("button", { class: "btn ghost sm", onclick: () => go("character") }, "Change in Character")));
  const f = h("div");
  [["otf", "OTF", "Desktop apps: Figma, Adobe"], ["ttf", "TTF", "Desktop apps and Office"], ["woff2", "WOFF2", "Websites"], ["ufo", "UFO sources", "Keep drawing in Glyphs, FontLab, Fontra or RoboFont"]].forEach(([k, l, d]) => {
    const cb = h("input", { type: "checkbox" }); cb.checked = S.exp.formats.includes(k);
    cb.onchange = () => { S.exp.formats = cb.checked ? [...new Set([...S.exp.formats, k])] : S.exp.formats.filter(x => x !== k); save(); };
    f.append(h("label", { class: "check" }, cb, h("b", {}, l), h("span", { class: "fine" }, d)));
  });
  p.append(section("formats", {}, f, h("p", { class: "fine" }, "Every download also has specimen.html (open it in a browser), README.md, the licence and recipe.json to reopen your work here.")));
  p.append(h("div", { class: "summary" }, h("div", { class: "mono quiet" }, "What changes"), h("ul", { class: "sum" }, changeList().map(c => h("li", {}, h("span", {}, c))))));
  p.append(h("div", { class: "warn" }, isBlank() ? "Drawn from a blank canvas: the fonts are MakeReign's own work, copyright MakeReign, all rights reserved." : `Built on ${S.base.family} (${INFO.licence}). Your family stays under the same licence: free for any use, including clients, but it can't be sold on its own.`));
  const btn = h("button", { class: "btn primary wide", onclick: () => doBuild(btn) }, "Build and download");
  p.append(btn); check();
}
function styleSummary(s) {
  const bits = Object.entries(s.axes).filter(([k]) => ["wght", "wdth", "opsz"].includes(k)).map(([k, v]) => `${k} ${Math.round(v)}`);
  if (s.vx || s.vy) bits.push("stroke"); if (s.square) bits.push(`square ${s.square}%`); if (s.slant) bits.push(`${s.slant}°`);
  return bits.join(" · ") || "fixed";
}
function changeList() {
  const rows = [];
  const say = (keys) => keys.filter(k => !isDef(k)).map(k => `${C[k].label} ${fmtV(k, getV(k))}`);
  const fam = say(["xh", "cap", "asc", "desc", "fig", "width"]); if (fam.length) rows.push(`Proportion: ${fam.join(", ")}`);
  const sk = say(["termAngle", "corner", "inner", "trapDepth", "stencil", "barCap", "barLow", "barTilt", "dotSize"]); if (S.skin.dotShape && S.skin.dotShape !== "drawn") sk.push(`Dots ${S.skin.dotShape}`);
  if (sk.length) rows.push(`Skin: ${sk.join(", ")}`);
  for (const s of S.styles) {
    const b = ["vx", "vy", "stress", "square", "aperture", "slant", "sb", "kern", "track", "word"].filter(k => s[k] != null && s[k] !== C[k].def).map(k => `${C[k].label} ${fmtV(k, s[k])}`);
    rows.push(`${s.name}: ${styleSummary(s)}${b.length ? "; " + b.join(", ") : ""}`);
  }
  if (S.skin.features.length) rows.push(`Alternates: ${S.skin.features.join(", ")}`);
  for (const st of S.styles) { const n = Object.keys(st.glyphs || {}).length; if (n) rows.push(`${st.name}: ${n} glyph${n > 1 ? "s" : ""} ${isBlank() ? "drawn" : "redrawn"} in the editor`); }
  const kp = (S.kern || []).filter(p => p.v).length; if (kp) rows.push(`${kp} kerning pair${kp > 1 ? "s" : ""} adjusted`);
  if (S.fam.lineGap != null) rows.push(`Line gap ${S.fam.lineGap}`);
  return rows;
}
async function doBuild(btn) {
  const e = nameProblem(S.exp.familyName); if (e) { toast(e); return; }
  if (!/^\d{1,3}\.\d{3}$/.test(S.exp.version)) { toast("Version should look like 1.000 or 0.200"); return; }
  btn.disabled = true;
  const files = [], built = [], ufos = [], rec = recipe();
  try {
    for (const [i, s] of S.styles.entries()) {
      btn.textContent = `Shaping ${s.name} (${i + 1} of ${S.styles.length})…`; setStatus(`${s.name}: fetching the full character set…`);
      const inst = isBlank() ? MODEL : E.fromJSON({ ...(await (await post("/api/instance", { family: S.base.family, file: S.base.file, axes: s.axes, features: S.skin.features, full: true })).json()), kern: {} });
      setStatus(`${s.name}: reshaping every glyph…`);
      const R = E.apply(withDrawings(inst, drawingsFor(s)), { fam: S.fam, style: s, skin: S.skin });
      const glyphs = {}; for (const [n, g] of R.glyphs) glyphs[n] = E.pack(g);
      setStatus(`${s.name}: compiling TTF, OTF and WOFF2…`);
      const outlines = { glyphs, slits: R.slits };
      const ligs = (S.ligs || []).filter(l => R.glyphs.has(l.name)).map(l => ({ name: l.name, feat: l.feat === "dlig" ? "dlig" : "liga", comps: [...l.seq].map(ch => inst.cmap.get(ch.codePointAt(0))) })).filter(l => l.comps.every(n => n && R.glyphs.has(n)));
      if (ligs.length) outlines.ligatures = ligs;
      if (isBlank()) { outlines.cmap = Object.fromEntries([...MODEL.cmap].map(([cp, n]) => [cp, n])); outlines.metrics = R.metrics; }
      const res = await (await postBig("/api/buildstyle", { recipe: rec, style: s, outlines })).json();
      for (const [path, b64] of Object.entries(res.files)) if (!path.startsWith("WOFF2/") || res.keepWoff2) files.push([path, b64ToBytes(b64)]);
      built.push({ ps: res.ps, style: s, woff2: Object.entries(res.files).find(([p]) => p.startsWith("WOFF2/"))[1] });
      if (S.exp.formats.includes("ufo")) { const dir = `Sources/${res.ps}.ufo`; files.push(...ufoFiles(dir, R, inst, s, S.exp.familyName.trim())); ufos.push({ dir, s }); }
    }
    const ds = designspace(S.exp.familyName.trim(), ufos); if (ds) files.push([`${S.exp.familyName.trim().replace(/[^A-Za-z0-9]/g, "") || "Family"}.designspace`, new TextEncoder().encode(ds)]);
    btn.textContent = "Packaging…";
    const ex = await (await postBig("/api/extras", { recipe: rec, built, changes: changeList() })).json();
    for (const [path, text] of Object.entries(ex.files)) files.push([path, new TextEncoder().encode(text)]);
    const blob = zipFiles(files.map(([p, d]) => [`${ex.folder}/${p}`, d]));
    const a = h("a", { href: URL.createObjectURL(blob), download: `${ex.folder}.zip` }); document.body.append(a); a.click(); a.remove();
    toast(`Downloaded ${ex.folder}.zip`); setStatus(`Built ${ex.folder}.zip`);
  } catch (err) { toast(err.message); setStatus(err.message, true); }
  btn.disabled = false; btn.textContent = "Build and download";
}
const b64ToBytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
/* Tiny zip writer (stored, no compression: font files are already compressed or small) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(d) { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipFiles(entries) {
  const parts = [], central = []; let off = 0;
  const now = new Date(), dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const u16 = v => [v & 255, (v >> 8) & 255], u32 = v => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  for (const [name, data] of entries) {
    const nb = new TextEncoder().encode(name), crc = crc32(data);
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(dosT), ...u16(dosD), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)];
    parts.push(new Uint8Array(head), nb, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(dosT), ...u16(dosD), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += head.length + nb.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(entries.length), ...u16(entries.length), ...u32(cdSize), ...u32(off), ...u16(0)]);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}
function recipe() {
  return { tool: "MRAD Type Lab", version: "0.4", base: S.base, fam: S.fam, styles: S.styles, kern: S.kern, ligs: S.ligs, skin: S.skin, familyName: S.exp.familyName.trim(), formats: S.exp.formats, meta: { designer: S.exp.designer.trim(), version: S.exp.version } };
}
function fromRecipe(r) {
  if (!r?.base?.family) throw new Error("bad");
  return migrate({ v: 3, step: "construction", base: r.base, fam: r.fam, styles: r.styles || [], kern: r.kern || [], ligs: r.ligs || [], active: 0, skin: r.skin, exp: { familyName: r.familyName || "", formats: r.formats, designer: r.meta?.designer || "", version: r.meta?.version || "0.100" }, ui: S.ui });
}

/* ---------- drawing: every view is the engine's outlines, as SVG ---------- */
function renderViews() {
  const v = $("#views"); v.innerHTML = "";
  VIEWS.forEach(([id, l]) => v.append(h("button", { "aria-pressed": S.ui.view === id, onclick: () => { S.ui.view = id; save(); renderViews(); schedule(); } }, l)));
  const info = VIEWS.find(x => x[0] === S.ui.view);
  $("#viewinfo").innerHTML = ""; $("#viewinfo").append(h("b", {}, info[1]), h("span", {}, info[2]));
}
let rafId = 0;
function schedule() { if (!rafId) rafId = requestAnimationFrame(frame); }
function viewText() {
  const v = S.ui.view, t = S.ui.sample;
  if (v === "alphabet") return UPPER.join("") + LOWER.join("") + NUMS.join("");
  if (v === "consistency") return "noHOnnonnoHHOHHOHamburgefonstivodbpq" + (t || "");
  if (v === "words") return t || SAMPLES.words;
  if (v === "paragraph") return t || SAMPLES.paragraph;
  if (v === "numerals") return NUMS.join("") + SYMBOLS.map(s => s[1]).join("") + "£1,250.00 · 24/7 · 09:41 · 3×4 = 12 · 50% off → Now";
  if (v === "glyphs") return GLYPHS.join("");
  return t || "Exploration";
}
function frame() {
  rafId = 0;
  const c = $("#canvas");
  if (!MODEL || !style()) {
    c.innerHTML = "";
    c.append(h("div", { class: "empty" }, h("span", { class: "mono quiet" }, "Preview"), h("p", { class: "display" }, "Choose a foundation"), h("p", { class: "fine" }, "Pick an open-source font on the left. You'll see the full alphabet here, reshaping live as you drag.")));
    return;
  }
  const foundation = baseFont(), base = withDrawings(foundation, drawingsFor(style()));
  const text = viewText() + (G.ch || "");
  const names = new Set(); for (const ch of text) { const n = base.cmap.get(ch.codePointAt(0)); if (n) names.add(n); }
  const sp = base.cmap.get(32); if (sp) names.add(sp);
  for (const l of S.ligs || []) if (base.glyphs.has(l.name)) names.add(l.name);
  const out = E.apply(base, { fam: S.fam, style: style(), skin: S.skin }, { names: [...names] });
  const first = !FRAME;
  const sig = r => r ? Object.entries(r).map(([k2, n]) => `${k2}:${n > 0}`).join() : "";
  const notesChanged = FRAME && sig(FRAME.out.report) !== sig(out.report);
  FRAME = { base, out, foundation };
  if (ED && ED.preview) drawEditorPreview();
  if (first || notesChanged) renderPanel(); // safe ranges and "nothing found" notes follow the latest frame
  drawCanvas();
  if (G.ch) drawInspector();
}
function layout(font, text, s) {
  const st = s || style(), upm = font.upm, track = (st.track || 0) * upm, word = (st.word || 0) * upm, kf = (st.kern ?? 100) / 100;
  const items = [], X = extraKern(font); let x = 0, prev = null;
  const ligs = (S.ligs || []).filter(l => font.glyphs.has(l.name)).sort((a, b) => b.seq.length - a.seq.length), chars = [...text];
  for (let ci = 0; ci < chars.length; ci++) {
    let ch = chars[ci], n = null;
    for (const l of ligs) { const k = [...l.seq].length; if (chars.slice(ci, ci + k).join("") === l.seq) { ch = l.seq; n = l.name; ci += k - 1; break; } }
    n = n || font.cmap.get(ch.codePointAt(0)); if (!n) { prev = null; continue; }
    const g = font.glyphs.get(n); if (!g) continue;
    if (prev && font.kern[prev]) x += (font.kern[prev][n] || 0) * kf;
    if (prev && X.size) x += X.get(prev + "\u0000" + n) || 0;
    items.push({ n, ch, x, a: g.a });
    x += g.a + track + (ch === " " ? word : 0); prev = n;
  }
  return { items, w: x };
}
const pathCache = new Map();
function pd(font, n) { const key = n; if (!pathCache.has(key)) pathCache.set(key, E.pathD(n, font)); return pathCache.get(key); }
/* One line of type as SVG: glyphs are real outlines; stencil gaps are masked out exactly as they'll be cut on export. */
function lineSvg(font, text, px, opts = {}) {
  const L = opts.layout || layout(font, text, opts.style);
  const asc = font.metrics.ascender, desc = -font.metrics.descender, lh = opts.lh || 1.12;
  const H = Math.max(asc + desc, font.upm * lh), top = asc + (H - asc - desc) / 2;
  const scale = px / font.upm;
  const svg = sv("svg", { viewBox: `0 ${-top} ${Math.max(L.w, 1)} ${H}`, width: Math.max(L.w, 1) * scale, height: H * scale, class: "ln" });
  const g = sv("g");
  const slits = opts.noSlits ? null : font.slits;
  let masked = false;
  const mask = sv("mask", { id: `m${Math.random().toString(36).slice(2)}`, maskUnits: "userSpaceOnUse", x: -1e5, y: -1e5, width: 2e5, height: 2e5 });
  mask.append(sv("rect", { x: -1e5, y: -1e5, width: 2e5, height: 2e5, fill: "white" }));
  for (const it of L.items) {
    const d = pd(font, it.n);
    if (opts.clickable) {
      const cell = sv("g", { transform: `translate(${it.x} 0)`, class: "g", "data-ch": it.ch });
      cell.append(sv("rect", { x: 0, y: -top, width: it.a, height: H, class: "hit" }));
      if (d) cell.append(sv("path", { d }));
      else if (INFO && INFO.blank && it.ch.trim()) { const t = sv("text", { x: it.a / 2, y: 0, "text-anchor": "middle", "font-size": font.upm * 0.7, class: "todo" }); t.textContent = it.ch; cell.append(t); }
      if (G.ch === it.ch) cell.classList.add("sel");
      g.append(cell);
    } else if (d) g.append(sv("path", { d, transform: `translate(${it.x} 0)` }));
    else if (INFO && INFO.blank && it.ch.trim()) { const t = sv("text", { x: it.x + it.a / 2, y: 0, "text-anchor": "middle", "font-size": font.upm * 0.7, class: "todo" }); t.textContent = it.ch; g.append(t); }
    for (const poly of (slits && slits[it.n]) || []) { masked = true; mask.append(sv("polygon", { points: poly.map(([x, y]) => `${x + it.x},${-y}`).join(" "), fill: "black" })); }
  }
  if (masked) { svg.append(mask); g.setAttribute("mask", `url(#${mask.id})`); }
  svg.append(g);
  return svg;
}
function wrapLines(font, text, px, width) {
  const words = text.split(/(\s+)/), lines = []; let cur = "";
  const maxU = width / (px / font.upm);
  for (const w of words) { const t = cur + w; if (cur && layout(font, t.trimEnd()).w > maxU) { lines.push(cur.trimEnd()); cur = w.trimStart(); } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
function drawCanvas() {
  pathCache.clear();
  const c = $("#canvas"), top = c.scrollTop; c.innerHTML = ""; c.classList.toggle("dark", $("#dark").checked);
  // "before" is this style without any Lab reshaping (same axes), so the comparison is fair
  const F = holding ? FRAME.base : FRAME.out, ghost = $("#cmp").checked && !holding ? FRAME.base : null, v = S.ui.view, txt = S.ui.sample;
  const cap = t => h("div", { class: "cap" }, t);
  const block = (text, px, opts = {}) => {
    const wrap = h("div", { class: "blk" });
    wrap.append(lineSvg(F, text, px, opts));
    if (ghost) { pathCache.clear(); const gsv = lineSvg(ghost, text, px * (opts.ghostScale || 1), { ...opts, clickable: false, noSlits: true }); gsv.classList.add("ghost-line"); wrap.append(gsv); pathCache.clear(); }
    return wrap;
  };
  const width = c.clientWidth - 80;
  if (v === "alphabet") {
    const grid = h("div", { class: "alpha" });
    UPPER.forEach((u, i) => grid.append(lineSvg(F, u + LOWER[i], 84, { clickable: true, lh: 1.25 })));
    c.append(grid);
    if (ghost) { pathCache.clear(); const g2 = h("div", { class: "alpha small ghost-line" }); UPPER.forEach((u, i) => g2.append(lineSvg(ghost, u + LOWER[i], 36, { noSlits: true }))); c.append(cap("Before Lab reshaping"), g2); pathCache.clear(); }
    c.append(cap("Figures"), lineSvg(F, NUMS.join(""), 64, { clickable: true }));
  } else if (v === "consistency") {
    c.append(h("div", { class: "cap first" }, "Control letters: n o H O set the weight, curves and proportions"), block("noHO", 190, { clickable: true }));
    c.append(cap("Spacing fence: should read as an even rhythm"), block("nnonnoHHOHHO", 72));
    c.append(cap("Proportion test"), block(txt || "Hamburgefonstiv", 72));
    c.append(cap("Round and straight"), block("odbpq HOHODQ", 56));
  } else if (v === "words") c.append(block(txt || SAMPLES.words, 128));
  else if (v === "paragraph") {
    for (const [px, label] of [[22, null], [14, "Small"]]) {
      if (label) c.append(cap(label));
      const para = h("div", { class: "para" });
      for (const ln of wrapLines(F, txt || SAMPLES.paragraph, px, Math.min(width, 760))) para.append(lineSvg(F, ln, px, { lh: 1.5 }));
      c.append(para);
    }
  } else if (v === "numerals") {
    c.append(block(NUMS.join(""), 120, { clickable: true }));
    SYMBOLS.forEach(([label, set]) => c.append(cap(label), lineSvg(F, [...set].join(" "), 44, { clickable: true })));
    c.append(cap("In use"), block("£1,250.00 · 24/7 · 09:41 · 3×4 = 12 · 50% off → Now", 40));
  } else if (v === "glyphs") {
    const grid = h("div", { class: "grid" });
    GLYPHS.forEach(g => { const cell = h("div", {}); cell.append(lineSvg(F, g, 44, { clickable: true, lh: 1.3 })); grid.append(cell); });
    c.append(grid);
  } else if (v === "waterfall") {
    const wf = h("div", { class: "wf" });
    for (const px of [12, 16, 24, 36, 56, 88, 140]) wf.append(h("div", {}, h("span", { class: "px mono" }, `${px}`), lineSvg(F, txt || "Exploration", px)));
    c.append(wf);
  }
  c.scrollTop = top;
}
function setStatus(msg, err) {
  const st = $("#status"); st.innerHTML = "";
  if (msg) { st.append(h("span", { style: err ? "color:var(--maroon)" : "" }, msg)); return; }
  if (!INFO || !MODEL) { st.append(h("span", {}, S.base ? `Loading ${S.base.family}…` : "Choose a foundation to begin")); return; }
  const mode = holding ? "Showing this style before any Lab reshaping" : "Live outlines: exactly what you'll export";
  st.append(h("span", {}, `${INFO.family} · ${INFO.licence} · ${INFO.glyphs} glyphs`), h("span", {}, `${mode}${style() ? ` · ${style().name}` : ""}`));
}

/* ---------- glyph editor (Draw depth) ---------- */
let ED = null;
function openEditor(ch) {
  if (!MODEL || !FRAME) return;
  const lig = ligBySeq(ch);
  if (lig) return openLigEditor(lig);
  const name = FRAME.foundation.cmap.get(ch.codePointAt(0));
  if (!name) { toast("This font has no glyph for that character"); return; }
  if (ED) ED.close();
  const st = style(), found = FRAME.foundation, fg = found.glyphs.get(name);
  const editable = n => E.simplifyCubic(E.quadToCubic(E.contoursOf(n, found)), found.upm / 500); // fewer, cleaner points
  const fromFont = () => ({ a: fg ? fg.a : 600, c: editable(name) });
  const current = st.glyphs[name] || drawingsFor(st)[name] || fromFont();
  const M = found.metrics;
  const fromStyles = S.styles.filter(x => x !== st && x.glyphs && x.glyphs[name]).map(x => ({ id: `style:${x.name}`, label: `${ch} in ${x.name}`, get: () => JSON.parse(JSON.stringify(x.glyphs[name])) }));
  const starters = fromStyles.concat(GLYPHS.filter(c => c !== ch && found.cmap.get(c.codePointAt(0))).map(c => ({ ch: c, get: () => { const n = found.cmap.get(c.codePointAt(0)); return st.glyphs[n] ? JSON.parse(JSON.stringify(st.glyphs[n])) : { a: found.glyphs.get(n).a, c: editable(n) }; } })));
  const host = $(".stage-body");
  ED = TLEditor.open({
    host, name, ch, drawing: current, ghost: isBlank() ? null : E.contoursOf(name, found),
    metrics: { xh: M.xh, cap: M.cap, asc: M.asc, desc: M.desc, upm: found.upm }, starters,
    autoSpace: d => autoSpaceDrawing(name, d, withDrawings(found, drawingsFor(style())), style().air || 100),
    onChange: d => { style().glyphs[name] = d; saveSoon(); schedule(); },
    onRevert: () => { delete style().glyphs[name]; saveSoon(); schedule(); return isBlank() ? { a: 600, c: [] } : fromFont(); },
    onClose: () => { ED = null; save(); renderPanel(); schedule(); },
  });
  ED.ch = ch; ED.preview = true;
  schedule();
}
function openLigEditor(l) {
  if (ED) ED.close();
  const st = style(), found = FRAME.foundation, M = found.metrics;
  const start = () => composeLig(l, found, st);
  const current = st.glyphs[l.name] || drawingsFor(st)[l.name] || start();
  const ghostD = start(), ghost = isBlank() ? null : E.cubicToQuad(ghostD.c, 1);
  const fromStyles = S.styles.filter(x => x !== st && x.glyphs && x.glyphs[l.name]).map(x => ({ id: `style:${x.name}`, label: `${l.seq} in ${x.name}`, get: () => JSON.parse(JSON.stringify(x.glyphs[l.name])) }));
  ED = TLEditor.open({
    host: $(".stage-body"), name: `${l.name} · ligature (${l.feat === "dlig" ? "optional" : "always on"})`, ch: l.seq, drawing: current, ghost,
    metrics: { xh: M.xh, cap: M.cap, asc: M.asc, desc: M.desc, upm: found.upm },
    starters: [{ id: "letters", label: `The letters ${l.seq} side by side`, get: start }, ...fromStyles],
    onChange: d => { style().glyphs[l.name] = d; saveSoon(); schedule(); },
    onRevert: () => { delete style().glyphs[l.name]; saveSoon(); schedule(); return start(); },
    onClose: () => { ED = null; save(); renderPanel(); schedule(); },
  });
  ED.ch = l.seq; ED.preview = true;
  schedule();
}
function drawEditorPreview() {
  const el = ED.previewEl; if (!el || !FRAME) return;
  el.innerHTML = "";
  const c = ED.ch, F = FRAME.out;
  const words = [...c].length > 1 ? `${c} n${c}n H${c}H` : /[a-z]/.test(c) ? `n${c}n o${c}o ${c}` : /[A-Z]/.test(c) ? `H${c}H O${c}O ${c}` : `0${c}1 ${c}`;
  el.append(lineSvg(F, words, 64), lineSvg(F, S.ui.sample || "Hamburgefonstiv", 30));
}

/* ---------- glyph inspector: before and after, live ---------- */
let lastPick = 0;
$(".stage-body").addEventListener("pointerdown", e => {
  if (e.button !== 0 || !MODEL || ED) return;
  // a second press within 400ms is a double-click: open the editor on the letter the first press chose
  // (the first press reflows the canvas, so the second can land anywhere; the browser's dblclick can't be relied on)
  const now = Date.now(); if (now - lastPick < 400 && G.ch) { lastPick = 0; openEditor(G.ch); return; }
  const t = e.target.closest("#canvas [data-ch]"); if (!t) return;
  lastPick = now; G.ch = t.dataset.ch; $("#inspector").hidden = false; schedule();
});

function closeInspector() { G.ch = null; $("#inspector").hidden = true; schedule(); }
function navGlyph(dir) { const i = GLYPHS.indexOf(G.ch); G.ch = GLYPHS[(i + dir + GLYPHS.length) % GLYPHS.length]; schedule(); }
function drawInspector() {
  const el = $("#inspector"); if (!FRAME || el.hidden) return;
  el.innerHTML = "";
  const lg = ligBySeq(G.ch);
  if (lg) {
    el.append(h("div", { class: "insp-h" }, h("span", { class: "mono" }, "Inspector"), h("button", { class: "x", onclick: closeInspector, "aria-label": "Close inspector" }, "×")),
      h("div", { class: "insp-title" }, h("span", { class: "insp-ch" }, lg.seq), h("div", {}, h("b", {}, lg.name), h("div", { class: "fine" }, `Ligature · ${lg.feat === "dlig" ? "optional (discretionary)" : "always on"} · ${style().name}`))),
      h("button", { class: "btn primary wide", onclick: () => openEditor(lg.seq) }, "Edit ligature"));
    return;
  }
  const B = FRAME.base, A = FRAME.out, n = A.cmap.get(G.ch.codePointAt(0));
  el.append(h("div", { class: "insp-h" }, h("span", { class: "mono" }, "Inspector"),
    h("div", { class: "row tight" }, h("button", { class: "btn ghost sm", onclick: () => navGlyph(-1), "aria-label": "Previous glyph" }, "←"), h("button", { class: "btn ghost sm", onclick: () => navGlyph(1), "aria-label": "Next glyph" }, "→"), h("button", { class: "x", onclick: closeInspector, "aria-label": "Close inspector" }, "×"))));
  if (!n) { el.append(h("p", { class: "fine" }, "This foundation doesn't contain that character.")); return; }
  const bb = E.resolvedBox(n, B.glyphs, B), ab = E.resolvedBox(n, A.glyphs, A);
  const ba = B.glyphs.get(n).a, aa = A.glyphs.get(n).a;
  el.append(h("div", { class: "insp-title" }, h("span", { class: "insp-ch" }, G.ch), h("div", {}, h("b", {}, n), h("div", { class: "fine" }, `U+${G.ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")} · ${style().name}${style().glyphs[n] ? " · key drawing" : drawingsFor(style())[n] ? " · blended from your key weights" : ""}`))));
  el.append(h("button", { class: "btn primary wide", onclick: () => openEditor(G.ch) }, style().glyphs[n] ? "Edit your drawing" : isBlank() ? "Draw this letter" : "Edit outline"));
  el.append(h("div", { class: "seg small" }, [["overlay", "Overlay"], ["before", "Before"], ["after", "After"]].map(([m, l]) => h("button", { "aria-pressed": G.mode === m, onclick: () => { G.mode = m; drawInspector(); } }, l))));
  const box = h("div", { class: "insp-svg" }); box.append(glyphSvg(B, A, n)); el.append(box);
  const u = B.k, f = x => Math.round(x / u);
  const row = (l, x, y) => h("li", {}, h("span", {}, l), h("span", { class: "mono" }, f(x) === f(y) ? `${f(y)}` : `${f(x)} → ${f(y)}`));
  el.append(h("ul", { class: "sum insp-num" },
    row("Advance width", ba, aa), row("Left sidebearing", bb ? bb.x0 : 0, ab ? ab.x0 : 0), row("Right sidebearing", bb ? ba - bb.x1 : 0, ab ? aa - ab.x1 : 0),
    h("li", {}, h("span", {}, "Points"), h("span", { class: "mono" }, `${E.pointCount(n, B)} → ${E.pointCount(n, A)}`)),
    row("x-height", B.metrics.xh, A.metrics.xh), row("Cap height", B.metrics.cap, A.metrics.cap)));
  el.append(h("p", { class: "fine" }, "Per 1000 units. Outlined: the foundation. Filled: yours. Updates live as you drag."));
}
function glyphSvg(B, A, n) {
  const upm = B.upm, mB = B.metrics, mA = A.metrics;
  const ba = B.glyphs.get(n).a, aa = A.glyphs.get(n).a, adv = Math.max(ba, aa);
  const top = Math.max(mA.asc, mA.cap, mB.asc, mB.cap) + upm * 0.14, bot = Math.min(mA.desc, mB.desc) - upm * 0.1;
  const x0 = -upm * 0.12, w = adv + upm * 0.24, fs = upm * 0.03;
  const svg = sv("svg", { viewBox: `${x0} ${-top} ${w} ${top - bot}` });
  const lines = [];
  [["Baseline", 0], ["x-height", mA.xh], ["Cap", mA.cap], ["Ascender", mA.asc], ["Descender", mA.desc]].forEach(([l, y]) => { const near = lines.find(o => Math.abs(o.y - y) < fs * 1.3); if (near) near.l += ` / ${l}`; else lines.push({ l, y }); });
  for (const { l, y } of lines) { svg.append(sv("line", { x1: x0, x2: x0 + w, y1: -y, y2: -y, class: `gl${y === 0 ? " base" : ""}` })); const t = sv("text", { x: x0 + w - fs * 0.4, y: -y - fs * 0.35, "font-size": fs, class: "gt", "text-anchor": "end" }); t.textContent = l; svg.append(t); }
  svg.append(sv("line", { x1: 0, x2: 0, y1: -top, y2: -bot, class: "sbl" }), sv("line", { x1: aa, x2: aa, y1: -top, y2: -bot, class: "sbl" }));
  if (ba !== aa) svg.append(sv("line", { x1: ba, x2: ba, y1: -top, y2: -bot, class: "sbl old" }));
  const after = sv("path", { d: E.pathD(n, A), class: "after" }), before = sv("path", { d: E.pathD(n, B), class: G.mode === "before" ? "after" : "before" });
  const slits = A.slits && A.slits[n];
  if (G.mode !== "before") {
    if (slits) { const m = sv("mask", { id: "insp-mask", maskUnits: "userSpaceOnUse", x: -1e5, y: -1e5, width: 2e5, height: 2e5 }); m.append(sv("rect", { x: -1e5, y: -1e5, width: 2e5, height: 2e5, fill: "white" })); slits.forEach(p => m.append(sv("polygon", { points: p.map(([x, y]) => `${x},${-y}`).join(" "), fill: "black" }))); svg.append(m); after.setAttribute("mask", "url(#insp-mask)"); }
    svg.append(after);
  }
  if (G.mode !== "after") svg.append(before);
  return svg;
}

/* ---------- saved setups ---------- */
const SKEY = "mrad-type-lab-setups";
const setups = () => { try { return JSON.parse(localStorage.getItem(SKEY)) || []; } catch (e) { return []; } };
const putSetups = l => { try { localStorage.setItem(SKEY, JSON.stringify(l)); } catch (e) { toast("Couldn't save: browser storage is full or blocked"); } };
function drawSetups() {
  const box = $("#setupList"); box.innerHTML = ""; const l = setups();
  if (!l.length) { box.append(h("p", { class: "fine" }, "Nothing saved yet.")); return; }
  l.forEach((s, i) => box.append(h("div", { class: "setup" },
    h("div", {}, h("b", {}, s.name), h("div", { class: "fine" }, `${s.recipe.base?.family || "No foundation"} · ${s.recipe.styles?.length || 0} styles · ${new Date(s.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`)),
    h("div", { class: "row tight" },
      h("button", { class: "btn sm", onclick: async () => { const fam = S.base?.family; S = fromRecipe(s.recipe); save(); $("#setupsDlg").close(); toast(`Loaded ${s.name}`); if (fam !== S.base.family) { INFO = null; MODEL = null; } render(); await restoreBase(); } }, "Load"),
      h("button", { class: "btn ghost sm", onclick: () => { const n = setups(); n.splice(i, 1); putSetups(n); drawSetups(); } }, "Delete")))));
}
$("#setupsBtn").onclick = () => { drawSetups(); $("#setupName").value = ""; $("#setupsDlg").showModal(); };
$("#setupsX").onclick = () => $("#setupsDlg").close();
$("#saveSetup").onclick = () => {
  if (!S.base) { toast("Choose a foundation first"); return; }
  const name = $("#setupName").value.trim() || `${S.exp.familyName || "Setup"} · ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  const l = setups().filter(s => s.name !== name); l.unshift({ name, at: Date.now(), recipe: recipe() }); putSetups(l.slice(0, 30)); drawSetups(); toast(`Saved ${name}`);
};

/* ---------- chrome ---------- */
function showIntro(on) { $("#intro").hidden = !on; if (!on) { try { localStorage.setItem("mrad-type-lab-intro", "1"); } catch (e) {} } }
$("#startBtn").onclick = () => showIntro(false);
$("#howBtn").onclick = () => showIntro(true);
$("#sample").oninput = e => { S.ui.sample = e.target.value; save(); schedule(); };
$("#cmp").onchange = schedule; $("#dark").onchange = schedule;
const hold = on => { if (holding === on || !MODEL) return; holding = on; schedule(); setStatus(); };
const hb = $("#holdBtn");
hb.addEventListener("pointerdown", () => hold(true));
["pointerup", "pointerleave", "pointercancel"].forEach(ev => hb.addEventListener(ev, () => hold(false)));
document.addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, select")) return;
  if (e.key === "\\") hold(true);
  if (e.key === "Escape" && G.ch) closeInspector();
  if (G.ch && (e.key === "ArrowRight" || e.key === "ArrowLeft")) navGlyph(e.key === "ArrowRight" ? 1 : -1);
});
document.addEventListener("keyup", e => { if (e.key === "\\") hold(false); });
window.addEventListener("resize", () => schedule());
$("#recipeBtn").onclick = () => { $("#recipeTxt").value = JSON.stringify(recipe(), null, 2); $("#recipeDlg").showModal(); };
$("#downloadProject").onclick = () => {
  const r = recipe(), name = (r.familyName || (S.base && S.base.family) || "MRAD project").replace(/[^A-Za-z0-9 ]/g, "").trim() || "MRAD project";
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: "application/json" })), download: `${name}.mradtype.json` }); document.body.append(a); a.click(); a.remove();
  toast("Project file downloaded: keep it as your backup, or share it");
};
$("#openProject").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { S = fromRecipe(JSON.parse(await f.text())); save(); $("#recipeDlg").close(); toast(`Opened ${f.name}`); INFO = null; MODEL = null; FRAME = null; render(); await restoreBase(); }
  catch (err) { toast("That file isn't an MRAD Type Lab project"); }
  e.target.value = "";
};
$("#dlgX").onclick = () => $("#recipeDlg").close();
$("#copyRecipe").onclick = async () => { try { await navigator.clipboard.writeText($("#recipeTxt").value); toast("Recipe copied"); } catch (e) { $("#recipeTxt").select(); toast("Select and copy the text"); } };
$("#loadRecipe").onclick = async () => {
  try { S = fromRecipe(JSON.parse($("#recipeTxt").value)); save(); $("#recipeDlg").close(); toast("Recipe loaded"); INFO = null; MODEL = null; render(); await restoreBase(); }
  catch (e) { toast("That doesn't look like a Type Lab recipe"); }
};

let introSeen = false; try { introSeen = !!localStorage.getItem("mrad-type-lab-intro"); } catch (e) {}
showIntro(!introSeen);
if (!S.base) S.step = "foundation";
render(); restoreBase();
