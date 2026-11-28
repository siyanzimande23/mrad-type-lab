/* MRAD Type Lab v0.2: Skeleton → Body → Skin → Export
   Live preview runs in two layers:
   1. CSS: axes, tracking, word space and alternates update instantly in the browser.
   2. Outline: anything that moves points (proportions, weight, construction, corners, ink traps, slant, sidebearings,
      kerning) is rendered by the server a moment after you stop dragging, using the same engine as the export. */
const $ = (s, el = document) => el.querySelector(s);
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

const STEPS = [["skeleton", "Skeleton"], ["body", "Body"], ["skin", "Skin"], ["export", "Export"]];
const CATS = ["All", "Sans", "Serif", "Display", "Handwriting", "Mono"];
const VIEWS = [["alphabet", "Alphabet"], ["consistency", "Consistency"], ["words", "Words"], ["paragraph", "Paragraph"],
  ["numerals", "Numerals & Symbols"], ["glyphs", "Glyphs"], ["waterfall", "Waterfall"]];
const TAGS = {
  axis: ["Axis", "Moves through the skeleton's own design space."],
  outline: ["Outline", "The Lab moves the real points. Ships in your fonts."],
  spacing: ["Spacing", "Changes advance widths, sidebearings or kerning."],
  metrics: ["Metrics", "Changes the vertical metrics apps use."],
  glyph: ["Glyph work", "Needs drawing. Coming in a later version."],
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

/* Every adjustable control. scope: where the value lives. tag: what kind of change it really is. */
const C = {
  // Proportions (family-wide)
  xh: { scope: "fam", label: "x-height", min: -120, max: 120, step: 2, def: 0, unit: "u", tag: "outline", metric: "xh", why: "Height of the lowercase. Taller reads larger and friendlier at small sizes." },
  cap: { scope: "fam", label: "Cap height", min: -120, max: 120, step: 2, def: 0, unit: "u", tag: "outline", metric: "cap", why: "Height of the capitals. Lower caps sit quieter in running text." },
  asc: { scope: "fam", label: "Ascenders", min: -100, max: 140, step: 2, def: 0, unit: "u", tag: "outline", metric: "asc", why: "How far b, d, h, k and l rise above the x-height." },
  desc: { scope: "fam", label: "Descenders", min: -100, max: 140, step: 2, def: 0, unit: "u", tag: "outline", metric: "desc", why: "How far g, j, p, q and y drop. Positive is deeper." },
  fig: { scope: "fam", label: "Figure height", min: -120, max: 120, step: 2, def: 0, unit: "u", tag: "outline", metric: "fig", why: "Height of the numbers, independent of the caps." },
  width: { scope: "fam", label: "Letter width", min: -80, max: 80, step: 1, def: 0, unit: "u", tag: "outline", why: "Widens or narrows every letter. Stems keep their thickness, unlike stretching." },
  // Weight and stroke
  vx: { scope: "style", label: "Vertical stems", min: 0, max: 80, step: 1, def: 0, unit: "u", tag: "outline", why: "Adds weight to upright strokes only. Raises contrast." },
  vy: { scope: "style", label: "Horizontal strokes", min: 0, max: 80, step: 1, def: 0, unit: "u", tag: "outline", why: "Adds weight to crossbars and curves' thin parts. Lowers contrast, more monolinear." },
  // Construction
  tension: { scope: "style", label: "Curve tension", min: -0.3, max: 0.3, step: 0.01, def: 0, unit: "%", tag: "outline", why: "Positive pushes curves toward their corners, squarer and more engineered. Negative relaxes them, rounder and softer." },
  // Spacing
  sb: { scope: "style", label: "Sidebearings", min: 70, max: 140, step: 1, def: 100, unit: "%", tag: "spacing", why: "Space each letter carries on its left and right. Scales the drawn spacing, so the rhythm stays intact." },
  track: { scope: "style", label: "Tracking", min: -0.12, max: 0.25, step: 0.005, def: 0, unit: "em", tag: "spacing", why: "Even space added between every letter. Negative is tighter." },
  word: { scope: "style", label: "Word space", min: -0.15, max: 0.5, step: 0.01, def: 0, unit: "em", tag: "spacing", why: "Extra space between words." },
  kern: { scope: "style", label: "Kerning strength", min: 0, max: 150, step: 5, def: 100, unit: "%", tag: "spacing", why: "Scales the skeleton's kerning pairs (AV, To, Ty). 0 switches kerning off." },
  // Posture
  slant: { scope: "style", label: "Slant", min: -4, max: 14, step: 0.5, def: 0, unit: "°", tag: "outline", why: "Leans every letter, an oblique. Also sets the italic angle in the font." },
  // Terminals and detailing (family-wide)
  corner: { scope: "skin", label: "Corner radius", min: 0, max: 80, step: 1, def: 0, unit: "u", tag: "outline", why: "Rounds outside corners: stems, terminals, crossbar ends." },
  trapDepth: { scope: "skin", label: "Ink trap depth", min: 0, max: 60, step: 1, def: 0, unit: "u", tag: "outline", why: "Cuts notches into sharp inside joins (v, w, k, M, arches) so ink and pixels don't clog. A strong detail at display sizes." },
  trapSize: { scope: "skin", label: "Ink trap width", min: 10, max: 60, step: 1, def: 24, unit: "u", tag: "outline", why: "How wide each notch opens.", needs: "trapDepth" },
  // Optical and technical
  lineGap: { scope: "fam", label: "Line gap", min: 0, max: 500, step: 5, def: null, unit: "u", tag: "metrics", why: "Extra space between lines that apps add by default. Leave on Original to keep the skeleton's." },
};
const LOCKED = {
  construction: [["Aperture", "How open c, e, s and a are. Needs redrawn terminals."], ["Stroke ending angle", "Horizontal, vertical or angled cuts on c, e, s, t."], ["Storey of a and g", "Single or double storey. Available today only where the skeleton has an alternate (see Skin)."]],
  posture: [["True italic", "Cursive letterforms (a, e, f, n drawn with a pen logic). Use an italic skeleton or an ital axis today."]],
  terminals: [["Serifs and spurs", "Bracketed, slab or wedge serifs."], ["Flared terminals", "Stroke ends that swell outward."]],
  glyphs: [["Signature letters", "Your own drawn R, G, &, ß and the like."], ["Swashes and ligatures", "Custom flourishes and joined pairs."]],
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
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""), LOWER = "abcdefghijklmnopqrstuvwxyz".split("");
const NUMS = "0123456789".split("");
const SYMBOLS = [["Figures", "0123456789"], ["Currency", "$€£¥¢"], ["Maths", "+−×÷=<>±%‰"], ["Punctuation", ".,:;!?¡¿…·•"], ["Quotes and dashes", "‘’“”«»-–—"], ["Brackets and marks", "()[]{}/\\|@&#*§¶©®™"], ["Arrows", "←↑→↓↗↘"], ["Accents", "ÀÁÂÄÅÇÉÈÊËÍÏÑÓÖØÚÜàáâäåçéèêëíïñóöøúüß"]];
const GLYPHS = [...UPPER, ...LOWER, ...NUMS, ..."&@#%*?!()€£$→".split("")];
const DEV_NO_GOOGLE = location.hostname === "localhost" || location.hostname === "127.0.0.1";

const newStyle = (name = "Regular") => ({ name, axes: {}, track: 0, word: 0, vx: 0, vy: 0, tension: 0, slant: 0, sb: 100, kern: 100 });
const blank = () => ({
  v: 2, step: "skeleton", base: null,
  fam: { xh: 0, cap: 0, asc: 0, desc: 0, fig: 0, width: 0, lineGap: null },
  styles: [], active: 0,
  skin: { corner: 0, trapDepth: 0, trapSize: 24, features: [] },
  exp: { familyName: "", formats: ["otf", "ttf", "woff2"], designer: "", version: "0.100" },
  ui: { cat: "All", q: "", variableOnly: true, sort: "popular", view: "alphabet", sample: "", open: { prop: true, axes: true, weight: true, corners: true, name: true } },
});
let S = load();
let CAT = null, INFO = null, baseFace = null, outFace = null, outKey = "", outTimer = null, outBusy = false, shown = 80, holding = false;
const G = { ch: null, mode: "overlay", cache: new Map(), busy: false };

function migrate(s) {
  const b = blank();
  if (!s || (s.v !== 1 && s.v !== 2)) return b;
  const out = { ...b, ...s, v: 2, fam: { ...b.fam, ...(s.fam || {}) }, skin: { ...b.skin, ...(s.skin || {}) }, exp: { ...b.exp, ...(s.exp || {}) }, ui: { ...b.ui, ...(s.ui || {}), open: { ...b.ui.open, ...((s.ui || {}).open || {}) } } };
  out.styles = (s.styles || []).map(x => ({ ...newStyle(x.name), ...x }));
  if (out.ui.view === "letters") out.ui.view = "alphabet";
  return out;
}
function load() { try { return migrate(JSON.parse(localStorage.getItem("mrad-type-lab"))); } catch (e) { return blank(); } }
function save() { try { localStorage.setItem("mrad-type-lab", JSON.stringify(S)); } catch (e) {} }
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2400); }
const style = () => S.styles[S.active];
const scopeObj = scope => scope === "fam" ? S.fam : scope === "skin" ? S.skin : style();
const getV = k => { const v = scopeObj(C[k].scope)?.[k]; return v == null ? C[k].def : v; };
const isDef = k => { const v = getV(k); return v === C[k].def || (v == null && C[k].def == null); };
const outlineOK = () => INFO && INFO.outline === "TrueType";

