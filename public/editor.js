/* MRAD Type Lab glyph editor (Draw depth).
   Works in cubic Béziers, the way designers know from Figma and Illustrator. The app converts drawings to the font's
   quadratic curves for the live engine and the export.
   Drawing: { a: advance width, c: [contour, ...] }, contour = [{x, y, on, smooth}, ...] with off-curve handles in pairs. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
  const clone = d => ({ a: d.a, c: d.c.map(ct => ct.map(p => ({ x: p.x, y: p.y, on: p.on, smooth: !!p.smooth }))) });
  const hyp = Math.hypot;

  function open(o) {
    // o: { host, name, ch, drawing, ghost (quadratic contours or null), metrics {xh, cap, asc, desc, upm}, onChange(d), onClose(), onRevert(), starters: [{ch, get()}], preview(el) }
    let D = clone(o.drawing);
    let tool = "select", sel = new Set(), hist = [JSON.stringify(D)], future = [], view = null, showGhost = true, pen = null;
    const M = o.metrics, upm = M.upm || 1000;

    const wrap = el("div", { class: "ed" });
    const svg = sv("svg", { class: "ed-canvas" });
    const toolsSeg = el("div", { class: "seg small ed-tools" });
    const btn = (label, title, fn, cls = "btn ghost sm") => el("button", { class: cls, title, onclick: fn }, label);
    const fW = el("input", { class: "input ed-num", type: "number", title: "Advance width" });
    const fL = el("input", { class: "input ed-num", type: "number", title: "Left sidebearing" });
    const fR = el("input", { class: "input ed-num", type: "number", title: "Right sidebearing" });
    const starter = el("select", { class: "input sel-sm", title: "Start this glyph from another one" }, el("option", { value: "" }, "Start from…"), ...o.starters.map(s => el("option", { value: s.id || s.ch }, s.label || s.ch)));
    const ghostCb = el("input", { type: "checkbox", checked: true });
    const preview = el("div", { class: "ed-preview" });
    const status = el("span", { class: "fine ed-status" });
    wrap.append(
      el("div", { class: "ed-top" },
        el("div", { class: "ed-id" }, el("span", { class: "ed-ch" }, o.ch), el("div", {}, el("b", {}, o.name), el("div", { class: "fine" }, "Draw and shape"))),
        toolsSeg,
        el("div", { class: "row tight" }, btn("Undo", "Undo (Cmd Z)", undo), btn("Redo", "Redo (Shift Cmd Z)", redo)),
        starter,
        el("label", { class: "tog" }, ghostCb, " Original"),
        el("div", { class: "row tight ed-shape" }, btn("Flip ↔", "Flip the selection (or the whole letter) horizontally", () => flip(0)), btn("Flip ↕", "Flip the selection (or the whole letter) vertically", () => flip(1))),
        el("div", { class: "ed-metrics" }, el("label", {}, "Width", fW), el("label", {}, "Left", fL), el("label", {}, "Right", fR)),
        o.autoSpace ? btn("Auto-space", "Set the sidebearings from the white inside the letter, matched to your n and H", () => { const d = o.autoSpace(clone(D)); if (d) { D = clone(d); commit(); } }) : null,
        btn("Reset glyph", "Go back to the original glyph", () => { if (o.onRevert) { const d = o.onRevert(); if (d) { D = clone(d); sel.clear(); commit(); } } }),
        btn("Done", "Close the editor (Esc)", close, "btn sm")),
      el("div", { class: "ed-body" }, svg),
      el("div", { class: "ed-foot" }, preview,
        el("div", { class: "ed-help fine" }, "Select (V): click the outline to pick a whole shape, drag points and handles, drag empty space to box-select. With two or more points picked, drag the box corners to scale (Shift keeps proportions, Alt scales from the centre). Double-click a point: smooth or corner. Double-click the outline: add a point. Delete removes. Arrows nudge (Shift ×10). Pen (P): click for corners, click-drag for curves, click the first point to close. Space-drag pans, scroll zooms."),
        status));
    o.host.append(wrap);
    [["select", "Select"], ["pen", "Pen"]].forEach(([t, l]) => toolsSeg.append(el("button", { "aria-pressed": tool === t, "data-tool": t, onclick: () => setTool(t) }, l)));
    ghostCb.onchange = () => { showGhost = ghostCb.checked; draw(); };
    starter.onchange = () => { const s = o.starters.find(x => (x.id || x.ch) === starter.value); starter.value = ""; if (s) { const d = s.get(); if (d) { D = clone(d); sel.clear(); commit(); } } };
    const num = (inp, fn) => { inp.onchange = () => { const v = parseFloat(inp.value); if (!isNaN(v)) { fn(v); commit(); } }; };
    num(fW, v => { D.a = Math.max(0, Math.round(v)); });
    num(fL, v => { const b = box(); if (b) shiftAll(v - b.x0, true); });
    num(fR, v => { const b = box(); if (b) D.a = Math.round(b.x1 + v); });

    function setTool(t) { finishPen(); tool = t; toolsSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === t)); svg.style.cursor = t === "pen" ? "crosshair" : "default"; draw(); }
    function box() { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const ct of D.c) for (const p of ct) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return x0 === Infinity ? null : { x0, x1, y0, y1 }; }
    function selPoints() { const out = new Set(); for (const k of sel) { const [ci, pi] = k.split(":").map(Number), ct = D.c[ci]; if (!ct || !ct[pi]) continue; const p = ct[pi]; out.add(p); if (p.on) { const n = ct.length, a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n]; if (!a.on) out.add(a); if (!b.on) out.add(b); } } return [...out]; }
    function selBox() { if (sel.size < 2) return null; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of selPoints()) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return x1 - x0 < 1 && y1 - y0 < 1 ? null : { x0, x1, y0, y1 }; }
    function flip(axis) {
      const pts = sel.size ? selPoints() : D.c.flat(); if (!pts.length) return;
      const b = sel.size ? selBox() || box() : box(); if (!b) return;
      const c = axis ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2;
      for (const p of pts) { if (axis) p.y = Math.round(2 * c - p.y); else p.x = Math.round(2 * c - p.x); }
      // a mirrored shape runs the other way round: reverse the touched contours so fills stay correct
      const touched = new Set(); D.c.forEach((ct, ci) => { if (ct.length && ct.every(p => pts.includes(p))) touched.add(ci); });
      for (const ci of touched) { const ct = D.c[ci], s0 = ct.findIndex(p => p.on); const rot = ct.slice(s0).concat(ct.slice(0, s0)); D.c[ci] = [rot[0], ...rot.slice(1).reverse()]; }
      sel.clear(); commit();
    }
    function shiftAll(dx, keepRight) { for (const ct of D.c) for (const p of ct) p.x += dx; if (keepRight) D.a += dx; }

    /* ---------- view ---------- */
    function fit() {
      const r = svg.getBoundingClientRect(), W = r.width || 800, H = r.height || 500;
      const top = Math.max(M.asc, M.cap) + upm * 0.12, bot = M.desc - upm * 0.12;
      const w = Math.max(D.a, upm * 0.6) + upm * 0.3;
      const scale = Math.min(H / (top - bot), W / w);
      view = { scale, ox: (W - D.a * scale) / 2, oy: (H - (top + bot) * scale) / 2 + bot * scale * 0 + top * scale - ((top - bot) * scale - H) / 2 * 0 };
      view.oy = H / 2 + ((top + bot) / 2) * scale;
    }
    const sx = x => x * view.scale + view.ox, sy = y => -y * view.scale + view.oy;
    const fx = X => (X - view.ox) / view.scale, fy = Y => (view.oy - Y) / view.scale;

    /* ---------- drawing ---------- */
    function pathOf(contours, closeOpen = true) {
      let d = "";
      for (const ct of contours) {
        const n = ct.length; if (!n) continue;
        const s = ct.findIndex(p => p.on); if (s < 0) continue;
        const P = i => ct[(s + i) % n];
        d += `M${sx(P(0).x)} ${sy(P(0).y)}`;
        let i = 1;
        const isOpen = ct === (pen && pen.ct);
        const lim = isOpen ? n - s : n;
        while (i <= lim) {
          if (isOpen && i >= n) break;
          const q = P(i);
          if (q.on) { d += `L${sx(q.x)} ${sy(q.y)}`; i++; continue; }
          const r = P(i + 1), e = P(i + 2);
          if (isOpen && i + 2 > n) break;
          d += `C${sx(q.x)} ${sy(q.y)} ${sx(r.x)} ${sy(r.y)} ${sx(e.x)} ${sy(e.y)}`; i += 3;
        }
        if (!isOpen && closeOpen) d += "Z";
      }
      return d;
    }
    function ghostPath() {
      if (!o.ghost) return "";
      let d = "";
      for (const ct of o.ghost) {
        const n = ct.length; if (!n) continue;
        let s = ct.findIndex(q => q[2]); let pts = ct;
        if (s < 0) { pts = [[(ct[0][0] + ct[n - 1][0]) / 2, (ct[0][1] + ct[n - 1][1]) / 2, 1], ...ct]; s = 0; }
        const N = pts.length, P = i => pts[(s + i) % N];
        d += `M${sx(P(0)[0])} ${sy(P(0)[1])}`;
        let i = 1;
        while (i <= N) { const q = P(i); if (q[2]) { d += `L${sx(q[0])} ${sy(q[1])}`; i++; continue; } const nx = P(i + 1), e = nx[2] ? nx : [(q[0] + nx[0]) / 2, (q[1] + nx[1]) / 2]; d += `Q${sx(q[0])} ${sy(q[1])} ${sx(e[0])} ${sy(e[1])}`; i += nx[2] ? 2 : 1; }
        d += "Z";
      }
      return d;
    }
    function draw() {
      if (!view) fit();
      svg.innerHTML = "";
      const r = svg.getBoundingClientRect(), W = r.width, H = r.height;
      const g = sv("g");
      // zones
      const zones = [["Ascender", M.asc], ["Cap height", M.cap], ["x-height", M.xh], ["Baseline", 0], ["Descender", M.desc]];
      const seen = [];
      for (const [l, y] of zones) {
        g.append(sv("line", { x1: 0, x2: W, y1: sy(y), y2: sy(y), class: y === 0 ? "ed-base" : "ed-zone" }));
        if (seen.some(v => Math.abs(v - y) < 14 / view.scale)) continue; seen.push(y);
        const t = sv("text", { x: 12, y: sy(y) - 5, class: "ed-zl" }); t.textContent = l; g.append(t);
      }
      // sidebearings
      for (const [x, k] of [[0, "l"], [D.a, "r"]]) g.append(sv("line", { x1: sx(x), x2: sx(x), y1: 0, y2: H, class: "ed-sb", "data-sb": k }));
      if (showGhost && o.ghost) g.append(sv("path", { d: ghostPath(), class: "ed-ghost" }));
      g.append(sv("path", { d: pathOf(D.c), class: "ed-fill", "fill-rule": "nonzero" }));
      g.append(sv("path", { d: pathOf(D.c), class: "ed-line", "data-line": "1" }));
      // handles
      D.c.forEach((ct, ci) => {
        const n = ct.length;
        ct.forEach((p, pi) => {
          if (p.on) return;
          const prev = ct[(pi - 1 + n) % n], next = ct[(pi + 1) % n];
          const anchor = prev.on ? prev : next.on ? next : null;
          if (anchor && !(pen && pen.ct === ct && pi === n - 1 && !next.on)) g.append(sv("line", { x1: sx(anchor.x), y1: sy(anchor.y), x2: sx(p.x), y2: sy(p.y), class: "ed-hline" }));
        });
      });
      D.c.forEach((ct, ci) => ct.forEach((p, pi) => {
        const k = `${ci}:${pi}`, s = sel.has(k), X = sx(p.x), Y = sy(p.y);
        const first = pi === ct.findIndex(q => q.on);
        let shape;
        if (!p.on) shape = sv("circle", { cx: X, cy: Y, r: 4, class: `ed-off${s ? " sel" : ""}` });
        else if (p.smooth) shape = sv("circle", { cx: X, cy: Y, r: 5.5, class: `ed-on${s ? " sel" : ""}${first ? " first" : ""}` });
        else shape = sv("rect", { x: X - 5, y: Y - 5, width: 10, height: 10, class: `ed-on${s ? " sel" : ""}${first ? " first" : ""}` });
        shape.dataset.pt = k; g.append(shape);
      }));
      if (pen && pen.ghostTo) { const last = pen.ct.filter(p => p.on).pop(); if (last) g.append(sv("line", { x1: sx(last.x), y1: sy(last.y), x2: pen.ghostTo[0], y2: pen.ghostTo[1], class: "ed-hline" })); }
      const tb = tool === "select" && !pen ? selBox() : null;
      if (tb) {
        const X0 = sx(tb.x0), X1 = sx(tb.x1), Y0 = sy(tb.y1), Y1 = sy(tb.y0);
        g.append(sv("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, class: "ed-tbox" }));
        for (const [hx, hy, k] of [[X0, Y0, "nw"], [X1, Y0, "ne"], [X0, Y1, "sw"], [X1, Y1, "se"], [(X0 + X1) / 2, Y0, "n"], [(X0 + X1) / 2, Y1, "s"], [X0, (Y0 + Y1) / 2, "w"], [X1, (Y0 + Y1) / 2, "e"]]) {
          const r = sv("rect", { x: hx - 4, y: hy - 4, width: 8, height: 8, class: "ed-th" }); r.dataset.th = k; r.style.cursor = `${k}-resize`; g.append(r);
        }
      }
      if (drag && drag.kind === "marquee") { const [a, b] = [drag.start, drag.now]; g.append(sv("rect", { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]), class: "ed-marquee" })); }
      svg.append(g);
      const b = box();
      fW.value = Math.round(D.a); fL.value = b ? Math.round(b.x0) : ""; fR.value = b ? Math.round(D.a - b.x1) : "";
      const pts = D.c.reduce((s2, ct) => s2 + ct.length, 0);
      status.textContent = `${D.c.length} contour${D.c.length === 1 ? "" : "s"} · ${pts} points${sel.size ? ` · ${sel.size} selected` : ""}`;
    }

    /* ---------- history ---------- */
    function commit() { const j = JSON.stringify(D); if (j !== hist[hist.length - 1]) { hist.push(j); if (hist.length > 200) hist.shift(); future = []; } draw(); o.onChange(clone(D)); }
    function live() { draw(); o.onChange(clone(D)); }
    function undo() { if (hist.length < 2) return; future.push(hist.pop()); D = JSON.parse(hist[hist.length - 1]); sel.clear(); live(); }
    function redo() { if (!future.length) return; const j = future.pop(); hist.push(j); D = JSON.parse(j); sel.clear(); live(); }

    /* ---------- hit testing ---------- */
    const ptAt = (X, Y) => { let best = null; D.c.forEach((ct, ci) => ct.forEach((p, pi) => { const d = hyp(sx(p.x) - X, sy(p.y) - Y); if (d < 9 && (!best || d < best.d || (p.on && !best.on && d < best.d + 3))) best = { ci, pi, d, on: p.on }; })); return best; };
    function segAt(X, Y) {
      // nearest point on the outline: returns contour, segment start index (on-curve), t and the curve type
      let best = null;
      D.c.forEach((ct, ci) => {
        const n = ct.length;
        ct.forEach((p, pi) => {
          if (!p.on) return;
          const q = ct[(pi + 1) % n];
          if (q.on) { for (let k = 1; k < 20; k++) { const t = k / 20, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t, d = hyp(sx(x) - X, sy(y) - Y); if (!best || d < best.d) best = { ci, pi, t, d, line: true }; } }
          else { const c2 = ct[(pi + 2) % n], e = ct[(pi + 3) % n]; for (let k = 1; k < 40; k++) { const t = k / 40, u = 1 - t, x = u * u * u * p.x + 3 * u * u * t * q.x + 3 * u * t * t * c2.x + t * t * t * e.x, y = u * u * u * p.y + 3 * u * u * t * q.y + 3 * u * t * t * c2.y + t * t * t * e.y, d = hyp(sx(x) - X, sy(y) - Y); if (!best || d < best.d) best = { ci, pi, t, d, line: false }; } }
        });
      });
      return best && best.d < 8 ? best : null;
    }
    function insertAt(s) {
      const ct = D.c[s.ci], n = ct.length, p = ct[s.pi], t = s.t;
      if (s.line) { const q = ct[(s.pi + 1) % n]; ct.splice(s.pi + 1, 0, { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, on: true, smooth: false }); return; }
      const i1 = (s.pi + 1) % n, i2 = (s.pi + 2) % n, i3 = (s.pi + 3) % n;
      const a = p, b = ct[i1], c = ct[i2], d = ct[i3], L = (u, v) => ({ x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t });
      const ab = L(a, b), bc = L(b, c), cd = L(c, d), abc = L(ab, bc), bcd = L(bc, cd), m = L(abc, bcd);
      b.x = ab.x; b.y = ab.y; c.x = cd.x; c.y = cd.y;
      // replace [b, c] with [ab, abc, m, bcd, cd]
      const idx = s.pi + 2 <= n - 1 ? s.pi + 2 : (s.pi + 2) % n;
      const insert = [{ x: abc.x, y: abc.y, on: false }, { x: m.x, y: m.y, on: true, smooth: true }, { x: bcd.x, y: bcd.y, on: false }];
      ct.splice(idx, 0, ...insert);
    }
    function deleteSelected() {
      const byC = new Map();
      for (const k of sel) { const [ci, pi] = k.split(":").map(Number); if (!byC.has(ci)) byC.set(ci, new Set()); byC.get(ci).add(pi); }
      for (const [ci, set] of byC) {
        const ct = D.c[ci], n = ct.length, drop = new Set();
        for (const pi of set) {
          const p = ct[pi];
          if (p.on) { drop.add(pi); if (!ct[(pi - 1 + n) % n].on) drop.add((pi - 1 + n) % n); if (!ct[(pi + 1) % n].on) drop.add((pi + 1) % n); }
          else { // remove both handles of that segment: it becomes a straight line
            drop.add(pi); const a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n];
            if (!a.on) drop.add((pi - 1 + n) % n); if (!b.on) drop.add((pi + 1) % n);
          }
        }
        D.c[ci] = ct.filter((_, i) => !drop.has(i));
        // a lone handle pair left over must stay in pairs
        D.c[ci] = normalise(D.c[ci]);
      }
      D.c = D.c.filter(ct => ct.filter(p => p.on).length >= 2);
      sel.clear(); commit();
    }
    function normalise(ct) {
      // keep off-curve points in pairs between on-curve points
      const out = []; const n = ct.length; const s = ct.findIndex(p => p.on); if (s < 0) return [];
      for (let i = 0; i < n; i++) {
        const p = ct[(s + i) % n]; if (!p.on) continue;
        out.push(p);
        const offs = []; let j = i + 1; while (j < n && !ct[(s + j) % n].on) { offs.push(ct[(s + j) % n]); j++; }
        if (offs.length >= 2) out.push(offs[0], offs[offs.length - 1]);
      }
      return out;
    }

    /* ---------- pointer ---------- */
    let drag = null, spaceDown = false;
    const pos = e => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const snapY = y => { if (drag && drag.noSnap) return y; for (const z of [0, M.xh, M.cap, M.asc, M.desc]) if (Math.abs(y - z) * view.scale < 7) return z; return y; };
    svg.addEventListener("pointerdown", e => {
      svg.setPointerCapture(e.pointerId);
      const [X, Y] = pos(e);
      if (spaceDown || e.button === 1) { drag = { kind: "pan", last: [X, Y] }; return; }
      if (tool === "pen") { penDown(X, Y); return; }
      const sb = e.target.dataset && e.target.dataset.sb, th = e.target.dataset && e.target.dataset.th;
      if (th) { const b = selBox(); if (b) { const pts = selPoints(); drag = { kind: "scale", th, b, pts: new Map(pts.map(p => [p, [p.x, p.y]])) }; return; } }
      const hit = ptAt(X, Y);
      if (hit) {
        const k = `${hit.ci}:${hit.pi}`;
        if (e.shiftKey) { sel.has(k) ? sel.delete(k) : sel.add(k); }
        else if (!sel.has(k)) { sel.clear(); sel.add(k); }
        const moving = new Map();
        for (const kk of sel) {
          const [ci, pi] = kk.split(":").map(Number), ct = D.c[ci], p = ct[pi]; moving.set(p, [p.x, p.y]);
          if (p.on) { const n = ct.length, a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n]; if (!a.on && !moving.has(a)) moving.set(a, [a.x, a.y]); if (!b.on && !moving.has(b)) moving.set(b, [b.x, b.y]); }
        }
        drag = { kind: "points", start: [X, Y], moving, hit, noSnap: e.altKey };
        draw(); return;
      }
      const seg = segAt(X, Y);
      if (seg) {
        if (!e.shiftKey) sel.clear();
        D.c[seg.ci].forEach((_, pi) => sel.add(`${seg.ci}:${pi}`));
        const moving = new Map(); for (const p of selPoints()) moving.set(p, [p.x, p.y]);
        const first = D.c[seg.ci].findIndex(p => p.on);
        drag = { kind: "points", start: [X, Y], moving, hit: { ci: seg.ci, pi: first }, noSnap: true, whole: true };
        draw(); return;
      }
      if (sb) { drag = { kind: "sb", side: sb, start: [X, Y], a: D.a, pts: D.c.map(ct => ct.map(p => p.x)) }; return; }
      if (!e.shiftKey) sel.clear();
      drag = { kind: "marquee", start: [X, Y], now: [X, Y] }; draw();
    });
    svg.addEventListener("pointermove", e => {
      const [X, Y] = pos(e);
      if (tool === "pen" && pen && !drag) { pen.ghostTo = [X, Y]; draw(); }
      if (!drag) return;
      if (drag.kind === "pan") { view.ox += X - drag.last[0]; view.oy += Y - drag.last[1]; drag.last = [X, Y]; draw(); return; }
      if (drag.kind === "pen") { penDrag(X, Y); return; }
      if (drag.kind === "marquee") { drag.now = [X, Y]; draw(); return; }
      if (drag.kind === "sb") {
        const dx = (X - drag.start[0]) / view.scale;
        if (drag.side === "r") D.a = Math.max(0, Math.round(drag.a + dx));
        else { const d = Math.round(dx); D.c.forEach((ct, ci) => ct.forEach((p, pi) => { p.x = drag.pts[ci][pi] - d; })); D.a = Math.max(0, drag.a - d); }
        live(); return;
      }
      if (drag.kind === "scale") {
        const b = drag.b, t = drag.th, x = fx(X), y = fy(Y), alt = e.altKey;
        const cx = alt ? (b.x0 + b.x1) / 2 : t.includes("w") ? b.x1 : b.x0, cy = alt ? (b.y0 + b.y1) / 2 : t.includes("n") ? b.y0 : b.y1;
        const ex = t.includes("w") ? b.x0 : b.x1, ey = t.includes("n") ? b.y1 : b.y0;
        let kx = /[ew]/.test(t) && Math.abs(ex - cx) > 0.5 ? (x - cx) / (ex - cx) : 1, ky = /[ns]/.test(t) && Math.abs(ey - cy) > 0.5 ? (y - cy) / (ey - cy) : 1;
        if (e.shiftKey) { if (t.length === 2) { const k = Math.abs(kx) > Math.abs(ky) ? kx : ky; kx = ky = k; } else if (/[ew]/.test(t)) ky = Math.abs(kx); else kx = Math.abs(ky); }
        for (const [p, [x0, y0]] of drag.pts) { p.x = Math.round(cx + (x0 - cx) * kx); p.y = Math.round(cy + (y0 - cy) * ky); }
        live(); return;
      }
      if (drag.kind === "points") {
        let dx = (X - drag.start[0]) / view.scale, dy = -(Y - drag.start[1]) / view.scale;
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        const hp = D.c[drag.hit.ci][drag.hit.pi], h0 = drag.moving.get(hp);
        if (hp.on && drag.moving.size <= 3) { const ny = snapY(h0[1] + dy); dy = ny - h0[1]; }
        for (const [p, [x0, y0]] of drag.moving) { p.x = Math.round(x0 + dx); p.y = Math.round(y0 + dy); }
        // a handle on a smooth point keeps its opposite handle in line
        if (!hp.on && drag.moving.size === 1) {
          const ct = D.c[drag.hit.ci], n = ct.length, pi = drag.hit.pi;
          for (const [ai, oi] of [[(pi - 1 + n) % n, (pi - 2 + n) % n], [(pi + 1) % n, (pi + 2) % n]]) {
            const a = ct[ai], other = ct[oi];
            if (a.on && a.smooth && other && !other.on) { const len = hyp(other.x - a.x, other.y - a.y), [ux, uy] = [a.x - hp.x, a.y - hp.y], l = hyp(ux, uy) || 1; other.x = Math.round(a.x + ux / l * len); other.y = Math.round(a.y + uy / l * len); }
          }
        }
        live();
      }
    });
    svg.addEventListener("pointerup", () => {
      if (!drag) return;
      if (drag.kind === "marquee") {
        const [a, b] = [drag.start, drag.now], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
        if (x1 - x0 > 3 || y1 - y0 > 3) D.c.forEach((ct, ci) => ct.forEach((p, pi) => { const X = sx(p.x), Y = sy(p.y); if (X >= x0 && X <= x1 && Y >= y0 && Y <= y1) sel.add(`${ci}:${pi}`); }));
        drag = null; draw(); return;
      }
      const k = drag.kind; drag = null;
      if (k === "points" || k === "sb" || k === "pen" || k === "scale") commit(); else draw();
    });
    svg.addEventListener("dblclick", e => {
      if (tool !== "select") return;
      const [X, Y] = pos(e), hit = ptAt(X, Y);
      if (hit) { const p = D.c[hit.ci][hit.pi]; if (p.on) { p.smooth = !p.smooth; if (p.smooth) alignHandles(hit.ci, hit.pi); commit(); } return; }
      const s = segAt(X, Y); if (s) { insertAt(s); sel.clear(); commit(); }
    });
    function alignHandles(ci, pi) {
      const ct = D.c[ci], n = ct.length, p = ct[pi], a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n];
      if (a.on || b.on) return;
      const ux = b.x - a.x, uy = b.y - a.y, l = hyp(ux, uy) || 1, la = hyp(a.x - p.x, a.y - p.y), lb = hyp(b.x - p.x, b.y - p.y);
      a.x = Math.round(p.x - ux / l * la); a.y = Math.round(p.y - uy / l * la); b.x = Math.round(p.x + ux / l * lb); b.y = Math.round(p.y + uy / l * lb);
    }
    svg.addEventListener("wheel", e => {
      e.preventDefault();
      const [X, Y] = pos(e), f = Math.exp(-e.deltaY * 0.0015), x = fx(X), y = fy(Y);
      view.scale = Math.max(0.02, Math.min(20, view.scale * f)); view.ox = X - x * view.scale; view.oy = Y + y * view.scale; draw();
    }, { passive: false });

    /* ---------- pen ---------- */
    function penDown(X, Y) {
      const x = Math.round(fx(X)), y = Math.round(snapY(fy(Y)));
      if (pen && pen.ct.length) {
        const first = pen.ct[0];
        if (hyp(sx(first.x) - X, sy(first.y) - Y) < 10 && pen.ct.filter(p => p.on).length >= 2) { closePen(); return; }
      }
      if (!pen) { pen = { ct: [] }; D.c.push(pen.ct); }
      const ons = pen.ct.filter(p => p.on), last = ons[ons.length - 1];
      const p = { x, y, on: true, smooth: false };
      if (last && (last._out)) { pen.ct.push({ x: last._out[0], y: last._out[1], on: false }, { x: Math.round(last.x + (x - last.x) * 2 / 3), y: Math.round(last.y + (y - last.y) * 2 / 3), on: false, _pendingIn: true }); }
      pen.ct.push(p);
      drag = { kind: "pen", point: p, start: [X, Y] };
      draw();
    }
    function penDrag(X, Y) {
      const p = drag.point, hx = Math.round(fx(X)), hy = Math.round(fy(Y));
      if (hyp(X - drag.start[0], Y - drag.start[1]) < 3) return;
      p.smooth = true; p._out = [hx, hy];
      const ct = pen.ct, i = ct.indexOf(p), inPt = [2 * p.x - hx, 2 * p.y - hy];
      const prev = ct[i - 1];
      if (prev && !prev.on) { prev.x = inPt[0]; prev.y = inPt[1]; delete prev._pendingIn; }
      else if (ct.filter(q => q.on).length > 1) { const prevOn = ct[i - 1]; ct.splice(i, 0, { x: Math.round(prevOn.x + (p.x - prevOn.x) / 3), y: Math.round(prevOn.y + (p.y - prevOn.y) / 3), on: false }, { x: inPt[0], y: inPt[1], on: false }); }
      p._in = inPt;
      live();
    }
    function closePen() {
      const ct = pen.ct, first = ct[0], last = ct[ct.length - 1];
      if (last._out || first._in) ct.push({ x: (last._out || [last.x, last.y])[0], y: (last._out || [last.x, last.y])[1], on: false }, { x: (first._in || [first.x, first.y])[0], y: (first._in || [first.x, first.y])[1], on: false });
      finishPen(true);
    }
    function finishPen(closed) {
      if (!pen) return;
      const ct = pen.ct;
      for (const p of ct) { delete p._out; delete p._in; delete p._pendingIn; }
      if (ct.filter(p => p.on).length < 2) D.c = D.c.filter(c => c !== ct);
      else { const i = D.c.indexOf(ct); D.c[i] = normalise(ct); }
      pen = null; if (closed !== undefined || true) commit();
    }

    /* ---------- keys ---------- */
    function onKey(e) {
      if (e.target.matches("input, select, textarea")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === " ") { spaceDown = true; svg.style.cursor = "grab"; e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); sel.clear(); D.c.forEach((ct, ci) => ct.forEach((_, pi) => sel.add(`${ci}:${pi}`))); draw(); return; }
      if (e.key === "Escape") { if (pen) finishPen(); else if (sel.size) { sel.clear(); draw(); } else close(); return; }
      if (e.key === "v" || e.key === "V") setTool("select");
      if (e.key === "p" || e.key === "P") setTool("pen");
      if ((e.key === "Backspace" || e.key === "Delete") && sel.size) { e.preventDefault(); deleteSelected(); return; }
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (arrows[e.key] && sel.size) {
        e.preventDefault(); const m = e.shiftKey ? 10 : 1, [dx, dy] = arrows[e.key];
        const moved = new Set();
        for (const k of sel) { const [ci, pi] = k.split(":").map(Number), ct = D.c[ci], p = ct[pi], n = ct.length; const group = [p]; if (p.on) { const a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n]; if (!a.on) group.push(a); if (!b.on) group.push(b); } for (const q of group) if (!moved.has(q)) { q.x += dx * m; q.y += dy * m; moved.add(q); } }
        commit();
      }
    }
    function onKeyUp(e) { if (e.key === " ") { spaceDown = false; svg.style.cursor = tool === "pen" ? "crosshair" : "default"; } }
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKeyUp);
    const ro = new ResizeObserver(() => { view = null; draw(); }); ro.observe(svg);

    function close() { finishPen(); document.removeEventListener("keydown", onKey); document.removeEventListener("keyup", onKeyUp); ro.disconnect(); wrap.remove(); o.onClose && o.onClose(); }
    requestAnimationFrame(() => { fit(); draw(); });
    return { close, previewEl: preview, setGhost(g) { o.ghost = g; draw(); } };
  }
  root.TLEditor = { open };
})(typeof self !== "undefined" ? self : this);
