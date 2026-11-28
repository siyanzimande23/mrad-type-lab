/* MRAD Type Lab v0.1: Skeleton → Body → Skin → Export */
const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
};

const STEPS = [["skeleton", "Skeleton"], ["body", "Body"], ["skin", "Skin"], ["export", "Export"]];
const CATS = ["All", "Sans", "Serif", "Display", "Handwriting", "Mono"];
const VIEWS = [["letters", "Letters"], ["words", "Words"], ["paragraph", "Paragraph"], ["glyphs", "Glyphs"], ["waterfall", "Waterfall"]];
const AXIS = {
  wght: ["Weight", "Overall thickness, light to heavy."], wdth: ["Width", "Condensed to extended."],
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
const PRESETS = {
  Display: { opsz: "max", wght: 0.85, track: -0.03, word: -0.02 },
  Headline: { opsz: 0.45, wght: 0.68, track: -0.015, word: 0 },
  Text: { opsz: "min+", wght: 0.38, track: 0, word: 0 },
  Micro: { opsz: "min", wght: 0.48, track: 0.04, word: 0.04 },
};
const SAMPLES = {
  words: "Wide open signal", paragraph:
    "Every journey starts with a clear line. A good typeface keeps its counters open and its rhythm even, so long reading feels easy and headlines land with confidence. The quick brown fox jumps over the lazy dog. 0123456789",
};
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&@#%*?!()€£$→".split("");
const DEV_NO_GOOGLE = location.hostname === "localhost" || location.hostname === "127.0.0.1";

const blank = () => ({
  v: 1, step: "skeleton", base: null, styles: [], active: 0,
  skin: { corner: 0, features: [] },
  exp: { familyName: "", formats: ["otf", "ttf", "woff2"] },
  ui: { cat: "All", q: "", variableOnly: true, sort: "popular", view: "letters", sample: "" },
});
let S = load();
let CAT = null, INFO = null, baseFace = null, skinFace = null, skinTimer = null, skinBusy = false, shown = 80;

function load() {
  try { const s = JSON.parse(localStorage.getItem("mrad-type-lab")); if (s && s.v === 1) return { ...blank(), ...s, ui: { ...blank().ui, ...s.ui } }; } catch (e) {}
  return blank();
}
function save() { try { localStorage.setItem("mrad-type-lab", JSON.stringify(S)); } catch (e) {} }
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200); }
const style = () => S.styles[S.active];