/* ---------- data ---------- */
async function api(path, opts) {
  const r = await fetch(path, opts);
  if (!r.ok) { let m = "Request failed"; try { m = (await r.json()).error || m; } catch (e) {} throw new Error(m); }
  return r;
}
const post = (path, body) => api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function loadCatalogue() { if (!CAT) CAT = await (await api("/api/catalogue")).json(); return CAT; }
async function loadBaseFace(family) {
  const buf = await (await api(`/api/font?family=${encodeURIComponent(family)}`)).arrayBuffer();
  const face = new FontFace("tl-base", buf); await face.load();
  for (const f of [...document.fonts]) if (f.family === "tl-base") document.fonts.delete(f);
  document.fonts.add(face); baseFace = face;
}
async function selectBase(fam) {
  const same = S.base?.family === fam.family;
  S.base = { family: fam.family, category: fam.category };
  INFO = null; if (!same) { S.skin.features = []; dropOutline(); G.cache.clear(); }
  setStatus(`Loading ${fam.family}…`); render();
  try {
    INFO = await (await api(`/api/info?family=${encodeURIComponent(fam.family)}`)).json();
    if (!INFO.licence) throw new Error("This family's licence isn't OFL or Apache, so it can't be modified here.");
    S.base.file = INFO.file;
    await loadBaseFace(fam.family);
    if (!S.styles.length || S.styles.some(s => Object.keys(s.axes).some(k => !INFO.axes.find(a => a.tag === k)))) { S.styles = [makeStyle("Regular")]; S.active = 0; }
    if (!S.exp.familyName) S.exp.familyName = "MRAD Untitled";
    S.ui.open.prop = true; S.ui.open.pick = false;
    save(); render(); scheduleOutline();
  } catch (e) { setStatus(e.message, true); toast(e.message); }
}
async function restoreBase() {
  if (!S.base) return;
  try {
    INFO = await (await api(`/api/info?family=${encodeURIComponent(S.base.family)}`)).json();
    await loadBaseFace(S.base.family);
    if (!S.styles.length) S.styles = [makeStyle("Regular")];
    render(); scheduleOutline();
  } catch (e) { setStatus(e.message, true); }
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
  }
  return s;
}
const fvs = s => Object.entries(s.axes).map(([k, v]) => `"${k}" ${v}`).join(", ") || "normal";
const ffs = () => S.skin.features.length ? S.skin.features.map(f => `"${f}" 1`).join(", ") : "normal";

/* ---------- render ---------- */
function render() { renderSteps(); renderPanel(); renderViews(); renderCanvas(); setStatus(); $("#sample").value = S.ui.sample; }
let inspTimer = null;
function refresh() {
  save(); renderCanvas(); scheduleOutline(); setStatus();
  if (G.ch) { clearTimeout(inspTimer); inspTimer = setTimeout(refreshInspector, 500); } // the inspector follows every change
}
function renderSteps() {
  const nav = $("#steps"); nav.innerHTML = "";
  STEPS.forEach(([id, label], i) => nav.append(h("button", {
    "aria-current": S.step === id ? "step" : false, disabled: i > 0 && !INFO,
    onclick: () => go(id),
  }, h("span", { class: "mono" }, `0${i + 1}`), label)));
}
function renderPanel() {
  const p = $("#panel"), top = p.scrollTop; p.innerHTML = "";
  if (S.step !== "skeleton" && !INFO) { p.append(h("p", { class: "hint" }, S.base ? `Loading ${S.base.family}…` : "Pick a skeleton first.")); return; }
  ({ skeleton: panelSkeleton, body: panelBody, skin: panelSkin, export: panelExport })[S.step](p);
  p.scrollTop = top;
}
function go(step) { S.step = step; save(); render(); $("#panel").scrollTop = 0; }
const head = (n, title, hint) => [h("span", { class: "mono quiet" }, n), h("h2", {}, title), h("p", { class: "hint" }, hint)];
const tag = t => h("span", { class: `tag t-${t}`, title: TAGS[t][1] }, TAGS[t][0]);

