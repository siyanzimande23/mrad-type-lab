/* MRAD Type Lab engine: every design operation on the outlines, in one place.
   It runs live in the browser while you drag, and the very same code produces the outlines that get exported,
   so the preview is the font. Works in the browser (window.TLEngine) and in Node (require) for tests.

   Glyph model: simple { a: advance, c: [contour, ...] } where a contour is [[x, y, onCurve], ...] (TrueType quadratics)
                composite { a, k: [[glyphName, dx, dy], ...] }
   All design amounts arrive per 1000 em and are scaled to the font's units-per-em. */
(function (root) {
  "use strict";
  const PI = Math.PI, hypot = Math.hypot;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- loading ---------- */
  function fromJSON(j) {
    const glyphs = new Map();
    for (const [name, g] of Object.entries(j.glyphs)) glyphs.set(name, unpack(g));
    const cmap = new Map(Object.entries(j.cmap).map(([k, v]) => [+k, v]));
    return { upm: j.upm, k: j.upm / 1000, glyphs, cmap, cls: j.cls || {}, kern: j.kern || {}, metrics: j.metrics, axes: j.axes || [], avar: j.avar || {}, raw: j };
  }
  function unpack(g) {
    if (g.k) return { a: g.a, k: g.k.map(c => [c[0], c[1], c[2]]), v: g.v };
    const c = [];
    let s = 0;
    for (const e of g.e) {
      const ct = [];
      for (let i = s; i <= e; i++) ct.push([g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]]);
      c.push(ct); s = e + 1;
    }
    return { a: g.a, c, v: g.v };
  }
  function pack(g) {
    if (g.k) return { a: Math.round(g.a), k: g.k.map(c => [c[0], Math.round(c[1]), Math.round(c[2])]) };
    const p = [], e = [];
    for (const ct of g.c) { for (const q of ct) p.push(Math.round(q[0]), Math.round(q[1]), q[2] ? 1 : 0); e.push(p.length / 3 - 1); }
    return { a: Math.round(g.a), p, e };
  }

  /* ---------- live axis interpolation (OpenType variation model) ---------- */
  function normLoc(font, loc) {
    const n = {};
    for (const ax of font.axes) {
      let v = loc[ax.tag] != null ? +loc[ax.tag] : ax.def;
      v = clamp(v, ax.min, ax.max);
      let t = v < ax.def ? (ax.def === ax.min ? 0 : (v - ax.def) / (ax.def - ax.min)) : (ax.max === ax.def ? 0 : (v - ax.def) / (ax.max - ax.def));
      const seg = font.avar[ax.tag];
      if (seg) {
        for (let i = 1; i < seg.length; i++) {
          if (t <= seg[i][0]) { const [a0, b0] = seg[i - 1], [a1, b1] = seg[i]; t = a1 === a0 ? b1 : b0 + (t - a0) * (b1 - b0) / (a1 - a0); break; }
        }
      }
      n[ax.tag] = t;
    }
    return n;
  }
  function scalar(region, n) {
    // same rules as fontTools' supportScalar
    let s = 1;
    for (const [tag, lo, pk, up] of region) {
      if (pk === 0 || lo > pk || pk > up || (lo < 0 && up > 0)) continue;
      const v = n[tag] || 0;
      if (v === pk) continue;
      if (v <= lo || up <= v) return 0;
      s *= v < pk ? (v - lo) / (pk - lo) : (v - up) / (pk - up);
    }
    return s;
  }
  /* Outlines at any axis setting, straight from the variable model. Fast enough to run on every slider move. */
  function atLocation(font, loc) {
    const n = normLoc(font, loc);
    const out = new Map();
    for (const [name, g] of font.glyphs) {
      if (!g.v) { out.set(name, g); continue; }
      const sc = g.v.map(d => scalar(d.r, n));
      const cnt = g.k ? g.k.length : g.c.reduce((s, c) => s + c.length, 0);
      const D = new Float64Array((cnt + 4) * 2);
      g.v.forEach((d, i) => { const f = sc[i]; if (!f) return; for (let j = 0; j < D.length; j++) D[j] += d.d[j] * f; });
      const o0 = D[cnt * 2], adv = g.a + D[(cnt + 1) * 2] - o0;
      if (g.k) out.set(name, { a: adv, k: g.k.map((c, i) => [c[0], c[1] + D[i * 2] - o0, c[2] + D[i * 2 + 1]]) });
      else {
        let i = 0;
        out.set(name, { a: adv, c: g.c.map(ct => ct.map(q => { const r = [q[0] + D[i * 2] - o0, q[1] + D[i * 2 + 1], q[2]]; i++; return r; })) });
      }
    }
    return { ...font, glyphs: out };
  }

  /* ---------- geometry helpers ---------- */
  const isSimple = g => g && g.c;
  function bbox(contours) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ct of contours) for (const q of ct) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    return x0 === Infinity ? null : { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  /* Quadratic contour to a polyline (implied on-curve points included). */
  function flatten(ct, steps = 6) {
    const n = ct.length, out = [];
    if (n < 2) return ct.map(q => [q[0], q[1]]);
    let start = ct.findIndex(q => q[2]);
    let pts = ct;
    if (start < 0) { // all off-curve: start at an implied point
      const m = [(ct[0][0] + ct[n - 1][0]) / 2, (ct[0][1] + ct[n - 1][1]) / 2, 1];
      pts = [m, ...ct]; start = 0;
    }
    const N = pts.length, P = i => pts[(start + i) % N];
    let cur = P(0); out.push([cur[0], cur[1]]);
    let i = 1;
    while (i <= N) {
      const q = P(i);
      if (q[2]) { out.push([q[0], q[1]]); cur = q; i++; continue; }
      const nx = P(i + 1);
      const end = nx[2] ? nx : [(q[0] + nx[0]) / 2, (q[1] + nx[1]) / 2, 1];
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t;
        out.push([u * u * cur[0] + 2 * u * t * q[0] + t * t * end[0], u * u * cur[1] + 2 * u * t * q[1] + t * t * end[1]]);
      }
      cur = end; i += nx[2] ? 2 : 1;
    }
    return out;
  }
  function area(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  /* +1 when outer contours run counter-clockwise (filled area on the left), -1 for TrueType's usual clockwise outers. */
  function inkSide(contours) {
    let best = 0;
    for (const ct of contours) { const a = area(flatten(ct, 2)); if (Math.abs(a) > Math.abs(best)) best = a; }
    return best > 0 ? 1 : -1;
  }
  /* Where a vertical (axis 'x') or horizontal (axis 'y') line passes through ink: sorted [from, to] intervals. */
  function scan(polys, axis, v) {
    const hits = [];
    const A = axis === "x" ? 0 : 1, B = 1 - A;
    for (const poly of polys) {
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        if ((p[A] <= v && q[A] > v) || (q[A] <= v && p[A] > v)) {
          const t = (v - p[A]) / (q[A] - p[A]);
          hits.push([p[B] + t * (q[B] - p[B]), q[A] > p[A] ? 1 : -1]);
        }
      }
    }
    hits.sort((a, b) => a[0] - b[0]);
    const out = [];
    let w = 0, from = 0;
    for (const [pos, d] of hits) {
      const was = w; w += d;
      if (was === 0 && w !== 0) from = pos;
      else if (was !== 0 && w === 0) out.push([from, pos]);
    }
    return out;
  }
  const polysOf = g => g.c.map(ct => flatten(ct, 5));
  function hasDiagonal(g, zoneH) {
    for (const ct of g.c) for (let i = 0; i < ct.length; i++) {
      const p = ct[i], q = ct[(i + 1) % ct.length];
      if (!p[2] || !q[2]) continue;
      const dx = Math.abs(q[0] - p[0]), dy = Math.abs(q[1] - p[1]), l = hypot(dx, dy);
      if (l > 0.25 * zoneH && dx > 0.2 * l && dy > 0.2 * l) return true;
    }
    return false;
  }
  /* Piecewise shift that stretches the gaps (counters) and keeps strokes rigid, so stroke thickness survives. */
  function zoneShift(rigid, a, b, d) {
    const R = rigid.map(([p, q]) => [Math.max(a, p), Math.min(b, q)]).filter(([p, q]) => q > p).sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const r of R) { if (merged.length && r[0] <= merged[merged.length - 1][1]) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]); else merged.push(r.slice()); }
    const rigidLen = merged.reduce((s, [p, q]) => s + q - p, 0);
    let G = (b - a) - rigidLen;
    let knots;
    if (G < 0.15 * (b - a)) { knots = [[a, 0], [b, d]]; }
    else {
      knots = [[a, 0]]; let cur = a, sh = 0;
      for (const [p, q] of merged) { sh += d * (p - cur) / G; knots.push([p, sh]); knots.push([q, sh]); cur = q; }
      knots.push([b, d]);
    }
    return y => {
      if (y <= knots[0][0]) return knots[0][1];
      for (let i = 1; i < knots.length; i++) if (y <= knots[i][0]) { const [y0, s0] = knots[i - 1], [y1, s1] = knots[i]; return y1 === y0 ? s1 : s0 + (y - y0) * (s1 - s0) / (y1 - y0); }
      return knots[knots.length - 1][1];
    };
  }
  /* Best scan line for a zone: the one that crosses the most open counter space. */
  function bestScan(polys, box, axis, a, b, fracs) {
    let best = null;
    for (const f of fracs) {
      const v = axis === "x" ? box.x0 + box.w * f : box.y0 + box.h * f;
      const iv = scan(polys, axis, v);
      const rig = iv.map(([p, q]) => [Math.max(a, p), Math.min(b, q)]).filter(([p, q]) => q > p);
      const gap = (b - a) - rig.reduce((s, [p, q]) => s + q - p, 0);
      const score = gap - Math.abs(f - 0.5) * 0.02 * (b - a);
      if (!best || score > best.score) best = { score, iv, v };
    }
    return best;
  }
  const mapPts = (g, fn) => { g.c = g.c.map(ct => ct.map(q => { const r = fn(q[0], q[1], q); return [r[0], r[1], q[2]]; })); };
  const cloneG = g => g.c ? { a: g.a, c: g.c.map(ct => ct.map(q => q.slice())) } : { a: g.a, k: g.k.map(c => c.slice()) };
  const unit = (x, y) => { const l = hypot(x, y) || 1; return [x / l, y / l]; };

  /* Shared measurements of a skeleton: stems, counters, zones. */
  function measure(font) {
    if (font._m) return font._m;
    const M = font.metrics, g = ch => { const n = font.cmap.get(ch.codePointAt(0)); const x = n && font.glyphs.get(n); return isSimple(x) && x.c.length ? x : null; };
    const k = font.k;
    const hscan = (ch, y) => { const x = g(ch); return x ? scan(polysOf(x), "y", y) : []; };
    const vscan = (ch) => { const x = g(ch); if (!x) return []; const b = bbox(x.c); return scan(polysOf(x), "x", b.x0 + b.w / 2); };
    const l = hscan("l", M.xh * 0.5)[0] || hscan("I", M.cap * 0.5)[0];
    const stem = l ? l[1] - l[0] : 90 * k;
    const H = vscan("H"); const hstem = H.length ? H[0][1] - H[0][0] : stem * 0.8;
    const n = hscan("n", M.xh * 0.45); const nCounter = n.length >= 2 ? n[1][0] - n[0][1] : 250 * k;
    const o = vscan("o"); const oCounterH = o.length >= 2 ? o[1][0] - o[0][1] : M.xh * 0.6;
    const Hh = hscan("H", M.cap * 0.25); const HCounter = Hh.length >= 2 ? Hh[1][0] - Hh[0][1] : 400 * k;
    font._m = { stem, hstem, nCounter, oCounterH, HCounter, ...M };
    return font._m;
  }

  /* ---------- 1. Proportions: zone heights, keeping strokes rigid ---------- */
  function proportions(G, cls, P, M, k) {
    const d = key => (+P[key] || 0) * k;
    const z = [];
    if (cls === "l") {
      if (d("xh")) z.push([0, M.xh, d("xh"), 0]);
      if (d("asc")) z.push([M.xh, M.asc, d("asc"), 0]);
      if (d("desc")) z.push([M.desc, 0, d("desc"), -d("desc")]);
    } else if (cls === "u" && d("cap")) z.push([0, M.cap, d("cap"), 0]);
    else if (cls === "f" && d("fig")) z.push([0, M.fig, d("fig"), 0]);
    if (!z.length) return;
    const polys = polysOf(G), box = bbox(G.c);
    const fns = z.map(([a, b, dd, base]) => {
      const diag = hasDiagonal(G, b - a);
      const rigid = diag ? [] : (bestScan(polys, box, "x", a, b, [0.25, 0.5, 0.75]) || { iv: [] }).iv;
      const f = zoneShift(rigid, a, b, dd);
      return y => base + f(y);
    });
    mapPts(G, (x, y) => [x, y + fns.reduce((s, f) => s + f(y), 0)]);
  }

  /* ---------- 2. Width: counters widen or narrow, stems keep their thickness ---------- */
  function width(G, cls, dRaw, M) {
    const zh = cls === "l" ? M.xh : cls === "u" ? M.cap : cls === "f" ? M.fig : 0;
    if (!zh || !dRaw) return 0;
    const box = bbox(G.c); if (!box || box.w < 1) return 0;
    const polys = polysOf(G);
    let best = null;
    for (const f of [0.3, 0.5, 0.7]) {
      const iv = scan(polys, "y", zh * f);
      let C = 0; for (let i = 1; i < iv.length; i++) C += iv[i][0] - iv[i - 1][1];
      if (!best || C > best.C + 1) best = { iv, C };
    }
    const x0 = box.x0, x1 = box.x1;
    if (hasDiagonal(G, zh)) {
      const d = Math.max(dRaw, -0.5 * box.w), s = (box.w + d) / box.w;
      mapPts(G, (x, y) => [x0 + (x - x0) * s, y]);
      return d;
    }
    if (best.C > 0.1 * box.w && best.iv.length >= 2) {
      const d = Math.max(dRaw, -0.85 * best.C);
      const f = zoneShift(best.iv, x0, x1, d);
      mapPts(G, (x, y) => [x + f(x), y]);
      return d;
    }
    // no counters (l, i, r, t, f, punctuation): stretch only what reaches beyond the stem, by half as much
    const iv = scan(polys, "y", zh * 0.4);
    if (!iv.length) return 0;
    const stem = iv.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    const L = stem[0] - x0, R = x1 - stem[1];
    const dl = L > M.stem * 0.3 ? Math.max(dRaw / 4, -0.6 * L) : 0, dr = R > M.stem * 0.3 ? Math.max(dRaw / 4, -0.6 * R) : 0;
    if (!dl && !dr) return 0;
    mapPts(G, (x, y) => {
      if (x < stem[0]) return [stem[0] - (stem[0] - x) * (L + dl) / L + dl, y];
      if (x > stem[1]) return [stem[1] + dl + (x - stem[1]) * (R + dr) / R, y];
      return [x + dl, y];
    });
    return dl + dr;
  }

  /* ---------- 3. Crossbars and waists ---------- */
  function slideStraight(before, G) {
    // keep moved corners on the straight diagonal edges they sat on (A's legs)
    G.c.forEach((ct, ci) => {
      const b = before[ci], n = ct.length;
      for (let i = 0; i < n; i++) {
        const p0 = b[i], p1 = ct[i];
        if (!p0[2] || Math.abs(p1[1] - p0[1]) < 0.5) continue;
        let best = null;
        for (const j of [(i + n - 1) % n, (i + 1) % n]) {
          const q0 = b[j], q1 = ct[j];
          if (!q0[2]) continue;
          const dx = p0[0] - q0[0], dy = p0[1] - q0[1];
          if (Math.abs(dy) < 1 || Math.abs(dx) < 1) continue;
          if (Math.abs(q1[1] - q0[1]) > 0.5) continue;
          const l = hypot(dx, dy);
          if (!best || l > best.l) best = { l, x: q1[0] + (p1[1] - q1[1]) * dx / dy };
        }
        if (best) ct[i] = [best.x, p1[1], p1[2]];
      }
    });
  }
  function moveBar(G, d, tilt, which) {
    const box = bbox(G.c), polys = polysOf(G), cx = box.x0 + box.w / 2;
    const iv = scan(polys, "x", cx);
    if (!iv.length) return false;
    const ti = iv.length >= 2 ? iv.length - 2 : 0;
    const [lo, hi] = iv[ti];
    const yb = ti > 0 ? iv[ti - 1][1] : box.y0, ya = ti < iv.length - 1 ? iv[ti + 1][0] : box.y1;
    const g1 = lo - yb, g2 = ya - hi;
    if (g1 < 2 || g2 < 2) return false;
    const t = Math.tan(tilt * PI / 180);
    const before = G.c.map(ct => ct.map(q => q.slice()));
    mapPts(G, (x, y) => {
      const dy = clamp(d + t * (x - cx), -0.8 * g1, 0.8 * g2);
      if (y <= yb || y >= ya) return [x, y];
      if (y >= lo && y <= hi) return [x, y + dy];
      if (y < lo) return [x, y + dy * (y - yb) / (lo - yb)];
      return [x, y + dy * (ya - y) / (ya - hi)];
    });
    slideStraight(before, G);
    return true;
  }
  function moveArms(G, d, tilt, M) {
    // t and f: the bar is the part that reaches out either side of the stem near the x-height
    const polys = polysOf(G), iv = scan(polys, "y", M.xh * 0.35);
    if (!iv.length) return false;
    const [s0, s1] = iv.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    const pts = []; G.c.forEach(ct => ct.forEach(q => { if (q[1] > M.xh * 0.6 && q[1] < M.xh * 1.15 && (q[0] < s0 - 2 || q[0] > s1 + 2)) pts.push(q); }));
    if (!pts.length) return false;
    const lo = Math.min(...pts.map(q => q[1])), hi = Math.max(...pts.map(q => q[1]));
    const cx = (s0 + s1) / 2, t = Math.tan(tilt * PI / 180), lim = 0.18 * M.xh;
    mapPts(G, (x, y) => (y >= lo - 1 && y <= hi + 1 && y > M.xh * 0.55) ? [x, y + clamp(d + t * (x - cx), -lim, lim)] : [x, y]);
    return true;
  }

  /* ---------- terminals: stroke ends, found as two convex corners close together ---------- */
  function terminals(G, M, zones) {
    const side = inkSide(G.c), out = [];
    G.c.forEach((ct, ci) => {
      const n = ct.length; if (n < 4) return;
      const corners = [];
      for (let i = 0; i < n; i++) {
        const q = ct[i]; if (!q[2]) continue;
        const a = ct[(i + n - 1) % n], b = ct[(i + 1) % n];
        const [ix, iy] = unit(q[0] - a[0], q[1] - a[1]), [ox, oy] = unit(b[0] - q[0], b[1] - q[1]);
        const dot = ix * ox + iy * oy, cross = ix * oy - iy * ox;
        if (dot < 0.5 && cross * side > 0) corners.push(i);
      }
      for (let j = 0; j < corners.length; j++) {
        const i1 = corners[j], i2 = corners[(j + 1) % corners.length];
        if (i1 === i2) continue;
        const steps = (i2 - i1 + n) % n;
        if (steps > 3) continue;
        const p = ct[i1], q = ct[i2], len = hypot(q[0] - p[0], q[1] - p[1]);
        if (len < M.stem * 0.35 || len > M.stem * 2.4) continue;
        const pb = ct[(i1 + n - 1) % n], qa = ct[(i2 + 1) % n];
        if (pb[2] && qa[2]) continue; // a stroke end comes off a curve; straight bar ends (t, f, G) are not terminals
        const my = (p[1] + q[1]) / 2;
        if (zones.some(zl => Math.abs(my - zl) < 0.07 * M.cap)) continue; // stems' tops and feet stay put
        out.push({ ci, i1, i2, steps, m: [(p[0] + q[0]) / 2, my] });
      }
    });
    return out;
  }
  function arcDist(ct) { const d = [0]; for (let i = 1; i < ct.length; i++) d.push(d[i - 1] + hypot(ct[i][0] - ct[i - 1][0], ct[i][1] - ct[i - 1][1])); const per = d[d.length - 1] + hypot(ct[0][0] - ct[ct.length - 1][0], ct[0][1] - ct[ct.length - 1][1]); return { d, per }; }
  const rot = (x, y, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };

  /* ---------- 4. Aperture: open or close c, e, s, a by swinging their stroke ends ---------- */
  function aperture(G, deg, M, zones) {
    const T = terminals(G, M, zones);
    if (!T.length) return 0;
    const box = bbox(G.c), cx = box.x0 + box.w / 2, cy = box.y0 + box.h / 2, a = deg * PI / 180;
    const src = G.c.map(ct => ct.map(q => q.slice()));
    for (const t of T) {
      const ct = src[t.ci], n = ct.length, { d, per } = arcDist(ct), L = 0.3 * per;
      const dist = i => { const a1 = Math.abs(d[i] - d[t.i1]), a2 = Math.abs(d[i] - d[t.i2]); return Math.min(a1, per - a1, a2, per - a2); };
      const inside = (i) => { const s = (i - t.i1 + n) % n; return s <= t.steps; };
      // open = swing away from the rest of the letter
      const near = (ang) => { const [x, y] = rot(t.m[0], t.m[1], cx, cy, ang); let best = Infinity; src.forEach((c2, ci) => c2.forEach((q, i) => { if (ci === t.ci && (dist(i) < L)) return; const dd = hypot(q[0] - x, q[1] - y); if (dd < best) best = dd; })); return best; };
      const sign = near(0.06) >= near(-0.06) ? 1 : -1;
      G.c[t.ci] = G.c[t.ci].map((q, i) => {
        const dd = inside(i) ? 0 : dist(i);
        if (dd >= L) return q;
        const w = 0.5 * (1 + Math.cos(PI * dd / L));
        const [x, y] = rot(q[0], q[1], cx, cy, sign * a * w);
        return [x, y, q[2]];
      });
    }
    return T.length;
  }

  /* ---------- 5. Round to square: curves hug their corners, or relax toward the chord ---------- */
  function squareness(G, s) {
    G.c = G.c.map(ct => {
      const n = ct.length; if (n < 3 || !ct.some(q => q[2])) return ct;
      const start = ct.findIndex(q => q[2]);
      const pts = []; for (let i = 0; i < n; i++) pts.push(ct[(start + i) % n].slice());
      const out = [];
      let i = 0;
      while (i < n) {
        const a = pts[i]; out.push(a);
        let j = i + 1; const offs = [];
        while (j < n + 1 && !pts[j % n][2]) { offs.push(pts[j % n]); j++; }
        if (!offs.length) { i++; continue; }
        const b = pts[j % n];
        let ctrl = offs;
        if (offs.length === 1) { const q = offs[0]; ctrl = [[(a[0] + q[0]) / 2, (a[1] + q[1]) / 2, 0], [(q[0] + b[0]) / 2, (q[1] + b[1]) / 2, 0]]; }
        const t1 = [ctrl[0][0] - a[0], ctrl[0][1] - a[1]], t2 = [ctrl[ctrl.length - 1][0] - b[0], ctrl[ctrl.length - 1][1] - b[1]];
        const det = t1[0] * (-t2[1]) - t1[1] * (-t2[0]);
        let C = null;
        if (Math.abs(det) > 1e-6) {
          const rx = b[0] - a[0], ry = b[1] - a[1];
          const u = (rx * (-t2[1]) - ry * (-t2[0])) / det, v = (t1[0] * ry - t1[1] * rx) / det;
          const c1 = unit(t1[0], t1[1]), c2 = unit(t2[0], t2[1]);
          const ang = Math.abs(c1[0] * c2[0] + c1[1] * c2[1]);
          if (u > 0.2 && v > 0.2 && ang < 0.75) C = [a[0] + t1[0] * u, a[1] + t1[1] * u];
        }
        if (C) {
          const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
          ctrl = ctrl.map(q => {
            if (s > 0) return [q[0] + (C[0] - q[0]) * s, q[1] + (C[1] - q[1]) * s, 0];
            // toward the chord: softer, more open curves
            const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1, tt = ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / L2;
            const px = a[0] + ex * tt, py = a[1] + ey * tt;
            return [q[0] + (px - q[0]) * -s * 0.6, q[1] + (py - q[1]) * -s * 0.6, 0];
          });
        }
        out.push(...ctrl);
        i = j;
      }
      return out;
    });
  }

  /* ---------- 6. Weight and contrast, with an angled pen ---------- */
  function weight(G, vx, vy, stressDeg) {
    if (!vx && !vy) return 0;
    const side = inkSide(G.c), th = stressDeg * PI / 180, c = Math.cos(th), s = Math.sin(th);
    const box0 = bbox(G.c);
    G.c = G.c.map(ct => {
      const m = ct.length; if (m < 3) return ct;
      return ct.map((p, i) => {
        const a = ct[(i + m - 1) % m], b = ct[(i + 1) % m];
        const d1 = [p[0] - a[0], p[1] - a[1]], d2 = [b[0] - p[0], b[1] - p[1]];
        const l1 = hypot(...d1) || 1, l2 = hypot(...d2) || 1;
        const n1 = [d1[1] / l1, -d1[0] / l1], n2 = [d2[1] / l2, -d2[0] / l2];
        const nx = n1[0] + n2[0], ny = n1[1] + n2[1], ln = hypot(nx, ny) || 1;
        const cosv = Math.max(0.35, (n1[0] * n2[0] + n1[1] * n2[1] + 1) / 2), kk = 1 / Math.sqrt(cosv);
        const ux = nx / ln, uy = ny / ln;
        // into the pen's frame, scale by the nib, and back
        const px = ux * c + uy * s, py = -ux * s + uy * c;
        const qx = px * vx, qy = py * vy;
        const ox = qx * c - qy * s, oy = qx * s + qy * c;
        return [p[0] + side * ox * kk / 2, p[1] + side * oy * kk / 2, p[2]];
      });
    });
    const box1 = bbox(G.c);
    const dx = box0.x0 - box1.x0;
    mapPts(G, (x, y) => [x + dx, y]);
    return box1.w - box0.w;
  }

  /* ---------- 7. Dots: i, j and punctuation ---------- */
  function dots(G, shape, size, M) {
    let n = 0;
    const boxes = G.c.map(ct => bbox([ct]));
    G.c = G.c.map((ct, ci) => {
      const b = boxes[ci];
      if (!b || b.w < 0.45 * M.stem || b.h < 0.45 * M.stem || b.w > 2.1 * M.stem || b.h > 2.1 * M.stem) return ct;
      const asp = b.w / b.h; if (asp < 0.6 || asp > 1.67) return ct;
      if (boxes.some((o, j) => j !== ci && o && o.x0 <= b.x0 + 1 && o.x1 >= b.x1 - 1 && o.y0 <= b.y0 + 1 && o.y1 >= b.y1 - 1)) return ct; // a counter inside something
      if (boxes.some((o, j) => j !== ci && o && b.x0 <= o.x0 && b.x1 >= o.x1 && b.y0 <= o.y0 && b.y1 >= o.y1)) return ct; // has a counter
      if (Math.abs(area(flatten(ct, 4))) < 0.68 * b.w * b.h) return ct; // tails and wedges (commas, quotes) are not dots
      n++;
      const cx = b.x0 + b.w / 2, cy = b.y0 + b.h / 2, r = (b.w + b.h) / 4 * size;
      const ccw = area(flatten(ct, 3)) > 0;
      if (shape === "drawn") return ct.map(q => [cx + (q[0] - cx) * size, cy + (q[1] - cy) * size, q[2]]);
      let pts;
      if (shape === "square") pts = [[cx - r, cy - r, 1], [cx + r, cy - r, 1], [cx + r, cy + r, 1], [cx - r, cy + r, 1]];
      else if (shape === "diamond") { const R = r * 1.25; pts = [[cx, cy - R, 1], [cx + R, cy, 1], [cx, cy + R, 1], [cx - R, cy, 1]]; }
      else if (shape === "tall") pts = [[cx - r * 0.8, cy - r * 1.25, 1], [cx + r * 0.8, cy - r * 1.25, 1], [cx + r * 0.8, cy + r * 1.25, 1], [cx - r * 0.8, cy + r * 1.25, 1]];
      else { pts = []; const ro = r / Math.cos(PI / 8); for (let i = 0; i < 8; i++) { const a0 = -PI / 2 + i * PI / 4, a1 = a0 + PI / 8; pts.push([cx + r * Math.cos(a0), cy + r * Math.sin(a0), 1], [cx + ro * Math.cos(a1), cy + ro * Math.sin(a1), 0]); } }
      return ccw ? pts : pts.reverse();
    });
    return n;
  }

  /* ---------- 8. Terminal angle: tilt the cut of stroke ends ---------- */
  function terminalAngle(G, deg, M, zones) {
    const T = terminals(G, M, zones);
    const a = deg * PI / 180;
    for (const t of T) {
      const ct = G.c[t.ci], n = ct.length;
      const p = ct[t.i1], q = ct[t.i2];
      const aa = clamp(a, -0.7, 0.7);
      const np = rot(p[0], p[1], t.m[0], t.m[1], aa), nq = rot(q[0], q[1], t.m[0], t.m[1], aa);
      const dp = [np[0] - p[0], np[1] - p[1]], dq = [nq[0] - q[0], nq[1] - q[1]];
      const move = (i, d) => { const r = ct[i]; ct[i] = [r[0] + d[0], r[1] + d[1], r[2]]; };
      move(t.i1, dp); move(t.i2, dq);
      const before = (t.i1 + n - 1) % n, after = (t.i2 + 1) % n;
      if (!ct[before][2]) move(before, [dp[0] * 0.6, dp[1] * 0.6]);
      if (!ct[after][2]) move(after, [dq[0] * 0.6, dq[1] * 0.6]);
    }
    return T.length;
  }

  /* ---------- 9. Corners: outer rounding (up to fully round ends) and inner fillets ---------- */
  function corners(G, outer, inner) {
    if (!outer && !inner) return;
    const side = inkSide(G.c);
    G.c = G.c.map(ct => {
      const m = ct.length; if (m < 3) return ct;
      const out = [];
      for (let i = 0; i < m; i++) {
        const p = ct[i], pv = ct[(i + m - 1) % m], pn = ct[(i + 1) % m];
        if (p[2] && pv[2] && pn[2]) {
          const v1 = [pv[0] - p[0], pv[1] - p[1]], v2 = [pn[0] - p[0], pn[1] - p[1]];
          const l1 = hypot(...v1), l2 = hypot(...v2);
          if (l1 > 1 && l2 > 1 && (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2) > -0.94) {
            const cross = (-v1[0]) * v2[1] - (-v1[1]) * v2[0];
            const convex = cross * side > 0;
            const r0 = convex ? outer : inner;
            const r = Math.min(r0, 0.49 * l1, 0.49 * l2);
            if (r >= 1) {
              out.push([p[0] + v1[0] / l1 * r, p[1] + v1[1] / l1 * r, 1], [p[0], p[1], 0], [p[0] + v2[0] / l2 * r, p[1] + v2[1] / l2 * r, 1]);
              continue;
            }
          }
        }
        out.push(p);
      }
      return out;
    });
  }

  /* ---------- 10. Ink traps: notches in sharp inside joins ---------- */
  function inkTraps(G, depth, size) {
    if (depth <= 0) return;
    const orient = inkSide(G.c);
    G.c = G.c.map(ct => {
      const m = ct.length; if (m < 3) return ct;
      const out = [];
      for (let i = 0; i < m; i++) {
        const p = ct[i];
        if (p[2]) {
          const a = ct[(i + m - 1) % m], b = ct[(i + 1) % m];
          const v1 = [a[0] - p[0], a[1] - p[1]], v2 = [b[0] - p[0], b[1] - p[1]];
          const l1 = hypot(...v1), l2 = hypot(...v2);
          if (l1 > 2 && l2 > 2) {
            const u1 = [v1[0] / l1, v1[1] / l1], u2 = [v2[0] / l2, v2[1] / l2];
            const cosang = u1[0] * u2[0] + u1[1] * u2[1], cross = u1[0] * u2[1] - u1[1] * u2[0];
            if (cross * orient > 0 && cosang > 0.1) {
              const w = Math.min(size, 0.4 * l1, 0.4 * l2);
              const bx = u1[0] + u2[0], by = u1[1] + u2[1], bl = hypot(bx, by) || 1;
              const dd = depth * (0.6 + 0.4 * (cosang + 1));
              out.push([p[0] + u1[0] * w, p[1] + u1[1] * w, 1], [p[0] - bx / bl * dd, p[1] - by / bl * dd, 1], [p[0] + u2[0] * w, p[1] + u2[1] * w, 1]);
              continue;
            }
          }
        }
        out.push(p);
      }
      return out;
    });
  }

  /* ---------- 11. Stencil: gaps through the strokes above and below every counter ---------- */
  function stencil(G, w) {
    const side = inkSide(G.c), polys = polysOf(G), slits = [];
    G.c.forEach((ct, ci) => {
      if (area(polys[ci]) * side >= 0) return; // only counters (holes)
      const b = bbox([ct]); if (!b || b.w < w * 1.5) return;
      const cx = b.x0 + b.w / 2, iv = scan(polys, "x", cx);
      const above = iv.find(([p]) => p >= b.y1 - 3), below = [...iv].reverse().find(([, q]) => q <= b.y0 + 3);
      if (above) slits.push([[cx - w / 2, b.y1 - 3], [cx + w / 2, b.y1 - 3], [cx + w / 2, above[1] + 3], [cx - w / 2, above[1] + 3]]);
      if (below) slits.push([[cx - w / 2, below[0] - 3], [cx + w / 2, below[0] - 3], [cx + w / 2, b.y0 + 3], [cx - w / 2, b.y0 + 3]]);
    });
    return slits;
  }

  /* ---------- the whole pass ---------- */
  const ARM_GLYPHS = new Set(["t", "f"]);
  const CAP_BARS = new Set(["A", "H", "E", "F", "B", "P", "R"]);
  const AP_GLYPHS = new Set(["c", "e", "s", "a", "C", "S"]);
  const DOT_CHARS = new Set([..."ijĳ!?.:;¡¿…·•ïÏİ"]);

  function apply(font, P, opts = {}) {
    const fam = P.fam || {}, st = P.style || {}, sk = P.skin || {};
    const k = font.k, M = measure(font);
    const rev = new Map(); for (const [cp, n] of font.cmap) if (!rev.has(n)) rev.set(n, String.fromCodePoint(cp));
    const chOf = n => rev.get(n) || rev.get(n.split(".")[0]) || null;
    let names = opts.names ? new Set(opts.names) : new Set(font.glyphs.keys());
    // composites need their parts
    for (const n of [...names]) { const g = font.glyphs.get(n); if (g && g.k) for (const c of g.k) names.add(c[0]); }
    const out = new Map(), report = { terminals: 0, dots: 0, counters: 0, apertures: 0 };
    const orig = new Map(), dAdv = new Map();
    const zonesFor = cls => cls === "u" ? [0, M.cap, M.desc] : cls === "f" ? [0, M.fig] : [0, M.xh, M.asc, M.desc];
    const v = (o, key, def = 0) => (o[key] == null ? def : +o[key]);
    const slits = {};
    for (const n of names) {
      const g0 = font.glyphs.get(n); if (!g0) continue;
      const G = cloneG(g0);
      if (!G.c || !G.c.length) { out.set(n, G); continue; }
      const cls = font.cls[n] || "o", ch = chOf(n);
      orig.set(n, bbox(G.c));
      let da = 0;
      proportions(G, cls, fam, M, k);
      if (v(fam, "width")) da += width(G, cls, v(fam, "width") * k, M);
      if ((v(sk, "barCap") || v(sk, "barTilt")) && CAP_BARS.has(ch)) moveBar(G, v(sk, "barCap") * k, v(sk, "barTilt"), ch);
      if ((v(sk, "barLow") || v(sk, "barTilt")) && ch === "e") moveBar(G, v(sk, "barLow") * k, v(sk, "barTilt"), ch);
      if ((v(sk, "barLow") || v(sk, "barTilt")) && ARM_GLYPHS.has(ch)) moveArms(G, v(sk, "barLow") * k, v(sk, "barTilt"), M);
      if (v(st, "aperture") && AP_GLYPHS.has(ch)) report.apertures += aperture(G, v(st, "aperture"), M, zonesFor(cls));
      if (v(st, "square")) squareness(G, v(st, "square") / 100);
      if (v(st, "vx") || v(st, "vy")) da += weight(G, Math.max(0, v(st, "vx")) * k, Math.max(0, v(st, "vy")) * k, v(st, "stress"));
      const dotted = DOT_CHARS.has(ch) || cls === "m" || /dot|dieresis|uni0307|uni0308/.test(n);
      if (dotted && ((sk.dotShape && sk.dotShape !== "drawn") || v(sk, "dotSize", 100) !== 100)) report.dots += dots(G, sk.dotShape || "drawn", v(sk, "dotSize", 100) / 100, M);
      if (v(sk, "termAngle") && (cls === "l" || cls === "u" || cls === "f")) report.terminals += terminalAngle(G, v(sk, "termAngle"), M, zonesFor(cls));
      corners(G, v(sk, "corner") * k, v(sk, "inner") * k);
      inkTraps(G, v(sk, "trapDepth") * k, v(sk, "trapSize", 24) * k);
      if (v(sk, "stencil") > 0) { const s = stencil(G, v(sk, "stencil") * k); if (s.length) { slits[n] = s; report.counters += s.length; } }
      G.a = Math.max(0, G.a + da); dAdv.set(n, da);
      out.set(n, G);
    }
    // monospaced foundations stay monospaced: every glyph keeps one shared width, outlines re-centred inside it
    const mono = monoWidth(font);
    if (mono) {
      const target = mono + v(fam, "width") * k;
      for (const [n, G] of out) {
        const g0 = font.glyphs.get(n);
        if (!G.c || !g0 || Math.abs(g0.a - mono) > 1) continue;
        const b0 = orig.get(n), b1 = G.c.length ? bbox(G.c) : null;
        if (!b1) { G.a = target; continue; }
        const want = b0 ? (b0.x0 + b0.w / 2) * (target / mono) : target / 2;
        const dx = want - (b1.x0 + b1.w / 2);
        mapPts(G, (x, y) => [x + dx, y]);
        dAdv.set(n, target - g0.a); G.a = target;
      }
    }
    // composites (accented letters) follow their base letters
    for (const n of names) {
      const g0 = font.glyphs.get(n); if (!g0 || !g0.k) continue;
      const G = cloneG(g0), base = G.k[0][0], bcls = font.cls[base] || "o";
      G.a = Math.max(0, G.a + (dAdv.get(base) || 0));
      const ob = orig.get(base), nb = out.get(base) && out.get(base).c ? bbox(out.get(base).c) : null;
      const dc = ob && nb ? (nb.x0 + nb.w / 2) - (ob.x0 + ob.w / 2) : 0;
      for (let i = 1; i < G.k.length; i++) {
        const mg = font.glyphs.get(G.k[i][0]); const mb = mg && mg.c ? bbox(mg.c) : null;
        G.k[i][1] += dc;
        if (mb && bcls === "l" && mb.y0 + G.k[i][2] >= 0.6 * M.xh) G.k[i][2] += v(fam, "xh") * k;
        if (mb && bcls === "u" && mb.y0 + G.k[i][2] >= 0.6 * M.cap) G.k[i][2] += v(fam, "cap") * k;
      }
      out.set(n, G);
    }
    // posture
    const sl = v(st, "slant");
    if (sl) {
      // lean around the middle of the x-height, so letters keep their optical position and spacing
      const t = Math.tan(sl * PI / 180), y0 = (M.xh + v(fam, "xh") * k) / 2;
      for (const [n, G] of out) {
        if (G.c) mapPts(G, (x, y) => [x + (y - y0) * t, y]);
        else G.k.forEach(c => { c[1] += c[2] * t; });
        if (slits[n]) slits[n] = slits[n].map(poly => poly.map(([x, y]) => [x + (y - y0) * t, y]));
      }
    }
    // spacing: scale the drawn sidebearings
    const sb = v(st, "sb", 100) / 100;
    if (Math.abs(sb - 1) > 1e-3 && !mono) {
      const shift = new Map();
      for (const [n, G] of out) {
        const b = resolvedBox(n, out, font); if (!b || !G.a) continue;
        const dl = b.x0 * (sb - 1), dr = (G.a - b.x1) * (sb - 1);
        shift.set(n, dl); G._na = Math.max(0, G.a + dl + dr);
      }
      for (const [n, G] of out) {
        const s = shift.get(n); if (s == null) continue;
        if (G.c) mapPts(G, (x, y) => [x + s, y]);
        else G.k.forEach(c => { c[1] += s - (shift.get(c[0]) || 0); });
        if (slits[n]) slits[n] = slits[n].map(poly => poly.map(([x, y]) => [x + s, y]));
        G.a = G._na; delete G._na;
      }
    }
    const metrics = { ...font.metrics, xh: M.xh + v(fam, "xh") * k, cap: M.cap + v(fam, "cap") * k, asc: M.asc + (v(fam, "xh") + v(fam, "asc")) * k, desc: M.desc - v(fam, "desc") * k, fig: M.fig + v(fam, "fig") * k };
    return { ...font, glyphs: new Map([...font.glyphs, ...out]), slits, report, metrics, _m: null, _mono: null, base: font };
  }

  /* The shared advance if this is a monospaced font (most letters and figures share one width), else 0 */
  function monoWidth(font) {
    if (font._mono != null) return font._mono;
    const counts = new Map(); let n = 0;
    for (const [cp, name] of font.cmap) {
      if (!((cp >= 0x41 && cp <= 0x5A) || (cp >= 0x61 && cp <= 0x7A) || (cp >= 0x30 && cp <= 0x39))) continue;
      const g = font.glyphs.get(name); if (!g) continue;
      const a = Math.round(g.a); counts.set(a, (counts.get(a) || 0) + 1); n++;
    }
    let best = 0, cnt = 0; for (const [a, c] of counts) if (c > cnt) { best = a; cnt = c; }
    font._mono = n > 20 && cnt / n > 0.9 ? best : 0;
    return font._mono;
  }


  /* ---------- drawings: the editor works in cubic Béziers (like Glyphs and Figma); fonts here use quadratics ---------- */
  // editor point: {x, y, on: true|false, smooth: bool}. Off-curve points come in pairs between on-curve points.
  function quadToCubic(contours) {
    return contours.map(ct => {
      const n = ct.length; if (!n) return [];
      // make implied on-curve points explicit
      const pts = [];
      for (let i = 0; i < n; i++) {
        const p = ct[i], q = ct[(i + 1) % n];
        pts.push(p);
        if (!p[2] && !q[2]) pts.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1, true]);
      }
      let s = pts.findIndex(p => p[2]); if (s < 0) return [];
      const P = i => pts[(s + i) % pts.length], m = pts.length, out = [];
      for (let i = 0; i < m; i++) {
        const p = P(i);
        if (!p[2]) continue;
        out.push({ x: p[0], y: p[1], on: true, smooth: !!p[3] });
        const q = P(i + 1);
        if (!q[2]) { const e = P(i + 2); out.push({ x: p[0] + 2 / 3 * (q[0] - p[0]), y: p[1] + 2 / 3 * (q[1] - p[1]), on: false }, { x: e[0] + 2 / 3 * (q[0] - e[0]), y: e[1] + 2 / 3 * (q[1] - e[1]), on: false }); }
      }
      // mark smooth points where the handles on both sides line up
      out.forEach((p, i) => {
        if (!p.on || p.smooth) return;
        const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length];
        const v1 = unit(p.x - a.x, p.y - a.y), v2 = unit(b.x - p.x, b.y - p.y);
        if (v1[0] * v2[0] + v1[1] * v2[1] > 0.985) p.smooth = true;
      });
      return out;
    });
  }
  /* cubic segments to quadratic: split each cubic until one quadratic fits within tol units (a light cu2qu) */
  function cubicToQuad(contours, tol = 1) {
    const out = [];
    for (const ct of contours) {
      const n = ct.length; if (n < 2) continue;
      const s = ct.findIndex(p => p.on); if (s < 0) continue;
      const P = i => ct[(s + i) % n], q = [];
      let i = 0;
      while (i < n) {
        const a = P(i); q.push([a.x, a.y, 1]);
        const b = P(i + 1);
        if (b.on || i + 1 >= n + 0) { if (b.on) { i++; continue; } }
        if (!b.on) {
          const c = P(i + 2), d = P(i + 3);
          if (!c || c.on) { // a single off-curve: already quadratic
            q.push([b.x, b.y, 0]); i += 2; continue;
          }
          const k = quadPieces(a, b, c, d, tol);
          for (let j = 0; j < k; j++) {
            const t0 = j / k, t1 = (j + 1) / k;
            const [p0, c1, c2, p3] = cubicPart(a, b, c, d, t0, t1);
            const qx = (3 * (c1[0] + c2[0]) - p0[0] - p3[0]) / 4, qy = (3 * (c1[1] + c2[1]) - p0[1] - p3[1]) / 4;
            q.push([qx, qy, 0]);
            if (j < k - 1) q.push([p3[0], p3[1], 1]);
          }
          i += 3;
        } else i++;
      }
      // the loop re-adds the start point at the end: drop it
      if (q.length > 1 && q[q.length - 1][2] && q[q.length - 1][0] === q[0][0] && q[q.length - 1][1] === q[0][1]) q.pop();
      out.push(q);
    }
    return fixDirection(out);
  }
  /* the fewest quadratic pieces that stay within tol of the cubic, measured, not estimated */
  function quadPieces(a, b, c, d, tol) {
    const at = (t) => { const u = 1 - t; return [u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y]; };
    for (let k = 1; k < 16; k++) {
      let ok = true;
      for (let j = 0; j < k && ok; j++) {
        const t0 = j / k, t1 = (j + 1) / k, [p0, c1, c2, p3] = cubicPart(a, b, c, d, t0, t1);
        const q = [(3 * (c1[0] + c2[0]) - p0[0] - p3[0]) / 4, (3 * (c1[1] + c2[1]) - p0[1] - p3[1]) / 4];
        for (let r = 1; r < 8 && ok; r++) {
          const t = r / 8, u = 1 - t, qx = u * u * p0[0] + 2 * u * t * q[0] + t * t * p3[0], qy = u * u * p0[1] + 2 * u * t * q[1] + t * t * p3[1];
          const cp = at(t0 + (t1 - t0) * t);
          if (hypot(qx - cp[0], qy - cp[1]) > tol) ok = false;
        }
      }
      if (ok) return k;
    }
    return 16;
  }
  function cubicPart(a, b, c, d, t0, t1) {
    const at = t => { const u = 1 - t; return [u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y]; };
    const dt = t => { const u = 1 - t; return [3 * u * u * (b.x - a.x) + 6 * u * t * (c.x - b.x) + 3 * t * t * (d.x - c.x), 3 * u * u * (b.y - a.y) + 6 * u * t * (c.y - b.y) + 3 * t * t * (d.y - c.y)]; };
    const p0 = at(t0), p3 = at(t1), d0 = dt(t0), d1 = dt(t1), h = (t1 - t0) / 3;
    return [p0, [p0[0] + d0[0] * h, p0[1] + d0[1] * h], [p3[0] - d1[0] * h, p3[1] - d1[1] * h], p3];
  }
  /* outer contours clockwise, counters anticlockwise (TrueType), whatever order they were drawn in */
  function fixDirection(contours) {
    const polys = contours.map(ct => flatten(ct, 4));
    const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    return contours.map((ct, i) => {
      if (polys[i].length < 3) return ct;
      // a contour is a counter only when it sits wholly inside another: overlapping shapes (brush strokes, crossing bars) stay filled
      const within = (a, b) => { const st = Math.max(1, Math.floor(a.length / 16)); for (let k = 0; k < a.length; k += st) if (!inside(a[k], b)) return false; return true; };
      const depth = polys.reduce((d, poly, j) => d + (j !== i && poly.length > 2 && within(polys[i], poly) ? 1 : 0), 0);
      const cw = area(polys[i]) < 0, wantCw = depth % 2 === 0;
      return cw === wantCw ? ct : ct.slice().reverse();
    });
  }

  /* Fewer, cleaner points for editing: merge neighbouring cubic segments where one curve fits within tol units.
     Points at extremes (horizontal or vertical tangents) and corners stay, the way type designers place them. */
  function simplifyCubic(contours, tol = 2) {
    const cub = (a, b, c, d, t) => { const u = 1 - t; return [u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y]; };
    // error of a candidate curve against the original outline's sample points
    const err = (a, b, c, d, samples, cap) => {
      const curve = []; for (let r = 0; r <= 48; r++) curve.push(cub(a, b, c, d, r / 48));
      let worst = 0;
      for (const p of samples) { let best = Infinity; for (const m of curve) { const dd = (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2; if (dd < best) best = dd; } worst = Math.max(worst, best); if (worst > cap * cap) return Infinity; }
      return Math.sqrt(worst);
    };
    return contours.map(ct => {
      const n = ct.length; const s0 = ct.findIndex(p => p.on); if (s0 < 0) return ct;
      const pts = []; for (let i = 0; i < n; i++) pts.push(ct[(s0 + i) % n]);
      const segs = []; let i = 0;
      while (i < n) {
        const a = pts[i], b = pts[(i + 1) % n];
        if (b.on) { segs.push({ a, b: null, c: null, samples: [] }); i += 1; continue; }
        const c = pts[(i + 2) % n], d = pts[(i + 3) % n], samples = [];
        for (let q = 1; q < 8; q++) samples.push(cub(a, b, c, d, q / 8));
        segs.push({ a, b, c, samples }); i += 3;
      }
      let changed = true;
      while (changed) {
        changed = false;
        for (let k = 0; k < segs.length && segs.length > 2; k++) {
          const S1 = segs[k], S2 = segs[(k + 1) % segs.length], g = segs[(k + 2) % segs.length].a;
          if (!S1.b || !S2.b || !S2.a.smooth) continue;
          const a = S1.a, b = S1.b, c = S1.c, d = S2.a, e = S2.b, f = S2.c;
          const tx = e.x - c.x, ty = e.y - c.y, tl = hypot(tx, ty) || 1;
          if (Math.abs(tx / tl) < 0.08 || Math.abs(ty / tl) < 0.08) continue; // keep extremes
          const samples = S1.samples.concat([[d.x, d.y]], S2.samples);
          // the handles keep their directions; search the handle lengths that fit best
          const u1 = [b.x - a.x, b.y - a.y], u2 = [f.x - g.x, f.y - g.y];
          let best = null;
          for (const t of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) for (const sk of [0.85, 1, 1.15]) {
            const nb = { x: a.x + u1[0] / t * sk, y: a.y + u1[1] / t * sk }, nf = { x: g.x + u2[0] / (1 - t) * sk, y: g.y + u2[1] / (1 - t) * sk };
            const ee = err(a, nb, nf, g, samples, best ? best.e : tol);
            if (ee <= tol && (!best || ee < best.e)) best = { e: ee, nb, nf };
          }
          if (!best) continue;
          segs[k] = { a, b: { ...best.nb, on: false }, c: { ...best.nf, on: false }, samples };
          segs.splice((k + 1) % segs.length, 1); changed = true; break;
        }
      }
      const out = [];
      for (const sg of segs) { out.push({ x: Math.round(sg.a.x), y: Math.round(sg.a.y), on: true, smooth: !!sg.a.smooth }); if (sg.b) out.push({ x: Math.round(sg.b.x), y: Math.round(sg.b.y), on: false }, { x: Math.round(sg.c.x), y: Math.round(sg.c.y), on: false }); }
      return out;
    });
  }
  /* Side profile of an outline inside a vertical zone: the leftmost and rightmost ink on n scanlines (null where there is none).
     Used for auto-spacing and pair kerning (the area method published by Huerta Tipografica, reimplemented here). */
  function profile(contours, lo, hi, n = 40) {
    const polys = contours.map(ct => flatten(ct, 5)), L = [], R = [];
    for (let i = 0; i < n; i++) { const runs = scan(polys, "y", lo + (hi - lo) * (i + 0.5) / n); L.push(runs.length ? runs[0][0] : null); R.push(runs.length ? runs[runs.length - 1][1] : null); }
    const xs = L.filter(v => v != null), xr = R.filter(v => v != null);
    return { L, R, xmin: xs.length ? Math.min(...xs) : null, xmax: xr.length ? Math.max(...xr) : null };
  }
  function drawingBox(contours) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const ct of contours) for (const p of ct) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } return x0 === Infinity ? null : { x0, y0, x1, y1 }; }

  function resolve(name, glyphs, font, dx = 0, dy = 0, depth = 0, acc = []) {
    const g = glyphs.get(name) || (font && font.glyphs.get(name));
    if (!g || depth > 4) return acc;
    if (g.c) { for (const ct of g.c) acc.push(dx || dy ? ct.map(q => [q[0] + dx, q[1] + dy, q[2]]) : ct); }
    else for (const [cn, cx, cy] of g.k) resolve(cn, glyphs, font, dx + cx, dy + cy, depth + 1, acc);
    return acc;
  }
  function resolvedBox(name, glyphs, font) { return bbox(resolve(name, glyphs, font)); }

  /* SVG path for a glyph, y flipped for screen space */
  function pathD(name, font) {
    const cts = resolve(name, font.glyphs, font);
    let d = "";
    const f = v => Math.round(v * 10) / 10;
    for (const ct of cts) {
      const n = ct.length; if (!n) continue;
      let s = ct.findIndex(q => q[2]);
      let pts = ct;
      if (s < 0) { pts = [[(ct[0][0] + ct[n - 1][0]) / 2, (ct[0][1] + ct[n - 1][1]) / 2, 1], ...ct]; s = 0; }
      const N = pts.length, P = i => pts[(s + i) % N];
      d += `M${f(P(0)[0])} ${f(-P(0)[1])}`;
      let i = 1;
      while (i <= N) {
        const q = P(i);
        if (q[2]) { if (i < N) d += `L${f(q[0])} ${f(-q[1])}`; i++; continue; }
        const nx = P(i + 1), end = nx[2] ? nx : [(q[0] + nx[0]) / 2, (q[1] + nx[1]) / 2];
        d += `Q${f(q[0])} ${f(-q[1])} ${f(end[0])} ${f(-end[1])}`;
        i += nx[2] ? 2 : 1;
      }
      d += "Z";
    }
    return d;
  }
  function pointCount(name, font) { return resolve(name, font.glyphs, font).reduce((s, c) => s + c.length, 0); }

  function contoursOf(name, font) { return resolve(name, font.glyphs, font).map(ct => ct.map(q => q.slice())); }
  const API = { profile, resolve, simplifyCubic, contoursOf, fromJSON, pack, atLocation, apply, measure, pathD, resolvedBox, pointCount, scan, flatten, bbox, normLoc, monoWidth, quadToCubic, cubicToQuad, fixDirection, drawingBox };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.TLEngine = API;
})(typeof self !== "undefined" ? self : this);