/* ---------- data ---------- */
async function api(path, opts) {
  const r = await fetch(path, opts);
  if (!r.ok) { let m = "Request failed"; try { m = (await r.json()).error || m; } catch (e) {} throw new Error(m); }
  return r;
}
async function loadCatalogue() {
  if (CAT) return CAT;
  CAT = await (await api("/api/catalogue")).json();
  return CAT;
}
async function selectBase(fam) {
  S.base = { family: fam.family, category: fam.category };
  INFO = null; S.skin.features = [];
  setStatus(`Loading ${fam.family}…`);
  render();
  try {
    INFO = await (await api(`/api/info?family=${encodeURIComponent(fam.family)}`)).json();
    if (!INFO.licence) throw new Error("This family's licence isn't OFL or Apache, so it can't be modified here.");
    S.base.file = INFO.file;
    const buf = await (await api(`/api/font?family=${encodeURIComponent(fam.family)}`)).arrayBuffer();
    baseFace = new FontFace("tl-base", buf); await baseFace.load();
    for (const f of [...document.fonts]) if (f.family === "tl-base" && f !== baseFace) document.fonts.delete(f);
    document.fonts.add(baseFace);
    if (!S.styles.length || S.styles.some(s => Object.keys(s.axes).some(k => !INFO.axes.find(a => a.tag === k)))) {
      S.styles = [makeStyle("Regular")]; S.active = 0;
    }
    if (!S.exp.familyName) S.exp.familyName = "MRAD Untitled";
    save(); render(); setStatus();
  } catch (e) { setStatus(e.message, true); toast(e.message); }
}
async function restoreBase() {
  if (!S.base) return;
  try {
    INFO = await (await api(`/api/info?family=${encodeURIComponent(S.base.family)}`)).json();
    const buf = await (await api(`/api/font?family=${encodeURIComponent(S.base.family)}`)).arrayBuffer();
    baseFace = new FontFace("tl-base", buf); await baseFace.load(); document.fonts.add(baseFace);
    render(); setStatus(); scheduleSkin();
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
  const axes = {};
  for (const a of (INFO?.axes || [])) axes[a.tag] = a.default;
  let track = 0, word = 0;
  const wq = (INFO?.axes || []).find(a => a.tag === "wght");
  if (wq && name === "Regular" && wq.min <= 400 && wq.max >= 400) axes.wght = 400;
  if (preset && PRESETS[preset]) {
    const p = PRESETS[preset];
    for (const a of INFO.axes) if (p[a.tag] != null) axes[a.tag] = axisVal(a, p[a.tag]);
    const w = INFO.axes.find(a => a.tag === "wght");
    if (w) axes.wght = Math.round(w.min + (w.max - w.min) * p.wght);
    track = p.track; word = p.word;
  }
  return { name, axes, track, word };
}
function fvs(s) { return Object.entries(s.axes).map(([k, v]) => `"${k}" ${v}`).join(", ") || "normal"; }
function ffs() { return S.skin.features.length ? S.skin.features.map(f => `"${f}" 1`).join(", ") : "normal"; }

/* ---------- render ---------- */
function render() {
  renderSteps(); renderPanel(); renderViews(); renderCanvas(); setStatus();
  $("#sample").value = S.ui.sample;
}
function renderSteps() {
  const nav = $("#steps"); nav.innerHTML = "";
  STEPS.forEach(([id, label], i) => nav.append(h("button", {
    "aria-current": S.step === id ? "step" : false, disabled: i > 0 && !INFO,
    onclick: () => { S.step = id; save(); render(); },
  }, h("span", { class: "mono" }, `0${i + 1}`), label)));
}
function renderPanel() {
  const p = $("#panel"); p.innerHTML = "";
  if (S.step !== "skeleton" && !INFO) { p.append(h("p", { class: "hint" }, S.base ? `Loading ${S.base.family}…` : "Pick a skeleton first.")); return; }
  ({ skeleton: panelSkeleton, body: panelBody, skin: panelSkin, export: panelExport })[S.step](p);
}

function panelSkeleton(p) {
  p.append(h("span", { class: "mono quiet" }, "01 Skeleton"), h("h2", {}, "Choose the bones"),
    h("p", { class: "hint" }, "Every open font on Google Fonts. Variable fonts give you the most sliders."));
  const q = h("input", { class: "input", type: "search", placeholder: "Search families", value: S.ui.q, style: "width:100%" });
  q.oninput = () => { S.ui.q = q.value; shown = 80; save(); drawList(); };
  const cats = h("div", { class: "chips", style: "margin:12px 0" }, CATS.map(c => h("button", {
    class: "chip", "aria-pressed": S.ui.cat === c, onclick: () => { S.ui.cat = c; shown = 80; save(); renderPanel(); },
  }, c)));
  const vo = h("input", { type: "checkbox" }); vo.checked = S.ui.variableOnly;
  vo.onchange = () => { S.ui.variableOnly = vo.checked; shown = 80; save(); drawList(); };
  const sort = h("select", { class: "input" }, [["popular", "Popular"], ["new", "Newest"], ["az", "A to Z"]].map(([v, l]) => h("option", { value: v, selected: S.ui.sort === v }, l)));
  sort.onchange = () => { S.ui.sort = sort.value; save(); drawList(); };
  p.append(q, cats, h("div", { class: "row", style: "justify-content:space-between" }, h("label", { class: "check" }, vo, "Variable fonts only"), sort));
  const list = h("div", { class: "list", id: "famList" }); p.append(list, h("div", { id: "famMore" }));
  loadCatalogue().then(drawList).catch(e => list.append(h("p", { class: "err" }, e.message)));
}
function drawList() {
  const list = $("#famList"); if (!list || !CAT) return;
  let rows = CAT.filter(f => (S.ui.cat === "All" || f.category === S.ui.cat) && (!S.ui.variableOnly || f.axes.length)
    && (!S.ui.q || f.family.toLowerCase().includes(S.ui.q.toLowerCase())));
  rows.sort(S.ui.sort === "az" ? (a, b) => a.family.localeCompare(b.family) : S.ui.sort === "new" ? (a, b) => b.added.localeCompare(a.added) : (a, b) => a.popularity - b.popularity);
  list.innerHTML = "";
  rows.slice(0, shown).forEach(f => {
    const nm = h("span", { class: "nm" }, f.family);
    const el = h("button", { class: "fam", "aria-selected": S.base?.family === f.family, onclick: () => selectBase(f) },
      nm, h("span", { class: "ax" }, f.axes.length ? axList(f.axes) : `${f.weights[0]}–${f.weights[1]}`));
    list.append(el); lazyName(nm, f.family);
  });
  const more = $("#famMore"); more.innerHTML = "";
  if (rows.length > shown) more.append(h("button", { class: "btn ghost sm more", onclick: () => { shown += 120; drawList(); } }, `Show more (${rows.length - shown})`));
  if (!rows.length) list.append(h("p", { class: "hint" }, "No families match."));
}
const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; io.unobserve(e.target); const fam = e.target.dataset.fam;
  if (DEV_NO_GOOGLE) return;
  const l = h("link", { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam).replace(/%20/g, "+")}&text=${encodeURIComponent(fam)}&display=swap` });
  document.head.append(l); e.target.style.fontFamily = `"${fam}", var(--sans)`;
})) : null;
function axList(ax) { const t = ax.map(a => a[0]); return t.length > 4 ? `${t.slice(0, 3).join(" ")} +${t.length - 3}` : t.join(" "); }
function lazyName(el, fam) { el.dataset.fam = fam; io?.observe(el); }

function panelBody(p) {
  p.append(h("span", { class: "mono quiet" }, "02 Body"), h("h2", {}, "Shape the form"),
    h("p", { class: "hint" }, "Make a style for each job, from big headlines to small labels. Each one keeps its own settings."));
  const g = h("div", { class: "group" }, h("div", { class: "mono" }, "Styles"));
  const chips = h("div", { class: "chips" }, S.styles.map((s, i) => h("button", { class: "chip", "aria-pressed": i === S.active, onclick: () => { S.active = i; save(); render(); scheduleSkin(); } }, s.name)));
  const add = h("select", { class: "input", style: "padding:6px 10px" }, h("option", { value: "" }, "+ Add style"), Object.keys(PRESETS).concat("Custom").map(n => h("option", { value: n }, n)));
  add.onchange = () => { if (!add.value) return; const n = add.value; let name = n === "Custom" ? "Style" : n, k = 2; while (S.styles.some(s => s.name === name)) name = `${n === "Custom" ? "Style" : n} ${k++}`; S.styles.push(makeStyle(name, n)); S.active = S.styles.length - 1; save(); render(); scheduleSkin(); };
  chips.append(add); g.append(chips);
  const nm = h("input", { class: "input style-name", value: style().name, "aria-label": "Style name" });
  nm.onchange = () => { style().name = nm.value.trim() || "Regular"; save(); render(); };
  g.append(nm);
  if (S.styles.length > 1) g.append(h("button", { class: "btn ghost sm", style: "margin-top:8px", onclick: () => { S.styles.splice(S.active, 1); S.active = 0; save(); render(); scheduleSkin(); } }, "Remove this style"));
  p.append(g);
  const ax = h("div", { class: "group" }, h("div", { class: "mono" }, "Form", h("span", {}, `${INFO.axes.length} axes`)));
  if (!INFO.axes.length) ax.append(h("p", { class: "hint" }, "This skeleton has fixed styles, so only spacing can change. Pick a variable font for more sliders."));
  for (const a of INFO.axes) {
    const [label, why] = AXIS[a.tag] || [a.name, ""];
    ax.append(slider(label, a.tag, a.min, a.max, (a.max - a.min) > 20 ? 1 : 0.1, () => style().axes[a.tag], v => style().axes[a.tag] = v, why));
  }
  p.append(ax);
  const sp = h("div", { class: "group" }, h("div", { class: "mono" }, "Spacing"));
  sp.append(slider("Tracking", "em", -0.12, 0.25, 0.005, () => style().track, v => style().track = v, "Even space between letters. Negative is tighter."));
  sp.append(slider("Word space", "em", -0.15, 0.5, 0.01, () => style().word, v => style().word = v, "Extra space between words."));
  p.append(sp, h("div", { class: "row" }, h("button", { class: "btn ghost sm", onclick: () => { const n = style().name; S.styles[S.active] = makeStyle(n, PRESETS[n] ? n : null); save(); render(); scheduleSkin(); } }, "Reset style"),
    h("button", { class: "btn sm", onclick: () => go("skin") }, "Next: Skin")));
}
function slider(label, tag, min, max, step, get, set, why) {
  const val = h("span", { class: "val" }, fmt(get(), step));
  const r = h("input", { type: "range", min, max, step, value: get(), "aria-label": label });
  r.oninput = () => { set(parseFloat(r.value)); val.textContent = fmt(get(), step); save(); renderCanvas(); scheduleSkin(); };
  return h("div", { class: "ctl" }, h("div", { class: "top-line" }, h("span", {}, label, h("span", { class: "tag" }, tag)), val), r, why ? h("div", { class: "why" }, why) : null);
}
const fmt = (v, step) => step < 0.1 ? (+v).toFixed(3) : step < 1 ? (+v).toFixed(1) : Math.round(v);

function panelSkin(p) {
  p.append(h("span", { class: "mono quiet" }, "03 Skin"), h("h2", {}, "Add the character"),
    h("p", { class: "hint" }, "Details that make it recognisable. They apply to every style."));
  const c = h("div", { class: "group" }, h("div", { class: "mono" }, "Corners"));
  c.append(slider("Corner radius", "units", 0, 80, 1, () => S.skin.corner, v => S.skin.corner = v, "Rounds the straight corners. The preview re-renders a moment after you let go."));
  p.append(c);
  const a = h("div", { class: "group" }, h("div", { class: "mono" }, "Alternates", h("span", {}, "from the skeleton")));
  if (!INFO.features.length) a.append(h("p", { class: "hint" }, "This skeleton has no built-in alternates. Try another skeleton, or wait for drawing in a later version."));
  else a.append(h("div", { class: "chips" }, INFO.features.map(f => h("button", {
    class: "chip", "aria-pressed": S.skin.features.includes(f.tag),
    onclick: () => { const on = S.skin.features.includes(f.tag); S.skin.features = on ? S.skin.features.filter(x => x !== f.tag) : [...S.skin.features, f.tag]; save(); renderPanel(); renderCanvas(); scheduleSkin(); },
  }, f.label))), h("p", { class: "fine", style: "margin-top:8px" }, "Switched-on alternates become the default letters in your exported fonts."));
  p.append(a);
  p.append(h("div", { class: "group" }, h("div", { class: "mono" }, "Coming next"), h("div", { class: "chips" }, ["Ink traps", "Terminals", "Square dots", "Signature letters"].map(n => h("span", { class: "chip soon" }, n)))));
  p.append(h("button", { class: "btn sm", onclick: () => go("export") }, "Next: Export"));
}

function panelExport(p) {
  p.append(h("span", { class: "mono quiet" }, "04 Export"), h("h2", {}, "Name it and take it"),
    h("p", { class: "hint" }, "Download a zip with desktop fonts, web fonts, the licence, a specimen and your recipe."));
  const nm = h("input", { class: "input", style: "width:100%", value: S.exp.familyName, maxlength: 40, "aria-label": "Family name" });
  nm.oninput = () => { S.exp.familyName = nm.value; save(); check(); };
  const warn = h("div");
  const check = () => {
    warn.innerHTML = ""; const n = nm.value.trim().toLowerCase();
    const bad = (INFO.rfn || []).find(r => n.includes(r.toLowerCase()));
    if (bad) warn.append(h("div", { class: "err" }, `"${bad}" is the original font's reserved name, so it can't be in yours.`));
    else if (n === S.base.family.toLowerCase()) warn.append(h("div", { class: "err" }, "Give it a new name, different from the original."));
    else if (!/^[A-Za-z0-9 ]{1,40}$/.test(nm.value.trim())) warn.append(h("div", { class: "err" }, "Letters, numbers and spaces only, up to 40 characters."));
  };
  p.append(h("div", { class: "group" }, h("div", { class: "mono" }, "Family name"), nm, warn));
  const f = h("div", { class: "group" }, h("div", { class: "mono" }, "Formats"));
  [["otf", "OTF", "Desktop apps (Figma, Adobe)"], ["ttf", "TTF", "Desktop apps and Office"], ["woff2", "WOFF2", "Websites"]].forEach(([k, l, d]) => {
    const cb = h("input", { type: "checkbox" }); cb.checked = S.exp.formats.includes(k);
    cb.onchange = () => { S.exp.formats = cb.checked ? [...new Set([...S.exp.formats, k])] : S.exp.formats.filter(x => x !== k); save(); };
    f.append(h("label", { class: "check" }, cb, h("b", {}, l), h("span", { class: "fine" }, d)));
  });
  p.append(f);
  p.append(h("div", { class: "group" }, h("div", { class: "mono" }, "In the family", h("span", {}, `${S.styles.length} styles`)),
    h("ul", { class: "sum" }, S.styles.map(s => h("li", {}, h("span", {}, s.name), h("span", { class: "fine" }, Object.entries(s.axes).filter(([k]) => ["wght", "wdth", "opsz"].includes(k)).map(([k, v]) => `${k} ${Math.round(v)}`).join(" · ") || "fixed"))))));
  p.append(h("div", { class: "warn" }, `Built on ${S.base.family} (${INFO.licence}). Your family stays under the same licence: free for any use, including clients, but it can't be sold on its own.`));
  const btn = h("button", { class: "btn primary", style: "width:100%", onclick: () => doBuild(btn) }, "Build and download");
  p.append(btn); check();
}
async function doBuild(btn) {
  btn.disabled = true; btn.textContent = "Building your fonts…"; setStatus("Building: instancing, shaping, packaging…");
  try {
    const r = await api("/api/build", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(recipe()) });
    const blob = await r.blob();
    const name = (r.headers.get("Content-Disposition") || "").match(/filename="([^"]+)"/)?.[1] || "type-lab.zip";
    const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
    toast(`Downloaded ${name}`); setStatus(`Built ${name}`);
  } catch (e) { toast(e.message); setStatus(e.message, true); }
  btn.disabled = false; btn.textContent = "Build and download";
}
function recipe() {
  return { tool: "MRAD Type Lab", version: "0.1", base: S.base, styles: S.styles, skin: S.skin, familyName: S.exp.familyName.trim(), formats: S.exp.formats };
}
function go(step) { S.step = step; save(); render(); $("#panel").scrollTop = 0; }