/* Expandable section with capability tags, a changed-count and its own reset */
function section(id, title, { tags = [], keys = [], note, onReset, extraChanged = 0 } = {}, ...body) {
  const open = !!S.ui.open[id];
  const changed = keys.filter(k => !isDef(k)).length + extraChanged;
  const resetBtn = (keys.length || onReset) ? h("button", {
    class: "link", disabled: !changed, onclick: e => {
      e.stopPropagation();
      keys.forEach(k => { scopeObj(C[k].scope)[k] = C[k].def; });
      onReset && onReset(); renderPanel(); refresh(); toast(`${title} reset`);
    },
  }, "Reset") : null;
  const hd = h("div", { class: "sec-h", role: "button", tabindex: 0, "aria-expanded": open },
    h("span", { class: "caret" }, open ? "–" : "+"), h("b", {}, title),
    changed ? h("span", { class: "dot", title: `${changed} changed` }, changed) : null,
    h("span", { class: "sec-tags" }, tags.filter(t => t !== "glyph").map(tag)), resetBtn);
  const toggle = () => { S.ui.open[id] = !open; save(); renderPanel(); };
  hd.onclick = toggle; hd.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
  return h("section", { class: `sec${open ? " open" : ""}` }, hd, open ? h("div", { class: "sec-b" }, note ? h("p", { class: "fine sec-note" }, note) : null, ...body) : null);
}

function fmtV(k, v) {
  const c = C[k];
  if (v == null) return "Original";
  if (c.unit === "%" && c.step < 1) return `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
  if (c.unit === "%") return `${Math.round(v)}%`;
  if (c.unit === "em") return `${v > 0 ? "+" : ""}${(+v).toFixed(3)} em`;
  if (c.unit === "°") return `${(+v).toFixed(1)}°`;
  return `${v > 0 && c.min < 0 ? "+" : ""}${Math.round(v)}`;
}
/* One control. OUTLINE controls are disabled on CFF skeletons, which the engine can't reshape yet. */
function control(k) {
  const c = C[k], disabled = (c.tag === "outline" && !outlineOK()) || (c.needs && !getV(c.needs));
  const v = getV(k);
  const val = h("span", { class: "val" }, fmtV(k, v));
  const metric = c.metric && INFO?.metrics ? h("span", { class: "fine metric" }) : null;
  const showMetric = () => {
    if (!metric) return;
    const b = INFO.metrics[c.metric], cur = getV(k), sign = c.metric === "desc" ? -1 : 1;
    metric.textContent = cur ? `${Math.abs(b)} → ${Math.abs(b + sign * cur)} units` : `${Math.abs(b)} units`;
  };
  showMetric();
  const r = h("input", { type: "range", min: c.min, max: c.max, step: c.step, value: v ?? c.min, "aria-label": c.label, disabled });
  r.oninput = () => { scopeObj(c.scope)[k] = parseFloat(r.value); val.textContent = fmtV(k, getV(k)); showMetric(); refresh(); };
  r.onchange = () => renderPanel();
  const reset = h("button", { class: "link sm", title: "Reset this control", disabled: isDef(k) || disabled, onclick: () => { scopeObj(c.scope)[k] = c.def; renderPanel(); refresh(); } }, "↺");
  return h("div", { class: `ctl${disabled ? " off" : ""}${isDef(k) ? "" : " changed"}` },
    h("div", { class: "top-line" }, h("span", { class: "lbl" }, c.label, tag(c.tag)), h("span", { class: "row tight" }, val, reset)),
    r, h("div", { class: "why" }, c.why, metric ? " " : null, metric),
    c.tag === "outline" && !outlineOK() ? h("div", { class: "why warnline" }, "This skeleton uses CFF outlines, which the engine can't reshape yet. Pick a TrueType skeleton (most Google Fonts are).") : null);
}
function axisControl(a) {
  const [label, why] = AXIS[a.tag] || [a.name, ""];
  const step = (a.max - a.min) > 20 ? 1 : 0.1;
  const get = () => style().axes[a.tag] ?? a.default;
  const val = h("span", { class: "val" }, step < 1 ? (+get()).toFixed(1) : Math.round(get()));
  const r = h("input", { type: "range", min: a.min, max: a.max, step, value: get(), "aria-label": label });
  r.oninput = () => { style().axes[a.tag] = parseFloat(r.value); val.textContent = step < 1 ? (+get()).toFixed(1) : Math.round(get()); refresh(); };
  r.onchange = () => renderPanel();
  return h("div", { class: `ctl${get() !== a.default ? " changed" : ""}` },
    h("div", { class: "top-line" }, h("span", { class: "lbl" }, label, h("span", { class: "axtag" }, a.tag), tag("axis")), val),
    r, h("div", { class: "why" }, why, h("span", { class: "fine" }, ` Range ${Math.round(a.min)} to ${Math.round(a.max)}.`)));
}
const locked = list => h("div", { class: "locked" }, list.map(([l, w]) => h("div", { class: "lock-row" }, h("div", { class: "top-line" }, h("span", { class: "lbl" }, l), tag("glyph")), h("div", { class: "why" }, w))));

/* ---------- 01 Skeleton: foundations and proportions ---------- */
function panelSkeleton(p) {
  p.append(...head("01 Skeleton", "Foundations", "Pick the bones, then set the proportions every letter will follow."));
  if (INFO) {
    const m = INFO.metrics;
    p.append(h("div", { class: "picked" },
      h("div", { class: "row", style: "justify-content:space-between" }, h("b", {}, INFO.family), h("span", { class: "pill" }, INFO.licence)),
      h("div", { class: "fine" }, `${INFO.axes.length ? INFO.axes.length + " axes · " : "Static · "}${INFO.glyphs} glyphs · ${INFO.outline} outlines · ${INFO.upm} UPM`),
      m ? h("div", { class: "metrics-row mono" }, [["x", m.xh], ["Cap", m.cap], ["Asc", m.asc], ["Desc", Math.abs(m.desc)]].map(([l, v]) => h("span", {}, h("i", {}, l), v))) : null,
      h("div", { class: "caps" }, h("span", { class: "fine" }, "Supports"), capList())));
    p.append(section("prop", "Proportions", { tags: ["outline"], keys: ["xh", "cap", "asc", "desc", "fig", "width"], note: "Family-wide. Values are in units per 1000 em. Stroke thickness is kept as zones move." },
      ...["xh", "cap", "asc", "desc", "fig", "width"].map(control)));
  }
  if (!INFO) S.ui.open.pick = true;
  p.append(section("pick", INFO ? "Change skeleton" : "Choose a skeleton", {}, ...(S.ui.open.pick ? pickerBody() : [])));
  if (INFO) p.append(h("button", { class: "btn sm next", onclick: () => go("body") }, "Next: Body"));
}
function capList() {
  const has = t => INFO.axes.some(a => a.tag === t);
  const items = [["Weight axis", has("wght")], ["Width axis", has("wdth")], ["Optical size", has("opsz")], ["Outline editing", outlineOK()],
    ["Alternates", INFO.features.some(f => /^(ss|cv)|salt/.test(f.tag))], ["Figure options", INFO.features.some(f => /tnum|onum|lnum|zero/.test(f.tag))]];
  return h("div", { class: "chips" }, items.map(([l, ok]) => h("span", { class: `cap-chip${ok ? " ok" : ""}` }, ok ? "✓ " : "– ", l)));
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

/* ---------- 02 Body: weight, stroke, construction, spacing, posture ---------- */
function stylesBar() {
  const chips = h("div", { class: "chips" }, S.styles.map((s, i) => h("button", { class: "chip", "aria-pressed": i === S.active, onclick: () => { S.active = i; save(); render(); scheduleOutline(); G.cache.clear(); refreshInspector(); } }, s.name)));
  const add = h("select", { class: "input sel-sm" }, h("option", { value: "" }, "+ Add style"), Object.keys(PRESETS).concat("Duplicate current", "Blank").map(n => h("option", { value: n }, n)));
  add.onchange = () => {
    const n = add.value; if (!n) return;
    const root = n === "Blank" ? "Style" : n === "Duplicate current" ? style().name : n;
    let name = root, k = 2; while (S.styles.some(s => s.name === name)) name = `${root} ${k++}`;
    const ns = n === "Duplicate current" ? { ...JSON.parse(JSON.stringify(style())), name } : makeStyle(name, PRESETS[n] ? n : null);
    S.styles.push(ns); S.active = S.styles.length - 1; save(); render(); scheduleOutline();
  };
  chips.append(add);
  const nm = h("input", { class: "input style-name", value: style().name, "aria-label": "Style name", maxlength: 30 });
  nm.onchange = () => { style().name = nm.value.trim() || "Regular"; save(); render(); };
  return h("div", { class: "styles-bar" }, h("div", { class: "mono quiet" }, "Styles in the family"), chips,
    h("div", { class: "row" }, nm, S.styles.length > 1 ? h("button", { class: "btn ghost sm", onclick: () => { S.styles.splice(S.active, 1); S.active = 0; save(); render(); scheduleOutline(); } }, "Remove") : null),
    h("p", { class: "fine" }, "Everything in Body applies to the selected style only."));
}
function panelBody(p) {
  p.append(...head("02 Body", "Shape the form", "Weight, stroke, construction, spacing and posture. Make a style for each job."));
  p.append(stylesBar());
  const axChanged = INFO.axes.filter(a => (style().axes[a.tag] ?? a.default) !== a.default).length;
  p.append(section("axes", "Design axes", { tags: ["axis"], extraChanged: axChanged, onReset: () => { for (const a of INFO.axes) style().axes[a.tag] = a.default; }, note: INFO.axes.length ? "The skeleton's own variations. Always try these first: they're drawn by the original designer." : null },
    ...(INFO.axes.length ? INFO.axes.map(axisControl) : [h("p", { class: "hint" }, "This skeleton has fixed styles, so it has no axes. The outline controls below still work.")])));
  p.append(section("weight", "Weight & stroke", { tags: ["outline"], keys: ["vx", "vy"], note: "Adds weight to strokes by direction, so you control contrast. To go lighter, use the Weight axis." }, control("vx"), control("vy")));
  p.append(section("construction", "Construction", { tags: ["outline", "glyph"], keys: ["tension"] }, control("tension"), locked(LOCKED.construction)));
  p.append(section("spacing", "Spacing & rhythm", { tags: ["spacing"], keys: ["sb", "track", "word", "kern"], note: "Check spacing in the Consistency view: nnonnoHHOHHO should look like an even fence." }, ...["sb", "track", "word", "kern"].map(control)));
  p.append(section("posture", "Style & posture", { tags: ["outline", "glyph"], keys: ["slant"] }, control("slant"), locked(LOCKED.posture)));
  p.append(h("button", { class: "btn sm next", onclick: () => go("skin") }, "Next: Skin"));
}

/* ---------- 03 Skin: terminals, detailing, alternates, symbols ---------- */
function panelSkin(p) {
  p.append(...head("03 Skin", "Add the character", "The details people remember. These apply to every style in the family."));
  p.append(section("corners", "Terminals & detailing", { tags: ["outline", "glyph"], keys: ["corner", "trapDepth", "trapSize"], note: "Open a letter like k, v or M in the inspector to see exactly where the cuts land." },
    control("corner"), control("trapDepth"), control("trapSize"), locked(LOCKED.terminals)));
  const alts = INFO.features.filter(f => !/tnum|onum|lnum|zero|case/.test(f.tag)), figs = INFO.features.filter(f => /tnum|onum|lnum|zero|case/.test(f.tag));
  const chipset = list => h("div", { class: "chips" }, list.map(f => h("button", {
    class: "chip", "aria-pressed": S.skin.features.includes(f.tag), title: f.tag,
    onclick: () => { const on = S.skin.features.includes(f.tag); S.skin.features = on ? S.skin.features.filter(x => x !== f.tag) : [...S.skin.features, f.tag]; save(); renderPanel(); refresh(); G.cache.clear(); refreshInspector(); },
  }, f.label)));
  p.append(section("glyphs", "Glyphs & alternates", { tags: ["outline", "glyph"], extraChanged: S.skin.features.filter(t => alts.some(f => f.tag === t)).length, onReset: () => { S.skin.features = S.skin.features.filter(t => !alts.some(f => f.tag === t)); }, note: "Alternates the skeleton already contains. Switched on, they become the default letters in your fonts." },
    alts.length ? chipset(alts) : h("p", { class: "hint" }, "This skeleton has no built-in alternates. Pick one with stylistic sets for more options."), locked(LOCKED.glyphs)));
  p.append(section("symbols", "Numerals & symbols", { tags: ["outline"], extraChanged: S.skin.features.filter(t => figs.some(f => f.tag === t)).length, onReset: () => { S.skin.features = S.skin.features.filter(t => !figs.some(f => f.tag === t)); }, note: "Figure styles baked in as the default. Check them in the Numerals & Symbols view." },
    figs.length ? chipset(figs) : h("p", { class: "hint" }, "No figure options in this skeleton. Figure height is under Skeleton › Proportions."),
    h("button", { class: "btn ghost sm", onclick: () => { S.ui.view = "numerals"; save(); renderViews(); renderCanvas(); } }, "Show Numerals & Symbols")));
  p.append(h("button", { class: "btn sm next", onclick: () => go("export") }, "Next: Export"));
}

/* ---------- 04 Export: formats, weights, metadata, features, specimen ---------- */
function nameProblem(v) {
  const n = v.trim().toLowerCase();
  const bad = (INFO.rfn || []).find(r => n.includes(r.toLowerCase()));
  if (bad) return `"${bad}" is the original font's reserved name, so it can't be in yours.`;
  if (n === S.base.family.toLowerCase()) return "Give it a new name, different from the original.";
  if (!/^[A-Za-z0-9 ]{1,40}$/.test(v.trim())) return "Letters, numbers and spaces only, up to 40 characters.";
  return null;
}
function panelExport(p) {
  p.append(...head("04 Export", "Name it and take it", "Desktop and web fonts, licence, specimen and recipe in one zip."));
  const nm = h("input", { class: "input wide", value: S.exp.familyName, maxlength: 40, "aria-label": "Family name" });
  const warn = h("div"), check = () => { warn.innerHTML = ""; const e = nameProblem(nm.value); if (e) warn.append(h("div", { class: "err" }, e)); };
  nm.oninput = () => { S.exp.familyName = nm.value; save(); check(); };
  const des = h("input", { class: "input wide", value: S.exp.designer, maxlength: 60, placeholder: "Your name", "aria-label": "Designer" });
  des.oninput = () => { S.exp.designer = des.value; save(); };
  const ver = h("input", { class: "input", value: S.exp.version, maxlength: 7, style: "width:110px", "aria-label": "Version" });
  ver.oninput = () => { S.exp.version = ver.value.trim(); save(); };
  p.append(section("name", "Name & metadata", {}, h("label", { class: "fld" }, h("span", { class: "mono quiet" }, "Family name"), nm), warn,
    h("label", { class: "fld" }, h("span", { class: "mono quiet" }, "Designer"), des),
    h("label", { class: "fld" }, h("span", { class: "mono quiet" }, "Version"), ver, h("span", { class: "fine" }, "Like 0.100 for a first draft, 1.000 for release.")),
    h("p", { class: "fine" }, `Written into every font: copyright MakeReign, the original designer's credit and the ${INFO.licence} licence.`)));
  p.append(section("weights", "Styles & weights", { tags: ["axis"] },
    h("ul", { class: "sum" }, S.styles.map((s, i) => h("li", {}, h("button", { class: "link", onclick: () => { S.active = i; go("body"); } }, s.name),
      h("span", { class: "fine" }, styleSummary(s))))),
    h("button", { class: "btn ghost sm", onclick: () => go("body") }, "Add or edit styles")));
  p.append(section("metrics", "Optical & technical", { tags: ["metrics"], keys: ["lineGap"], note: `Outlines: ${INFO.outline}. Units per em: ${INFO.upm}. Vertical metrics are recalculated to fit every glyph, so nothing clips in apps.` },
    control("lineGap")));
  const feats = S.skin.features.map(t => INFO.features.find(f => f.tag === t)?.label || t);
  p.append(section("features", "OpenType features", { tags: ["outline"] },
    h("p", { class: "fine" }, feats.length ? "Baked in as the default letters, so they work in every app, even ones without an OpenType menu:" : "No alternates switched on. Kerning and the skeleton's standard features (ligatures, fractions where present) are kept."),
    feats.length ? h("div", { class: "chips" }, feats.map(f => h("span", { class: "chip static" }, f))) : null,
    h("button", { class: "btn ghost sm", onclick: () => go("skin") }, "Change in Skin")));
  const f = h("div");
  [["otf", "OTF", "Desktop apps: Figma, Adobe"], ["ttf", "TTF", "Desktop apps and Office"], ["woff2", "WOFF2", "Websites"]].forEach(([k, l, d]) => {
    const cb = h("input", { type: "checkbox" }); cb.checked = S.exp.formats.includes(k);
    cb.onchange = () => { S.exp.formats = cb.checked ? [...new Set([...S.exp.formats, k])] : S.exp.formats.filter(x => x !== k); save(); };
    f.append(h("label", { class: "check" }, cb, h("b", {}, l), h("span", { class: "fine" }, d)));
  });
  p.append(section("formats", "Formats & specimen", {}, f, h("p", { class: "fine" }, "Every download includes specimen.html (open it in a browser), README.md, the licence and recipe.json to reopen your work here.")));
  p.append(h("div", { class: "summary" }, h("div", { class: "mono quiet" }, "What changes"), h("ul", { class: "sum" }, changeSummary().map(([a, b]) => h("li", {}, h("span", {}, a), h("span", { class: "fine" }, b))))));
  p.append(h("div", { class: "warn" }, `Built on ${S.base.family} (${INFO.licence}). Your family stays under the same licence: free for any use, including clients, but it can't be sold on its own.`));
  const btn = h("button", { class: "btn primary wide", onclick: () => doBuild(btn) }, "Build and download");
  p.append(btn); check();
}
function styleSummary(s) {
  const bits = Object.entries(s.axes).filter(([k]) => ["wght", "wdth", "opsz"].includes(k)).map(([k, v]) => `${k} ${Math.round(v)}`);
  if (s.vx || s.vy) bits.push("stroke");
  if (s.slant) bits.push(`${s.slant}°`);
  return bits.join(" · ") || "fixed";
}
function changeSummary() {
  const rows = [];
  const fk = ["xh", "cap", "asc", "desc", "fig", "width"].filter(k => !isDef(k));
  rows.push(["Proportions", fk.length ? fk.map(k => `${C[k].label} ${fmtV(k, getV(k))}`).join(", ") : "As drawn"]);
  const sk = ["corner", "trapDepth"].filter(k => !isDef(k));
  rows.push(["Details", sk.length ? sk.map(k => `${C[k].label} ${fmtV(k, getV(k))}`).join(", ") : "None"]);
  rows.push(["Styles", `${S.styles.length}: ${S.styles.map(s => s.name).join(", ")}`]);
  rows.push(["Line gap", S.fam.lineGap == null ? "Original" : `${S.fam.lineGap} units`]);
  return rows;
}
async function doBuild(btn) {
  const e = nameProblem(S.exp.familyName); if (e) { toast(e); return; }
  if (!/^\d{1,3}\.\d{3}$/.test(S.exp.version)) { toast("Version should look like 1.000 or 0.200"); return; }
  btn.disabled = true; btn.textContent = "Building your fonts…"; setStatus("Building: instancing, reshaping outlines, spacing, packaging…");
  try {
    const r = await post("/api/build", recipe());
    const blob = await r.blob();
    const name = (r.headers.get("Content-Disposition") || "").match(/filename="([^"]+)"/)?.[1] || "type-lab.zip";
    const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
    toast(`Downloaded ${name}`); setStatus(`Built ${name}`);
  } catch (err) { toast(err.message); setStatus(err.message, true); }
  btn.disabled = false; btn.textContent = "Build and download";
}
function recipe() {
  return { tool: "MRAD Type Lab", version: "0.2", base: S.base, fam: S.fam, styles: S.styles, skin: S.skin, familyName: S.exp.familyName.trim(), formats: S.exp.formats,
    meta: { designer: S.exp.designer.trim(), version: S.exp.version } };
}
function fromRecipe(r) {
  if (!r?.base?.family) throw new Error("bad");
  return migrate({ v: 2, step: "body", base: r.base, fam: r.fam, styles: r.styles || [], active: 0, skin: r.skin,
    exp: { familyName: r.familyName || "", formats: r.formats, designer: r.meta?.designer || "", version: r.meta?.version || "0.100" }, ui: S.ui });
}