/* ---------- preview ---------- */
function renderViews() {
  const v = $("#views"); v.innerHTML = "";
  VIEWS.forEach(([id, l]) => v.append(h("button", { "aria-pressed": S.ui.view === id, onclick: () => { S.ui.view = id; save(); renderViews(); renderCanvas(); } }, l)));
}
function previewStyle(s) {
  if (skinFace && needsSkin()) return `font-family:"${skinFace.family}";font-feature-settings:normal;letter-spacing:0;word-spacing:0`;
  return `font-family:"tl-base";font-variation-settings:${fvs(s)};font-feature-settings:${ffs()};letter-spacing:${s.track}em;word-spacing:${s.word}em`;
}
function baseStyle() { return `font-family:"tl-base";font-variation-settings:normal;font-feature-settings:normal`; }
function renderCanvas() {
  const c = $("#canvas"); c.innerHTML = "";
  if (!INFO || !baseFace) {
    c.append(h("div", { class: "empty" }, h("span", { class: "mono quiet" }, "Preview"), h("p", { class: "display" }, "Start with a skeleton"), h("p", { class: "fine" }, "Choose an open font on the left. You'll see it here, live, as you shape it.")));
    return;
  }
  const s = style(), st = previewStyle(s), cmp = $("#cmp").checked, txt = S.ui.sample;
  const line = (text, px, extra = "") => {
    const el = h("div", { class: "spec", contenteditable: "true", spellcheck: "false", style: `${st};font-size:${px}px;line-height:1.08;${extra}` }, text);
    el.oninput = () => { S.ui.sample = el.textContent; $("#sample").value = S.ui.sample; save(); };
    return [el, cmp ? h("div", { class: "spec ghost-line", style: `${baseStyle()};font-size:${px}px;line-height:1.08;${extra}` }, text) : null].filter(Boolean);
  };
  const v = S.ui.view;
  if (v === "letters") {
    c.append(h("div", { class: "letters" }, ["n", "o", "H", "O"].map(ch => h("span", { style: `${st};font-size:min(22vw,260px);line-height:1` }, ch))));
    if (cmp) c.append(h("div", { class: "letters ghost-line" }, ["n", "o", "H", "O"].map(ch => h("span", { style: `${baseStyle()};font-size:min(11vw,130px);line-height:1` }, ch))));
    c.append(h("div", { class: "cap" }, "Control letters set the weight, curves and proportions"), ...line(txt || "Hamburgefonstiv", 72));
  } else if (v === "words") c.append(...line(txt || SAMPLES.words, 140, "letter-spacing:inherit"));
  else if (v === "paragraph") c.append(h("div", { style: "max-width:760px" }, ...line(txt || SAMPLES.paragraph, 22, "line-height:1.5")));
  else if (v === "glyphs") c.append(h("div", { class: "grid", style: st }, GLYPHS.map(g => h("div", {}, g))));
  else if (v === "waterfall") c.append(h("div", { class: "wf" }, [12, 16, 24, 36, 56, 88, 140].map(px => h("div", { style: `${st};font-size:${px}px;line-height:1.2` }, h("span", { class: "px", style: "font-family:var(--mono)" }, `${px}`), txt || "Exploration"))));
  c.classList.toggle("dark", $("#dark").checked);
}
function needsSkin() { return S.skin.corner > 0; }
function scheduleSkin() {
  clearTimeout(skinTimer);
  if (!INFO || !needsSkin()) { if (skinFace) { skinFace = null; renderCanvas(); } return; }
  skinTimer = setTimeout(buildSkin, 450);
}
async function buildSkin() {
  if (skinBusy) { scheduleSkin(); return; }
  skinBusy = true; setStatus("Rendering details…");
  try {
    const r = await api("/api/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ family: S.base.family, file: S.base.file, style: style(), skin: S.skin }) });
    const face = new FontFace("tl-skin-" + Date.now(), await r.arrayBuffer()); await face.load(); document.fonts.add(face);
    if (skinFace) document.fonts.delete(skinFace);
    skinFace = face; renderCanvas(); setStatus();
  } catch (e) { setStatus(e.message, true); }
  skinBusy = false;
}
function setStatus(msg, err) {
  const st = $("#status"); st.innerHTML = "";
  if (msg) { st.append(h("span", { style: err ? "color:var(--maroon)" : "" }, msg)); return; }
  if (INFO) st.append(h("span", {}, `${INFO.family} · ${INFO.licence} · ${INFO.glyphs} glyphs · ${INFO.axes.length} axes`), h("span", {}, style() ? `Editing: ${style().name}` : ""));
  else st.append(h("span", {}, "Pick a skeleton to begin"));
}

/* ---------- chrome ---------- */
function showIntro(on) { $("#intro").hidden = !on; if (!on) { try { localStorage.setItem("mrad-type-lab-intro", "1"); } catch (e) {} } }
$("#startBtn").onclick = () => showIntro(false);
$("#howBtn").onclick = () => showIntro(true);
$("#sample").oninput = e => { S.ui.sample = e.target.value; save(); renderCanvas(); };
$("#cmp").onchange = renderCanvas; $("#dark").onchange = renderCanvas;
$("#recipeBtn").onclick = () => { $("#recipeTxt").value = JSON.stringify(recipe(), null, 2); $("#recipeDlg").showModal(); };
$("#dlgX").onclick = () => $("#recipeDlg").close();
$("#copyRecipe").onclick = async () => { try { await navigator.clipboard.writeText($("#recipeTxt").value); toast("Recipe copied"); } catch (e) { $("#recipeTxt").select(); toast("Select and copy the text"); } };
$("#loadRecipe").onclick = async () => {
  try {
    const r = JSON.parse($("#recipeTxt").value); if (!r.base?.family) throw 0;
    S = { ...blank(), base: r.base, styles: r.styles || [], skin: r.skin || blank().skin, exp: { familyName: r.familyName || "", formats: r.formats || blank().exp.formats }, step: "body" };
    save(); $("#recipeDlg").close(); toast("Recipe loaded"); await restoreBase();
  } catch (e) { toast("That doesn't look like a Type Lab recipe"); }
};

let introSeen = false; try { introSeen = !!localStorage.getItem("mrad-type-lab-intro"); } catch (e) {}
showIntro(!introSeen);
if (!INFO && S.step !== "skeleton" && !S.base) S.step = "skeleton";
render(); setStatus(); restoreBase();