/* ---------- preview ---------- */
function renderViews() {
  const v = $("#views"); v.innerHTML = "";
  VIEWS.forEach(([id, l]) => v.append(h("button", { "aria-pressed": S.ui.view === id, onclick: () => { S.ui.view = id; save(); renderViews(); renderCanvas(); } }, l)));
}
function outlineParams() {
  const s = style();
  return { family: S.base.family, file: S.base.file, fam: S.fam, style: s, skin: S.skin };
}
function needsOutline() {
  if (!INFO || !style() || !outlineOK()) return false;
  const s = style();
  return ["xh", "cap", "asc", "desc", "fig", "width"].some(k => S.fam[k]) || s.vx || s.vy || s.tension || s.slant || s.sb !== 100 || s.kern !== 100 || S.skin.corner || S.skin.trapDepth;
}
const outReady = () => outFace && outKey === JSON.stringify(outlineParams());
function previewCss() {
  const s = style();
  if (holding) return baseCss();
  if (needsOutline() && outFace) return `font-family:"${outFace.family}";font-feature-settings:normal;letter-spacing:0;word-spacing:0`;
  return `font-family:"tl-base";font-variation-settings:${fvs(s)};font-feature-settings:${ffs()};letter-spacing:${s.track}em;word-spacing:${s.word}em`;
}
const baseCss = () => `font-family:"tl-base";font-variation-settings:normal;font-feature-settings:normal`;
function renderCanvas() {
  const c = $("#canvas"); c.innerHTML = ""; c.classList.toggle("dark", $("#dark").checked);
  if (!INFO || !baseFace) {
    c.append(h("div", { class: "empty" }, h("span", { class: "mono quiet" }, "Preview"), h("p", { class: "display" }, "Start with a skeleton"), h("p", { class: "fine" }, "Choose an open font on the left. You'll see the full alphabet here, live, as you shape it.")));
    return;
  }
  const st = previewCss(), cmp = $("#cmp").checked && !holding, txt = S.ui.sample, v = S.ui.view;
  c.classList.toggle("stale", needsOutline() && !outReady() && !holding);
  const ed = (text, px, extra = "") => {
    const el = h("div", { class: "spec", contenteditable: "true", spellcheck: "false", style: `${st};font-size:${px}px;line-height:1.1;${extra}` }, text);
    el.oninput = () => { S.ui.sample = el.textContent; $("#sample").value = S.ui.sample; save(); };
    return [el, cmp ? h("div", { class: "spec ghost-line", style: `${baseCss()};font-size:${px}px;line-height:1.1;${extra}` }, text) : null];
  };
  const ch = (g, extra = "") => h("span", { class: "g", "data-ch": g, title: `Inspect ${g}`, "aria-pressed": G.ch === g }, g);
  if (v === "alphabet") {
    c.append(h("div", { class: "alpha", style: st }, UPPER.map((u, i) => h("div", { class: "pair" }, ch(u), ch(LOWER[i])))));
    if (cmp) c.append(h("div", { class: "cap" }, "Original skeleton"), h("div", { class: "alpha ghost-line small", style: baseCss() }, UPPER.map((u, i) => h("div", { class: "pair" }, u, LOWER[i]))));
    c.append(h("div", { class: "cap" }, "Click any letter to inspect its outline, before and after"));
    c.append(h("div", { class: "nums-row", style: st }, NUMS.map(n => ch(n))));
  } else if (v === "consistency") {
    c.append(h("div", { class: "cap first" }, "Control letters: n o H O set weight, curves and proportions"));
    c.append(h("div", { class: "letters", style: st }, ["n", "o", "H", "O"].map(g => ch(g))));
    if (cmp) c.append(h("div", { class: "letters ghost-line small", style: baseCss() }, ["n", "o", "H", "O"].map(g => h("span", {}, g))));
    c.append(h("div", { class: "cap" }, "Spacing fence: should read as an even rhythm"), ...ed("nnonnoHHOHHO", 72));
    c.append(h("div", { class: "cap" }, "Proportion test"), ...ed(txt || "Hamburgefonstiv", 72));
    c.append(h("div", { class: "cap" }, "Round and straight"), ...ed("odbpq HOHODQ", 56));
  } else if (v === "words") c.append(...ed(txt || SAMPLES.words, 140));
  else if (v === "paragraph") c.append(h("div", { class: "para" }, ...ed(txt || SAMPLES.paragraph, 22, "line-height:1.5"), h("div", { class: "cap" }, "Small"), ...ed(txt || SAMPLES.paragraph, 14, "line-height:1.5")));
  else if (v === "numerals") {
    c.append(h("div", { class: "nums-big", style: st }, NUMS.map(n => ch(n))));
    if (cmp) c.append(h("div", { class: "nums-big ghost-line small", style: baseCss() }, NUMS.join("")));
    SYMBOLS.slice(1).forEach(([label, set]) => c.append(h("div", { class: "cap" }, label), h("div", { class: "sym", style: st }, [...set].map(g => ch(g)))));
    c.append(h("div", { class: "cap" }, "In use"), ...ed("£1,250.00 · 24/7 · 09:41 · 3×4 = 12 · 50% off → Now", 40));
  } else if (v === "glyphs") c.append(h("div", { class: "grid", style: st }, GLYPHS.map(g => h("div", {}, ch(g)))));
  else if (v === "waterfall") c.append(h("div", { class: "wf" }, [12, 16, 24, 36, 56, 88, 140].map(px => h("div", { style: `${st};font-size:${px}px;line-height:1.2` }, h("span", { class: "px", style: "font-family:var(--mono)" }, `${px}`), txt || "Exploration"))));
}
function dropOutline() { if (outFace) document.fonts.delete(outFace); outFace = null; outKey = ""; }
function scheduleOutline() {
  clearTimeout(outTimer);
  if (!needsOutline()) { if (outFace) { dropOutline(); renderCanvas(); } setStatus(); return; }
  if (outReady()) return;
  setStatus(); outTimer = setTimeout(buildOutline, 420);
}
async function buildOutline() {
  if (outBusy) { scheduleOutline(); return; }
  outBusy = true; const params = outlineParams(), key = JSON.stringify(params); setStatus("Reshaping outlines…");
  try {
    const r = await post("/api/preview", params);
    const face = new FontFace("tl-out-" + Date.now(), await r.arrayBuffer()); await face.load(); document.fonts.add(face);
    if (outFace) document.fonts.delete(outFace);
    outFace = face; outKey = key; renderCanvas();
  } catch (e) { setStatus(e.message, true); outBusy = false; return; }
  outBusy = false; setStatus();
  if (key !== JSON.stringify(outlineParams())) scheduleOutline();
}
function setStatus(msg, err) {
  const st = $("#status"); st.innerHTML = "";
  if (msg) { st.append(h("span", { style: err ? "color:var(--maroon)" : "" }, msg)); return; }
  if (!INFO) { st.append(h("span", {}, "Pick a skeleton to begin")); return; }
  const mode = holding ? "Showing the original skeleton" : !needsOutline() ? "Live preview" : outReady() ? "Outline preview: exactly what you'll export" : "Outline preview updating…";
  st.append(h("span", {}, `${INFO.family} · ${INFO.licence} · ${INFO.glyphs} glyphs`), h("span", {}, `${mode}${style() ? ` · ${style().name}` : ""}`));
}

/* ---------- glyph inspector ---------- */
$("#canvas").addEventListener("click", e => {
  const t = e.target.closest("[data-ch]"); if (!t || !INFO) return;
  if (t.closest("[contenteditable]")) return;
  openInspector(t.dataset.ch);
});
function openInspector(ch) { G.ch = ch; $("#inspector").hidden = false; renderCanvas(); refreshInspector(); }
function closeInspector() { G.ch = null; $("#inspector").hidden = true; renderCanvas(); }
async function refreshInspector() {
  const el = $("#inspector"); if (!G.ch || el.hidden || !INFO) return;
  const params = { ...outlineParams(), char: G.ch }, key = JSON.stringify(params);
  if (G.cache.has(key)) { drawInspector(G.cache.get(key)); return; }
  drawInspector(G.last?.ch === G.ch ? G.last.d : null, true); // keep the last drawing visible while the new one renders
  try {
    const d = await (await post("/api/glyph", params)).json();
    G.cache.set(key, d);
    if (JSON.stringify({ ...outlineParams(), char: G.ch }) === key) drawInspector(d);
  } catch (e) { el.querySelector(".insp-svg").textContent = e.message; }
}
function drawInspector(d, loading) {
  const el = $("#inspector"); el.innerHTML = "";
  if (d && !loading) G.last = { ch: G.ch, d };
  const order = GLYPHS, i = order.indexOf(G.ch);
  const nav = dir => { const n = order[(i + dir + order.length) % order.length]; if (n) { G.ch = n; renderCanvas(); refreshInspector(); } };
  el.append(h("div", { class: "insp-h" },
    h("span", { class: "mono" }, "Inspector"),
    h("div", { class: "row tight" }, h("button", { class: "btn ghost sm", onclick: () => nav(-1), "aria-label": "Previous glyph" }, "←"), h("button", { class: "btn ghost sm", onclick: () => nav(1), "aria-label": "Next glyph" }, "→"), h("button", { class: "x", onclick: closeInspector, "aria-label": "Close inspector" }, "×"))));
  el.append(h("div", { class: "insp-title" }, h("span", { class: "insp-ch", style: previewCss() }, G.ch), h("div", {}, h("b", {}, d?.after?.name || ""), h("div", { class: "fine" }, `U+${G.ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")} · ${style().name}`))));
  el.append(h("div", { class: "seg small" }, [["overlay", "Overlay"], ["before", "Before"], ["after", "After"]].map(([m, l]) => h("button", { "aria-pressed": G.mode === m, onclick: () => { G.mode = m; drawInspector(d); } }, l))));
  const box = h("div", { class: `insp-svg${loading ? " loading" : ""}` });
  el.append(box);
  if (!d) { box.append(h("span", { class: "fine" }, "Drawing outline…")); return; }
  if (loading) el.querySelector(".insp-h .mono").textContent = "Inspector · updating…";
  if (!d.after) { box.append(h("span", { class: "fine" }, "This skeleton doesn't contain that character.")); return; }
  box.append(glyphSvg(d));
  const b = d.before || {}, a = d.after, row = (l, x, y) => h("li", {}, h("span", {}, l), h("span", { class: "mono" }, x === y ? `${y}` : `${x} → ${y}`));
  el.append(h("ul", { class: "sum insp-num" }, row("Advance width", b.adv, a.adv), row("Left sidebearing", b.lsb, a.lsb), row("Right sidebearing", b.rsb, a.rsb), row("Points", b.points, a.points),
    row("x-height", d.guidesBefore.xh, d.guides.xh), row("Cap height", d.guidesBefore.cap, d.guides.cap)));
  el.append(h("p", { class: "fine" }, `Units: ${d.guides.upm} per em. Outlined: original. Filled: yours.`));
}
function glyphSvg(d) {
  const NS = "http://www.w3.org/2000/svg", g = d.guides, gb = d.guidesBefore, upm = g.upm;
  const adv = Math.max(d.after.adv, d.before?.adv || 0);
  const top = Math.max(g.asc, g.cap, gb.asc, gb.cap) + upm * 0.14, bot = Math.min(g.desc, gb.desc) - upm * 0.1;
  const x0 = -upm * 0.12, w = adv + upm * 0.24;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `${x0} ${-top} ${w} ${top - bot}`);
  const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; svg.append(e); return e; };
  const fs = upm * 0.03;
  const lines = [];  // merge guides that sit too close to label separately, e.g. Inter's cap and ascender
  [["Baseline", 0], ["x-height", g.xh], ["Cap", g.cap], ["Ascender", g.asc], ["Descender", g.desc]].forEach(([l, y]) => {
    const near = lines.find(o => Math.abs(o.y - y) < fs * 1.3);
    if (near) near.l += ` / ${l}`; else lines.push({ l, y });
  });
  lines.forEach(({ l, y }) => {
    add("line", { x1: x0, x2: x0 + w, y1: -y, y2: -y, class: `gl${y === 0 ? " base" : ""}` });
    add("text", { x: x0 + w - fs * 0.4, y: -y - fs * 0.35, "font-size": fs, class: "gt", "text-anchor": "end" }, l);
  });
  add("line", { x1: 0, x2: 0, y1: -top, y2: -bot, class: "sbl" });
  add("line", { x1: d.after.adv, x2: d.after.adv, y1: -top, y2: -bot, class: "sbl" });
  if (d.before && d.before.adv !== d.after.adv) add("line", { x1: d.before.adv, x2: d.before.adv, y1: -top, y2: -bot, class: "sbl old" });
  if (G.mode !== "before") add("path", { d: d.after.d, transform: "scale(1,-1)", class: "after" });
  if (G.mode !== "after" && d.before) add("path", { d: d.before.d, transform: "scale(1,-1)", class: G.mode === "before" ? "after" : "before" });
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
    h("div", {}, h("b", {}, s.name), h("div", { class: "fine" }, `${s.recipe.base?.family || "No skeleton"} · ${s.recipe.styles?.length || 0} styles · ${new Date(s.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`)),
    h("div", { class: "row tight" },
      h("button", { class: "btn sm", onclick: async () => { const base = S.base?.family; S = fromRecipe(s.recipe); save(); $("#setupsDlg").close(); toast(`Loaded ${s.name}`); dropOutline(); G.cache.clear(); if (base !== S.base.family) { INFO = null; render(); } await restoreBase(); } }, "Load"),
      h("button", { class: "btn ghost sm", onclick: () => { const n = setups(); n.splice(i, 1); putSetups(n); drawSetups(); } }, "Delete")))));
}
$("#setupsBtn").onclick = () => { drawSetups(); $("#setupName").value = ""; $("#setupsDlg").showModal(); };
$("#setupsX").onclick = () => $("#setupsDlg").close();
$("#saveSetup").onclick = () => {
  if (!S.base) { toast("Pick a skeleton first"); return; }
  const name = $("#setupName").value.trim() || `${S.exp.familyName || "Setup"} · ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  const l = setups().filter(s => s.name !== name); l.unshift({ name, at: Date.now(), recipe: recipe() }); putSetups(l.slice(0, 30)); drawSetups(); toast(`Saved ${name}`);
};

/* ---------- chrome ---------- */
function showIntro(on) { $("#intro").hidden = !on; if (!on) { try { localStorage.setItem("mrad-type-lab-intro", "1"); } catch (e) {} } }
$("#startBtn").onclick = () => showIntro(false);
$("#howBtn").onclick = () => showIntro(true);
$("#sample").oninput = e => { S.ui.sample = e.target.value; save(); renderCanvas(); };
$("#cmp").onchange = renderCanvas; $("#dark").onchange = renderCanvas;
const hold = on => { if (holding === on || !INFO) return; holding = on; renderCanvas(); setStatus(); };
const hb = $("#holdBtn");
hb.addEventListener("pointerdown", () => hold(true));
["pointerup", "pointerleave", "pointercancel"].forEach(ev => hb.addEventListener(ev, () => hold(false)));
document.addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, [contenteditable]")) return;
  if (e.key === "\\") hold(true);
  if (e.key === "Escape" && G.ch) closeInspector();
  if (G.ch && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { const i = GLYPHS.indexOf(G.ch), n = GLYPHS[(i + (e.key === "ArrowRight" ? 1 : -1) + GLYPHS.length) % GLYPHS.length]; G.ch = n; renderCanvas(); refreshInspector(); }
});
document.addEventListener("keyup", e => { if (e.key === "\\") hold(false); });
$("#recipeBtn").onclick = () => { $("#recipeTxt").value = JSON.stringify(recipe(), null, 2); $("#recipeDlg").showModal(); };
$("#dlgX").onclick = () => $("#recipeDlg").close();
$("#copyRecipe").onclick = async () => { try { await navigator.clipboard.writeText($("#recipeTxt").value); toast("Recipe copied"); } catch (e) { $("#recipeTxt").select(); toast("Select and copy the text"); } };
$("#loadRecipe").onclick = async () => {
  try { S = fromRecipe(JSON.parse($("#recipeTxt").value)); save(); $("#recipeDlg").close(); toast("Recipe loaded"); INFO = null; dropOutline(); G.cache.clear(); render(); await restoreBase(); }
  catch (e) { toast("That doesn't look like a Type Lab recipe"); }
};

let introSeen = false; try { introSeen = !!localStorage.getItem("mrad-type-lab-intro"); } catch (e) {}
showIntro(!introSeen);
if (!S.base) S.step = "skeleton";
render(); restoreBase();
