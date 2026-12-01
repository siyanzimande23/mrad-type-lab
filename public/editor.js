/* MRAD Type Lab glyph editor (Draw depth).
   Works in cubic Béziers, the way designers know from Figma and Illustrator. The app converts drawings to the font's
   quadratic curves for the live engine and the export.
   Drawing: { a: advance width, c: [contour, ...] }, contour = [{x, y, on, smooth}, ...] with off-curve handles in pairs.
   Tools: Select, Pen (Illustrator/Figma-style Béziers) and Brush (freehand strokes turned into outlines, for handwritten faces). */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
  const clone = d => ({ a: d.a, c: d.c.map(ct => ct.map(p => ({ x: p.x, y: p.y, on: p.on, smooth: !!p.smooth }))) });
  const hyp = Math.hypot;

  /* Anchors { x, y, in, out } (handles or null) to an editor contour. */
  function nodesToContour(nodes, closed) {
    const ct = [];
    nodes.forEach((nd, i) => {
      let smooth = false;
      if (nd.in && nd.out) { const a = [nd.in[0] - nd.x, nd.in[1] - nd.y], b = [nd.out[0] - nd.x, nd.out[1] - nd.y], la = hyp(a[0], a[1]), lb = hyp(b[0], b[1]); smooth = la > 0 && lb > 0 && (a[0] * b[0] + a[1] * b[1]) / (la * lb) < -0.995; }
      ct.push({ x: Math.round(nd.x), y: Math.round(nd.y), on: true, smooth });
      const nx = i + 1 < nodes.length ? nodes[i + 1] : closed ? nodes[0] : null;
      if (nx && (nd.out || nx.in)) {
        const a = nd.out || [nd.x, nd.y], b = nx.in || [nx.x, nx.y];
        ct.push({ x: Math.round(a[0]), y: Math.round(a[1]), on: false }, { x: Math.round(b[0]), y: Math.round(b[1]), on: false });
      }
    });
    // drop repeated on-curve points left by rounding
    return ct.filter((p, i) => { if (!p.on) return true; const q = ct[(i + 1) % ct.length]; return ct.length < 3 || !(q.on && q.x === p.x && q.y === p.y); });
  }

  /* ---------- freehand strokes ---------- */
  const KAPPA = 0.5523;
  function rdp(pts, tol) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], L = hyp(bx - ax, by - ay);
      let md = 0, mi = -1;
      for (let i = a + 1; i < b; i++) {
        const d = L ? Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L : hyp(pts[i][0] - ax, pts[i][1] - ay);
        if (d > md) { md = d; mi = i; }
      }
      if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  // a run of points to anchors with Catmull-Rom handles; the run's two ends are corners on their outer side
  function runNodes(pts) {
    return pts.map((p, i) => {
      const a = pts[i - 1], b = pts[i + 1];
      if (a && b) { const tx = (b[0] - a[0]) / 6, ty = (b[1] - a[1]) / 6; return { x: p[0], y: p[1], in: [p[0] - tx, p[1] - ty], out: [p[0] + tx, p[1] + ty] }; }
      if (b) return { x: p[0], y: p[1], in: null, out: [p[0] + (b[0] - p[0]) / 3, p[1] + (b[1] - p[1]) / 3] };
      if (a) return { x: p[0], y: p[1], in: [p[0] + (a[0] - p[0]) / 3, p[1] + (a[1] - p[1]) / 3], out: null };
      return { x: p[0], y: p[1], in: null, out: null };
    });
  }
  function nodesArea(nodes) { let s = 0; for (let i = 0; i < nodes.length; i++) { const a = nodes[i], b = nodes[(i + 1) % nodes.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }
  function clockwise(nodes) { // outer contours run clockwise in TrueType; reversing swaps each anchor's handles
    if (nodesArea(nodes) <= 0) return nodes;
    return nodes.slice().reverse().map(n => ({ x: n.x, y: n.y, in: n.out, out: n.in }));
  }
  function dotNodes(c, BR, size) {
    if (BR.nib === "flat") {
      const t = BR.angle * Math.PI / 180, v = [Math.cos(t) * size / 2, Math.sin(t) * size / 2], h = Math.max(3, size * 0.08) / 2, n = [-Math.sin(t) * h, Math.cos(t) * h];
      return clockwise([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => ({ x: c[0] + v[0] * a + n[0] * b, y: c[1] + v[1] * a + n[1] * b, in: null, out: null })));
    }
    const r = size / 2, k = r * KAPPA;
    return [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => ({ x: c[0] + dx * r, y: c[1] + dy * r, in: [c[0] + dx * r - dy * k, c[1] + dy * r + dx * k], out: [c[0] + dx * r + dy * k, c[1] + dy * r - dx * k] }));
  }
  function strokeToContours(raw, usePressure, BR) {
    const size = Math.max(4, BR.size);
    let P = raw.map(p => [p[0], p[1], p[2] == null ? 0.5 : p[2]]);
    // even out the hand's wobble; the two ends stay where they were drawn
    const passes = Math.round((BR.smooth || 0) / 100 * 8);
    for (let k = 0; k < passes && P.length > 2; k++) P = P.map((p, i) => i === 0 || i === P.length - 1 ? p : [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4, p[2]]);
    // resample at an even spacing along the stroke
    const step = Math.max(3, Math.min(16, size / 5)), S = [P[0]];
    let carry = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = hyp(b[0] - a[0], b[1] - a[1]);
      let d = step - carry;
      while (d <= l) { const t = d / l; S.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); d += step; }
      carry = l - (d - step);
    }
    const end = P[P.length - 1], lastS = S[S.length - 1];
    if (hyp(end[0] - lastS[0], end[1] - lastS[1]) > step * 0.3) S.push(end);
    const n = S.length;
    let total = 0; for (let i = 1; i < n; i++) total += hyp(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]);
    if (n < 3 || total < size * 0.35) return [nodesToContour(dotNodes(S[0], BR, size), true)];
    // direction, pressure and taper at every sample
    const dir = S.map((p, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
    const ease = t => t * t * (3 - 2 * t), tl = (BR.taper || 0) / 100 * Math.min(total / 2, size * 5);
    const dist = [0]; for (let i = 1; i < n; i++) dist.push(dist[i - 1] + hyp(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
    const width = S.map((p, i) => {
      let k = usePressure ? 0.2 + 0.8 * Math.pow(Math.max(0, Math.min(1, p[2])), 0.7) : 1;
      if (tl > 0) { const d0 = dist[i], d1 = total - dist[i]; if (d0 < tl) k *= 0.12 + 0.88 * ease(d0 / tl); if (d1 < tl) k *= 0.12 + 0.88 * ease(d1 / tl); }
      return k;
    });
    const hair = Math.max(3, size * 0.08), th = (BR.angle || 0) * Math.PI / 180, nib = [Math.cos(th), Math.sin(th)];
    const L = [], R = [], side = [];
    for (let i = 0; i < n; i++) {
      const [dx, dy] = dir[i], nx = -dy, ny = dx, c = S[i], k = width[i];
      let a, along = 0;
      if (BR.nib === "flat") { // a broad nib held at a fixed angle: the stroke is as wide as the nib looks from the direction of travel
        const h = size / 2 * k; a = (nib[0] * nx + nib[1] * ny) * h; along = (nib[0] * dx + nib[1] * dy) * h;
        const m = hair / 2 * Math.max(k, 0.4); if (Math.abs(a) < m) a = (a < 0 ? -1 : 1) * m;
      } else a = Math.max(hair / 2 * Math.min(1, k * 3), size / 2 * k);
      L.push([c[0] + nx * a + dx * along, c[1] + ny * a + dy * along]); R.push([c[0] - nx * a - dx * along, c[1] - ny * a - dy * along]); side.push(a < 0 ? -1 : 1);
    }
    // cut where the stroke turns a lot or the nib flips side, so no piece folds over itself
    const cuts = [0]; let turn = 0;
    for (let i = 1; i < n - 1; i++) {
      turn += Math.abs(Math.atan2(dir[i - 1][0] * dir[i][1] - dir[i - 1][1] * dir[i][0], dir[i - 1][0] * dir[i][0] + dir[i - 1][1] * dir[i][1]));
      if (side[i] !== side[i - 1] || turn > Math.PI * 0.55 || i - cuts[cuts.length - 1] >= 48) { cuts.push(i); turn = 0; }
    }
    cuts.push(n - 1);
    const tol = Math.max(0.7, size * 0.012), out = [];
    for (let c = 0; c < cuts.length - 1; c++) {
      const i0 = cuts[c], i1 = cuts[c + 1]; if (i1 <= i0) continue;
      const left = runNodes(rdp(L.slice(i0, i1 + 1), tol)), right = runNodes(rdp(R.slice(i0, i1 + 1), tol).reverse());
      let nodes = left.slice();
      const roundEnds = BR.nib !== "flat";
      if (c === cuts.length - 2 && roundEnds) { // round cap at the end of the stroke
        const e = S[i1], [dx, dy] = dir[i1], r = hyp(L[i1][0] - e[0], L[i1][1] - e[1]), k = r * KAPPA, lf = nodes[nodes.length - 1], rg = right[0];
        const ux = (lf.x - e[0]) / (r || 1), uy = (lf.y - e[1]) / (r || 1);
        lf.out = [lf.x + dx * k, lf.y + dy * k];
        nodes.push({ x: e[0] + dx * r, y: e[1] + dy * r, in: [e[0] + dx * r + ux * k, e[1] + dy * r + uy * k], out: [e[0] + dx * r - ux * k, e[1] + dy * r - uy * k] });
        rg.in = [rg.x + dx * k, rg.y + dy * k];
      }
      nodes = nodes.concat(right);
      if (c === 0 && roundEnds) { // round cap at the start
        const s0 = S[i0], [dx, dy] = dir[i0], r = hyp(R[i0][0] - s0[0], R[i0][1] - s0[1]), k = r * KAPPA, rg = nodes[nodes.length - 1], lf = nodes[0];
        const ux = (rg.x - s0[0]) / (r || 1), uy = (rg.y - s0[1]) / (r || 1);
        rg.out = [rg.x - dx * k, rg.y - dy * k];
        nodes.push({ x: s0[0] - dx * r, y: s0[1] - dy * r, in: [s0[0] - dx * r + ux * k, s0[1] - dy * r + uy * k], out: [s0[0] - dx * r - ux * k, s0[1] - dy * r - uy * k] });
        lf.in = [lf.x - dx * k, lf.y - dy * k];
      }
      if (nodes.length >= 3) out.push(nodesToContour(clockwise(nodes), true));
    }
    return out;
  }


  /* ---------- contour helpers ---------- */
  const cloneD = d => ({ a: d.a, c: d.c.map(ct => ct.map(p => ({ x: p.x, y: p.y, on: p.on, smooth: !!p.smooth }))) });
  // a contour as segments [a, c1, c2, b]; straight lines have c1 = c2 = null
  function toSegs(ct) {
    const n = ct.length, s = ct.findIndex(p => p.on); if (s < 0) return [];
    const P = i => ct[(s + i) % n], segs = [];
    let i = 0;
    while (i < n) {
      const a = P(i), q = P(i + 1);
      if (q.on || n === 1) { segs.push([a, null, null, q]); i += 1; }
      else { segs.push([a, q, P(i + 2), P(i + 3)]); i += 3; }
    }
    return segs;
  }
  function fromSegs(segs) {
    const ct = [];
    for (const [a, c1, c2] of segs) { ct.push({ x: a.x, y: a.y, on: true, smooth: !!a.smooth }); if (c1) ct.push({ x: c1.x, y: c1.y, on: false }, { x: c2.x, y: c2.y, on: false }); }
    return ct;
  }
  const bez = (a, b, c, d, t) => { const u = 1 - t; return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y }; };
  function splitCubic(a, b, c, d, t) {
    const L = (p, q) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    const ab = L(a, b), bc = L(b, c), cd = L(c, d), abc = L(ab, bc), bcd = L(bc, cd), m = L(abc, bcd);
    return [[a, ab, abc, m], [m, bcd, cd, d]];
  }
  // split long segments so a bend or twist can curve them; straight lines become (still straight) curves
  function densify(ct, maxLen) {
    const out = [];
    for (const [a, c1, c2, b] of toSegs(ct)) {
      const A = { ...a }, B = b;
      let seg = c1 ? [A, c1, c2, B] : [A, { x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 }, { x: a.x + (b.x - a.x) * 2 / 3, y: a.y + (b.y - a.y) * 2 / 3 }, B];
      const len = hyp(seg[1].x - seg[0].x, seg[1].y - seg[0].y) + hyp(seg[2].x - seg[1].x, seg[2].y - seg[1].y) + hyp(seg[3].x - seg[2].x, seg[3].y - seg[2].y);
      const k = Math.max(1, Math.ceil(len / maxLen));
      if (k === 1) { out.push(c1 ? [A, c1, c2, B] : [A, null, null, B]); continue; }
      for (let j = 0; j < k; j++) {
        const [left, right] = splitCubic(seg[0], seg[1], seg[2], seg[3], 1 / (k - j));
        out.push([j ? { ...left[0], smooth: true } : left[0], left[1], left[2], left[3]]);
        seg = right;
      }
    }
    return fromSegs(out);
  }
  function polyOf(ct, steps = 6) {
    const pts = [];
    for (const [a, c1, c2, b] of toSegs(ct)) { pts.push([a.x, a.y]); if (c1) for (let k = 1; k < steps; k++) { const p = bez(a, c1, c2, b, k / steps); pts.push([p.x, p.y]); } }
    return pts;
  }
  const polyArea = poly => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const within = (a, b) => { const st = Math.max(1, Math.floor(a.length / 16)); for (let k = 0; k < a.length; k += st) if (!inPoly(a[k], b)) return false; return true; };
  // which side of each contour the ink is on, read the same way as the export: a contour wholly inside another is a counter
  function inkSides(contours) {
    const polys = contours.map(ct => polyOf(ct));
    return contours.map((ct, i) => {
      if (polys[i].length < 3) return 1;
      const depth = polys.reduce((d, poly, j) => d + (j !== i && poly.length > 2 && within(polys[i], poly) ? 1 : 0), 0);
      const inkLeft = (polyArea(polys[i]) > 0) !== (depth % 2 === 1);
      return inkLeft ? -1 : 1; // multiplies the left-hand normal to point away from the ink
    });
  }
  function windingAt(polys, x, y) {
    let w = 0;
    for (const poly of polys) for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i];
      if ((ay <= y) !== (by <= y)) { const xi = ax + (y - ay) * (bx - ax) / (by - ay); if (xi > x) w += by > ay ? 1 : -1; }
    }
    return w;
  }

  /* ---------- Shape: stroke weight by region, then rotate, slant, curve, bow, twist and taper ---------- */
  const SHAPE0 = { rotate: 0, slant: 0, curve: 0, bow: 0, twist: 0, taper: 0, top: 0, bottom: 0, left: 0, right: 0 };
  function shapeDrawing(d, P, only, simplify) {
    P = { ...SHAPE0, ...P };
    const out = cloneD(d);
    const idx = out.c.map((_, i) => i).filter(i => !only || only.has(i));
    if (!idx.length) return out;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const i of idx) for (const p of out.c[i]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(1, (x1 - x0) / 2), hh = Math.max(1, (y1 - y0) / 2);
    const bends = P.curve || P.bow || P.twist || P.taper;
    if (bends) for (const i of idx) out.c[i] = densify(out.c[i], Math.max(hw, hh) / 5);
    // stroke weight: every on-curve point (with its handles) moves along its normal, away from the ink to thicken
    if (P.top || P.bottom || P.left || P.right) {
      const sides = inkSides(out.c);
      for (const i of idx) {
        const ct = out.c[i], n = ct.length, moves = [];
        ct.forEach((p, pi) => {
          if (!p.on) return;
          const back = k => { for (let s = 1; s < n; s++) { const q = ct[(pi - s * k + n * s) % n]; if (hyp(q.x - p.x, q.y - p.y) > 0.5) return q; } return p; };
          const pr = back(1), nx = back(-1);
          const unit = (x, y) => { const l = hyp(x, y) || 1; return [x / l, y / l]; };
          const di = unit(p.x - pr.x, p.y - pr.y), dO = unit(nx.x - p.x, nx.y - p.y);
          const n1 = [-di[1], di[0]], n2 = [-dO[1], dO[0]], dot = n1[0] * n2[0] + n1[1] * n2[1];
          let m = [(n1[0] + n2[0]) / Math.max(0.35, 1 + dot), (n1[1] + n2[1]) / Math.max(0.35, 1 + dot)]; // mitred: corners keep their angle
          const ml = hyp(m[0], m[1]); if (ml > 2.5) m = [m[0] / ml * 2.5, m[1] / ml * 2.5];
          const ty = Math.min(1, Math.max(0, (p.y - y0) / (2 * hh))), tx = Math.min(1, Math.max(0, (p.x - x0) / (2 * hw)));
          const w = P.bottom * (1 - ty) + P.top * ty + P.left * (1 - tx) + P.right * tx;
          moves.push([pi, m[0] * sides[i] * w / 2, m[1] * sides[i] * w / 2]);
        });
        for (const [pi, dx, dy] of moves) {
          const group = [ct[pi]], a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n];
          if (!a.on) group.push(a); if (!b.on) group.push(b);
          for (const q of group) { q.x += dx; q.y += dy; }
        }
      }
      // keep the letter's height: baseline, x-height and cap height stay put, only the strokes change
      let ny0 = Infinity, ny1 = -Infinity;
      for (const i of idx) for (const p of out.c[i]) { ny0 = Math.min(ny0, p.y); ny1 = Math.max(ny1, p.y); }
      if (ny1 - ny0 > 1) for (const i of idx) for (const p of out.c[i]) p.y = y0 + (p.y - ny0) * (y1 - y0) / (ny1 - ny0);
    }
    const warp = (x, y) => {
      if (P.taper) x = cx + (x - cx) * (1 + P.taper / 100 * (y - cy) / hh);
      if (P.curve) y += P.curve / 100 * hh * 0.6 * ((x - cx) / hw) ** 2;
      if (P.bow) x += P.bow / 100 * hw * 0.6 * ((y - cy) / hh) ** 2;
      if (P.twist) { const dx = x - cx, dy = y - cy, r = hyp(dx, dy), R = Math.max(hw, hh) * 1.15; if (r < R) { const t = P.twist * Math.PI / 180 * (1 - r / R) ** 2, c = Math.cos(t), s = Math.sin(t); x = cx + dx * c - dy * s; y = cy + dx * s + dy * c; } }
      if (P.slant) x += y * Math.tan(P.slant * Math.PI / 180);
      if (P.rotate) { const t = -P.rotate * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), dx = x - cx, dy = y - cy; x = cx + dx * c - dy * s; y = cy + dx * s + dy * c; }
      return [x, y];
    };
    if (bends || P.slant || P.rotate) for (const i of idx) for (const p of out.c[i]) [p.x, p.y] = warp(p.x, p.y);
    for (const i of idx) for (const p of out.c[i]) { p.x = Math.round(p.x); p.y = Math.round(p.y); }
    if (simplify && bends) for (const i of idx) out.c[i] = simplify([out.c[i]], 1)[0] || out.c[i];
    return out;
  }

  /* ---------- Pixel: a grid of cells, traced into clean outlines (squares) or drawn as dots ---------- */
  const cellKey = (i, j) => `${i},${j}`;
  function cellsFromDrawing(d, s, ox, oy) {
    const cells = new Set(), polys = d.c.map(ct => polyOf(ct, 8));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const ct of d.c) for (const p of ct) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    if (x0 === Infinity) return cells;
    for (let i = Math.floor((x0 - ox) / s); i <= Math.ceil((x1 - ox) / s); i++)
      for (let j = Math.floor((y0 - oy) / s); j <= Math.ceil((y1 - oy) / s); j++)
        if (windingAt(polys, ox + (i + 0.5) * s, oy + (j + 0.5) * s) !== 0) cells.add(cellKey(i, j));
    return cells;
  }
  function traceCells(cells, s, ox, oy) {
    const has = (i, j) => cells.has(cellKey(i, j)), edges = new Map();
    const add = (x1, y1, x2, y2) => { const k = `${x1},${y1}`; if (!edges.has(k)) edges.set(k, []); edges.get(k).push([x2, y2, x2 - x1, y2 - y1]); };
    for (const k of cells) { // each exposed cell edge, run clockwise so the ink is on the right
      const [i, j] = k.split(",").map(Number);
      if (!has(i, j + 1)) add(i, j + 1, i + 1, j + 1);
      if (!has(i + 1, j)) add(i + 1, j + 1, i + 1, j);
      if (!has(i, j - 1)) add(i + 1, j, i, j);
      if (!has(i - 1, j)) add(i, j, i, j + 1);
    }
    const out = [];
    for (const [k0, list0] of edges) {
      while (list0.length) {
        const [sx0, sy0] = k0.split(",").map(Number), loop = [[sx0, sy0]];
        let e = list0.pop(), cx = e[0], cy = e[1], dx = e[2], dy = e[3];
        for (let guard = 0; guard < 100000; guard++) {
          if (cx === sx0 && cy === sy0) break;
          loop.push([cx, cy]);
          const list = edges.get(`${cx},${cy}`); if (!list || !list.length) break;
          // where two cells meet only at a corner, turn right so diagonal cells stay separate shapes
          let pick = 0;
          if (list.length > 1) pick = list.findIndex(o => dx * o[3] - dy * o[2] < 0); if (pick < 0) pick = 0;
          e = list.splice(pick, 1)[0]; cx = e[0]; cy = e[1]; dx = e[2]; dy = e[3];
        }
        const pts = loop.filter((p, i) => { const a = loop[(i - 1 + loop.length) % loop.length], b = loop[(i + 1) % loop.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0; });
        if (pts.length >= 3) out.push(pts.map(([x, y]) => ({ x: ox + x * s, y: oy + y * s, on: true, smooth: false })));
      }
    }
    return out;
  }
  function dotsFromCells(cells, s, ox, oy, k = 0.86) {
    const out = [], r = s * k / 2, q = r * KAPPA;
    for (const key of cells) {
      const [i, j] = key.split(",").map(Number), cx = ox + (i + 0.5) * s, cy = oy + (j + 0.5) * s;
      out.push(nodesToContour([[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => ({ x: cx + dx * r, y: cy + dy * r, in: [cx + dx * r - dy * q, cy + dy * r + dx * q], out: [cx + dx * r + dy * q, cy + dy * r - dx * q] })), true));
    }
    return out;
  }
  function pixelContours(cells, PX) { return PX.shape === "dot" ? dotsFromCells(cells, PX.size, 0, 0) : traceCells(cells, PX.size, 0, 0); }
  // is this letter already made of grid pixels at this size? (then editing it never changes anything else)
  function isPixelDrawing(d, PX) {
    if (!d.c.length) return true;
    const s = PX.size;
    if (PX.shape === "dot") return d.c.every(ct => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of ct) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, fi = cx / s - 0.5, fj = cy / s - 0.5; return Math.abs(fi - Math.round(fi)) * s < 2 && Math.abs(fj - Math.round(fj)) * s < 2 && Math.abs(x1 - x0 - s * 0.86) < 3; });
    return d.c.every(ct => ct.every(p => p.on && Math.abs(p.x / s - Math.round(p.x / s)) * s < 0.6 && Math.abs(p.y / s - Math.round(p.y / s)) * s < 0.6));
  }

  /* ---------- Detail stamps: small shapes placed by hand; one placed wholly inside a stroke cuts a hole ---------- */
  // unit shapes, 1 tall, pointing up, centred on the origin
  const STAMPS = {
    ball: { label: "Ball", nodes: () => { const r = 0.5, q = r * KAPPA; return [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => ({ x: dx * r, y: dy * r, in: [dx * r - dy * q, dy * r + dx * q], out: [dx * r + dy * q, dy * r - dx * q] })); } },
    tear: { label: "Teardrop", nodes: () => [
      { x: 0, y: 0.5, in: [-0.13, 0.32], out: [0.13, 0.32] },
      { x: 0.31, y: -0.19, in: [0.31, 0.02], out: [0.31, -0.36] },
      { x: 0, y: -0.5, in: [0.17, -0.5], out: [-0.17, -0.5] },
      { x: -0.31, y: -0.19, in: [-0.31, -0.36], out: [-0.31, 0.02] }] },
    diamond: { label: "Diamond", nodes: () => [{ x: 0, y: 0.5 }, { x: 0.3, y: 0 }, { x: 0, y: -0.5 }, { x: -0.3, y: 0 }].map(p => ({ ...p, in: null, out: null })) },
    spur: { label: "Spur", nodes: () => [
      { x: 0, y: 0.5, in: null, out: null },
      { x: 0.32, y: -0.5, in: [0.08, 0.05], out: null },
      { x: -0.32, y: -0.5, in: null, out: [-0.08, 0.05] }] },
    spark: { label: "Sparkle", nodes: () => [
      { x: 0, y: 0.5, in: [-0.04, 0.12], out: [0.04, 0.12] },
      { x: 0.4, y: 0, in: [0.1, 0.04], out: [0.1, -0.04] },
      { x: 0, y: -0.5, in: [0.04, -0.12], out: [-0.04, -0.12] },
      { x: -0.4, y: 0, in: [-0.1, -0.04], out: [-0.1, 0.04] }] },
    bar: { label: "Bar", nodes: () => { const w = 0.5, r = 0.11, q = r * KAPPA; return [
      { x: -w + r, y: r, in: [-w + r - q, r], out: null }, { x: w - r, y: r, in: null, out: [w - r + q, r] },
      { x: w, y: 0, in: [w, q], out: [w, -q] }, { x: w - r, y: -r, in: [w - r + q, -r], out: null },
      { x: -w + r, y: -r, in: null, out: [-w + r - q, -r] }, { x: -w, y: 0, in: [-w, -q], out: [-w, q] }]; } },
  };
  function stampContour(kind, x, y, size, angleDeg) {
    const t = -angleDeg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    const T = (px, py) => [x + (px * c - py * s) * size, y + (px * s + py * c) * size];
    const nodes = (STAMPS[kind] || STAMPS.ball).nodes().map(n => { const [nx, ny] = T(n.x, n.y); return { x: nx, y: ny, in: n.in && T(n.in[0], n.in[1]), out: n.out && T(n.out[0], n.out[1]) }; });
    return nodesToContour(clockwise(nodes), true);
  }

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
    const help = el("div", { class: "ed-help fine" });
    /* brush settings, remembered between sessions */
    const BR = Object.assign({ size: 60, nib: "round", angle: 35, taper: 40, smooth: 50 }, (() => { try { return JSON.parse(localStorage.getItem("tl-brush") || "{}"); } catch (e) { return {}; } })());
    const saveBR = () => { try { localStorage.setItem("tl-brush", JSON.stringify(BR)); } catch (e) { /* storage can be unavailable */ } };
    const bSize = el("input", { class: "input ed-num", type: "number", min: 4, max: 400, value: BR.size, title: "Brush size in font units" });
    const bNib = el("select", { class: "input sel-sm", title: "Round nib: even strokes, like a marker. Flat nib: thick and thin strokes, like a calligraphy pen." }, el("option", { value: "round" }, "Round"), el("option", { value: "flat" }, "Flat"));
    const bAngle = el("input", { class: "input ed-num", type: "number", min: -90, max: 90, value: BR.angle, title: "Flat nib angle in degrees" });
    const bTaper = el("input", { type: "range", min: 0, max: 100, value: BR.taper, title: "How much each stroke thins at its start and end" });
    const bSmooth = el("input", { type: "range", min: 0, max: 100, value: BR.smooth, title: "Evens out the wobble of your hand" });
    const angleLbl = el("label", {}, "Angle", bAngle);
    const brushBar = el("div", { class: "ed-metrics ed-brush" }, el("label", {}, "Size", bSize), el("label", {}, "Nib", bNib), angleLbl, el("label", {}, "Taper", bTaper), el("label", {}, "Smooth", bSmooth));
    bNib.value = BR.nib;
    const syncBrush = () => { BR.size = Math.max(4, Math.min(400, parseFloat(bSize.value) || 60)); BR.nib = bNib.value; BR.angle = parseFloat(bAngle.value) || 0; BR.taper = +bTaper.value; BR.smooth = +bSmooth.value; angleLbl.hidden = BR.nib !== "flat"; saveBR(); };
    [bSize, bNib, bAngle, bTaper, bSmooth].forEach(i => { i.onchange = syncBrush; i.oninput = syncBrush; });
    angleLbl.hidden = BR.nib !== "flat";
    const store = (k, def) => Object.assign(def, (() => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } })());
    const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage can be unavailable */ } };
    /* pixel settings */
    const PX = store("tl-pixel", { size: 100, shape: "square" });
    const pSize = el("input", { class: "input ed-num", type: "number", min: 10, max: 250, value: PX.size, title: "Pixel size in font units. 100 gives a 7-pixel cap height; 50 gives 14." });
    const pShape = el("select", { class: "input sel-sm", title: "Square pixels join into solid shapes; dots stay separate" }, el("option", { value: "square" }, "Square"), el("option", { value: "dot" }, "Dot"));
    pShape.value = PX.shape;
    const pixelBar = el("div", { class: "ed-metrics ed-brush" }, el("label", {}, "Pixel size", pSize), el("label", {}, "Pixel", pShape),
      btn("Pixelate letter", "Turn the letter's current outline into pixels on this grid", () => { const cells = cellsFromDrawing(D, PX.size, 0, 0); D.c = pixelContours(cells, PX); sel.clear(); commit(); }),
      btn("Width to grid", "Round the advance width to a whole number of pixels", () => { D.a = Math.max(PX.size, Math.round(D.a / PX.size) * PX.size); commit(); }));
    pSize.onchange = () => { PX.size = Math.max(10, Math.min(250, Math.round(parseFloat(pSize.value) || 100))); pSize.value = PX.size; keep("tl-pixel", PX); draw(); };
    pShape.onchange = () => { const old = { ...PX }; PX.shape = pShape.value; keep("tl-pixel", PX); if (D.c.length && isPixelDrawing(D, old)) { D.c = pixelContours(cellsFromDrawing(D, old.size, 0, 0), PX); commit(); } else draw(); };
    /* detail stamps */
    const SD = store("tl-stamp", { kind: "tear", size: 90, angle: 0 });
    const sKind = el("select", { class: "input sel-sm", title: "Detail shape" }, ...Object.entries(STAMPS).map(([k, v]) => el("option", { value: k }, v.label)));
    sKind.value = SD.kind;
    const sSize = el("input", { class: "input ed-num", type: "number", min: 5, max: 800, value: SD.size, title: "Size in font units (or drag while placing)" });
    const sAngle = el("input", { class: "input ed-num", type: "number", min: -180, max: 180, value: SD.angle, title: "Angle in degrees (or drag while placing)" });
    const stampBar = el("div", { class: "ed-metrics ed-brush" }, el("label", {}, "Detail", sKind), el("label", {}, "Size", sSize), el("label", {}, "Angle", sAngle));
    const syncStamp = () => { SD.kind = sKind.value; SD.size = Math.max(5, parseFloat(sSize.value) || 90); SD.angle = parseFloat(sAngle.value) || 0; keep("tl-stamp", SD); };
    [sKind, sSize, sAngle].forEach(i => { i.onchange = syncStamp; });
    /* Shape: whole-letter (or selection) warps and stroke weight, previewed live, applied in one step */
    const SH = { ...SHAPE0 };
    const SHAPE_UI = [["rotate", "Rotate", -180, 180, "°"], ["slant", "Slant", -30, 30, "°"], ["curve", "Curve", -100, 100, ""], ["bow", "Bow", -100, 100, ""], ["twist", "Twist", -180, 180, "°"], ["taper", "Taper", -90, 90, ""],
      ["top", "Top", -150, 150, ""], ["bottom", "Bottom", -150, 150, ""], ["left", "Left", -150, 150, ""], ["right", "Right", -150, 150, ""]];
    const SHAPE_TIPS = { rotate: "Turn the letter around its centre", slant: "Lean the letter from the baseline", curve: "Bend the letter up at the ends (or down)", bow: "Bend the letter sideways, like a bracket", twist: "Swirl the middle of the letter", taper: "Narrow the letter towards the top (or the bottom)",
      top: "Thicken (or thin) the strokes at the top", bottom: "Thicken (or thin) the strokes at the bottom", left: "Thicken (or thin) the strokes on the left", right: "Thicken (or thin) the strokes on the right" };
    let shapeBase = null, shapeOnly = null;
    const shapeInputs = {};
    const shapeLbl = ([k, l, lo, hi, u]) => { const v = el("span", { class: "ed-v" }, "0" + u), i = el("input", { type: "range", min: lo, max: hi, value: 0, title: SHAPE_TIPS[k] }); i.oninput = () => { SH[k] = +i.value; v.textContent = i.value + u; shapeLive(); }; i.ondblclick = () => { i.value = 0; i.oninput(); }; shapeInputs[k] = [i, v, u]; return el("label", { title: SHAPE_TIPS[k] }, el("span", {}, l, " ", v), i); };
    const shapeBar = el("div", { class: "ed-metrics ed-brush ed-shapebar" },
      el("span", { class: "ed-grp" }, "Shape"), ...SHAPE_UI.slice(0, 6).map(shapeLbl),
      el("span", { class: "ed-grp" }, "Stroke"), ...SHAPE_UI.slice(6).map(shapeLbl),
      btn("Apply", "Keep this shape", () => applyShape(), "btn sm"), btn("Cancel", "Go back to before", () => cancelShape()));
    const shapeBtn = el("button", { class: "btn ghost sm", "aria-pressed": "false", title: "Rotate, slant, curve, twist and taper the letter, or thicken its strokes at the top, bottom, left or right. Works on the selection if you have one." }, "Shape");
    shapeBtn.onclick = () => { const on = shapeBar.hidden; if (!on) applyShape(); shapeBar.hidden = !on; shapeBtn.setAttribute("aria-pressed", on); syncSub(); };
    function resetShapeUI() { for (const k of Object.keys(SH)) { SH[k] = 0; const [i, v, u] = shapeInputs[k]; i.value = 0; v.textContent = "0" + u; } }
    function shapeLive() {
      if (!shapeBase) {
        shapeBase = clone(D);
        shapeOnly = null;
        if (sel.size) { shapeOnly = new Set(); for (const k of sel) shapeOnly.add(+k.split(":")[0]); }
      }
      D = shapeDrawing(shapeBase, SH, shapeOnly, null); live();
    }
    function applyShape() {
      if (!shapeBase) return;
      const simp = root.TLEngine && root.TLEngine.simplifyCubic;
      D = shapeDrawing(shapeBase, SH, shapeOnly, simp); shapeBase = null; resetShapeUI(); sel.clear(); commit();
    }
    function cancelShape() { if (!shapeBase) return; D = shapeBase; shapeBase = null; resetShapeUI(); live(); }
    const sub = el("div", { class: "ed-sub" }, brushBar, pixelBar, stampBar, shapeBar);
    function syncSub() { sub.hidden = brushBar.hidden && pixelBar.hidden && stampBar.hidden && shapeBar.hidden; }
    const HELP = {
      select: "Select (V): click the outline to pick a whole shape, drag points and handles, drag empty space to box-select. With two or more points picked, drag the box corners to scale (Shift keeps proportions, Alt scales from the centre). Double-click a point: smooth or corner. Double-click the outline: add a point. Delete removes. Arrows nudge (Shift ×10). Space-drag pans, scroll zooms.",
      pen: "Pen (P): click for a corner, click and drag for a curve. Shift keeps lines and handles at 45°. Alt while dragging moves one handle only. Click the last point to make the next line straight, or drag it to re-pull its handle. Click the first point to close (drag it to shape the closing curve). Backspace or Cmd Z removes the last point. Enter or Esc stops.",
      pixel: "Pixel (X): click or drag on the grid to fill pixels; start on a filled one to erase. Pixel size sets the grid (100 gives a 7-pixel cap height). Square pixels join into solid shapes, dots stay separate. Pixelate letter turns any outline into pixels.",
      stamp: "Detail (D): click to place a detail, or click and drag to set its size and direction (Shift: 15° steps). Ball and teardrop make terminals, spurs and sparkles add flourishes, bars make inlines. A detail placed wholly inside a stroke cuts a hole instead.",
      brush: "Brush (B): draw freehand. Each stroke becomes an outline you can edit with Select. Round nib makes even strokes; Flat nib makes thick and thin strokes at the angle you set. With a stylus, pressing harder draws thicker. Overlapping strokes merge when you export."
    };
    wrap.append(
      el("div", { class: "ed-top" },
        el("div", { class: "ed-id" }, el("span", { class: "ed-ch" }, o.ch), el("div", {}, el("b", {}, o.name), el("div", { class: "fine" }, "Draw and shape"))),
        toolsSeg,
        shapeBtn,
        el("div", { class: "row tight" }, btn("Undo", "Undo (Cmd Z)", undo), btn("Redo", "Redo (Shift Cmd Z)", redo)),
        starter,
        el("label", { class: "tog" }, ghostCb, " Original"),
        el("div", { class: "row tight ed-shape" }, btn("Flip ↔", "Flip the selection (or the whole letter) horizontally", () => flip(0)), btn("Flip ↕", "Flip the selection (or the whole letter) vertically", () => flip(1))),
        el("div", { class: "ed-metrics" }, el("label", {}, "Width", fW), el("label", {}, "Left", fL), el("label", {}, "Right", fR)),
        o.autoSpace ? btn("Auto-space", "Set the sidebearings from the white inside the letter, matched to your n and H", () => { const d = o.autoSpace(clone(D)); if (d) { D = clone(d); commit(); } }) : null,
        btn("Reset glyph", "Go back to the original glyph", () => { if (o.onRevert) { const d = o.onRevert(); if (d) { D = clone(d); sel.clear(); commit(); } } }),
        btn("Done", "Close the editor (Esc)", close, "btn sm")),
      sub,
      el("div", { class: "ed-body" }, svg),
      el("div", { class: "ed-foot" }, preview,
        help,
        status));
    o.host.append(wrap);
    [["select", "Select"], ["pen", "Pen"], ["brush", "Brush"], ["pixel", "Pixel"], ["stamp", "Detail"]].forEach(([t, l]) => toolsSeg.append(el("button", { "aria-pressed": tool === t, "data-tool": t, onclick: () => setTool(t) }, l)));
    ghostCb.onchange = () => { showGhost = ghostCb.checked; draw(); };
    starter.onchange = () => { const s = o.starters.find(x => (x.id || x.ch) === starter.value); starter.value = ""; if (s) { const d = s.get(); if (d) { D = clone(d); sel.clear(); commit(); } } };
    const num = (inp, fn) => { inp.onchange = () => { const v = parseFloat(inp.value); if (!isNaN(v)) { fn(v); commit(); } }; };
    num(fW, v => { D.a = Math.max(0, Math.round(v)); });
    num(fL, v => { const b = box(); if (b) shiftAll(v - b.x0, true); });
    num(fR, v => { const b = box(); if (b) D.a = Math.round(b.x1 + v); });

    function setTool(t) { finishPen(false); applyShape(); tool = t; toolsSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === t)); svg.style.cursor = t === "select" ? "default" : "crosshair"; brushBar.hidden = t !== "brush"; pixelBar.hidden = t !== "pixel"; stampBar.hidden = t !== "stamp"; syncSub(); help.textContent = HELP[t]; draw(); }
    brushBar.hidden = pixelBar.hidden = stampBar.hidden = shapeBar.hidden = true; syncSub(); help.textContent = HELP.select;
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
      if (tool === "pixel") { // the pixel grid, from the baseline and the left sidebearing
        const s = PX.size, i0 = Math.floor(fx(0) / s), i1 = Math.ceil(fx(W) / s), j0 = Math.floor(fy(H) / s), j1 = Math.ceil(fy(0) / s);
        if ((i1 - i0) + (j1 - j0) < 600) {
          let d = "";
          for (let i = i0; i <= i1; i++) d += `M${sx(i * s)} 0V${H}`;
          for (let j = j0; j <= j1; j++) d += `M0 ${sy(j * s)}H${W}`;
          g.append(sv("path", { d, class: "ed-grid" }));
        }
      }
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
      if (pen && pen.nodes.length) {
        const last = pen.nodes[pen.nodes.length - 1], first = pen.nodes[0];
        // the next segment as it will be drawn, from the last point to the cursor
        if (pen.hover && !drag) { const c1 = last.out || [last.x, last.y], [hx, hy] = pen.hover, c2 = pen.hoverFirst && first.in ? first.in : [hx, hy]; g.append(sv("path", { d: `M${sx(last.x)} ${sy(last.y)}C${sx(c1[0])} ${sy(c1[1])} ${sx(c2[0])} ${sy(c2[1])} ${sx(hx)} ${sy(hy)}`, class: "ed-rubber" })); }
        if (last.out) { g.append(sv("line", { x1: sx(last.x), y1: sy(last.y), x2: sx(last.out[0]), y2: sy(last.out[1]), class: "ed-hline" })); g.append(sv("circle", { cx: sx(last.out[0]), cy: sy(last.out[1]), r: 4, class: "ed-off" })); }
        if (pen.hoverFirst) g.append(sv("circle", { cx: sx(first.x), cy: sy(first.y), r: 10, class: "ed-close" }));
      }
      if (stroke && stroke.pts.length) g.append(sv("path", { d: stroke.pts.map((p, i) => `${i ? "L" : "M"}${sx(p[0])} ${sy(p[1])}`).join(""), class: "ed-brush-live", "stroke-width": Math.max(1, BR.size * view.scale) }));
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
    function undo() { if (shapeBase) { cancelShape(); return; } if (pen) { penBack(); return; } if (hist.length < 2) return; future.push(hist.pop()); D = JSON.parse(hist[hist.length - 1]); sel.clear(); live(); }
    function redo() { if (pen || !future.length) return; const j = future.pop(); hist.push(j); D = JSON.parse(j); sel.clear(); live(); }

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
      applyShape();
      const [X, Y] = pos(e);
      if (spaceDown || e.button === 1) { drag = { kind: "pan", last: [X, Y] }; return; }
      if (tool === "pen") { penDown(X, Y, e); return; }
      if (tool === "brush") { stroke = { pts: [], pressure: e.pointerType === "pen" }; drag = { kind: "brush" }; brushAdd(e); return; }
      if (tool === "pixel") { pixelDown(X, Y); return; }
      if (tool === "stamp") { const x = fx(X), y = fy(Y), ct = stampContour(SD.kind, x, y, SD.size, SD.angle); D.c.push(ct); drag = { kind: "stamp", at: [x, y], start: [X, Y], ci: D.c.length - 1 }; live(); return; }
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
      if (tool === "pen" && pen && !drag) {
        const last = pen.nodes[pen.nodes.length - 1], first = pen.nodes[0];
        let x = fx(X), y = fy(Y);
        pen.hoverFirst = pen.nodes.length >= 2 && near(first, X, Y, 10);
        if (pen.hoverFirst) { x = first.x; y = first.y; } else if (e.shiftKey) [x, y] = constrain(last.x, last.y, x, y);
        pen.hover = [x, y]; svg.style.cursor = pen.hoverFirst ? "pointer" : "crosshair"; draw();
      }
      if (!drag) return;
      if (drag.kind === "pan") { view.ox += X - drag.last[0]; view.oy += Y - drag.last[1]; drag.last = [X, Y]; draw(); return; }
      if (drag.kind.startsWith("pen")) { penDrag(X, Y, e); return; }
      if (drag.kind === "brush") { brushAdd(e); return; }
      if (drag.kind === "pixel") { pixelMove(X, Y); return; }
      if (drag.kind === "stamp") {
        if (hyp(X - drag.start[0], Y - drag.start[1]) < 4) return;
        const [x0, y0] = drag.at, x = fx(X), y = fy(Y);
        let ang = Math.atan2(x - x0, y - y0) * 180 / Math.PI; if (e.shiftKey) ang = Math.round(ang / 15) * 15;
        const size = Math.max(5, 2 * hyp(x - x0, y - y0));
        D.c[drag.ci] = stampContour(SD.kind, x0, y0, size, ang); drag.size = size; drag.ang = ang; live(); return;
      }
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
      if (drag.kind.startsWith("pen")) { const d = drag; drag = null; penUp(d); return; }
      if (drag.kind === "brush") { drag = null; brushUp(); return; }
      if (drag.kind === "pixel" || drag.kind === "stamp") { const d = drag; drag = null; if (d.size) { sSize.value = Math.round(d.size); sAngle.value = Math.round(d.ang); syncStamp(); } commit(); return; }
      if (drag.kind === "marquee") {
        const [a, b] = [drag.start, drag.now], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
        if (x1 - x0 > 3 || y1 - y0 > 3) D.c.forEach((ct, ci) => ct.forEach((p, pi) => { const X = sx(p.x), Y = sy(p.y); if (X >= x0 && X <= x1 && Y >= y0 && Y <= y1) sel.add(`${ci}:${pi}`); }));
        drag = null; draw(); return;
      }
      const k = drag.kind; drag = null;
      if (k === "points" || k === "sb" || k === "scale") commit(); else draw();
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
    // While drawing, the pen keeps its own anchors { x, y, in, out } (handles in font units, or null) and rebuilds the
    // contour from them on every change, so handles can never fall out of their pairs.
    const near = (p, X, Y, r = 9) => !!p && hyp(sx(p.x) - X, sy(p.y) - Y) < r;
    function constrain(ax, ay, x, y) { // Shift: 45° steps from (ax, ay)
      const dx = x - ax, dy = y - ay, a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const ux = Math.cos(a), uy = Math.sin(a), d = dx * ux + dy * uy;
      return [ax + ux * d, ay + uy * d];
    }
    function penSync() { const ct = nodesToContour(pen.nodes, false), i = D.c.indexOf(pen.ct); if (i < 0) D.c.push(ct); else D.c[i] = ct; pen.ct = ct; }
    function penDown(X, Y, e) {
      let x = fx(X), y = fy(Y);
      if (pen) {
        const nodes = pen.nodes, first = nodes[0], last = nodes[nodes.length - 1];
        if (nodes.length >= 2 && near(first, X, Y, 10)) { drag = { kind: "penClose", start: [X, Y] }; return; }
        if (near(last, X, Y)) { drag = { kind: "penLast", start: [X, Y] }; return; }
        if (e.shiftKey) [x, y] = constrain(last.x, last.y, x, y);
      }
      x = Math.round(x); y = Math.round(e.shiftKey ? y : snapY(y));
      if (!pen) pen = { nodes: [], ct: null };
      const nd = { x, y, in: null, out: null };
      pen.nodes.push(nd); pen.hover = null; penSync();
      drag = { kind: "penNew", node: nd, start: [X, Y] };
      live();
    }
    function pullHandle(nd, X, Y, e) {
      let hx = fx(X), hy = fy(Y);
      if (e.shiftKey) [hx, hy] = constrain(nd.x, nd.y, hx, hy);
      return [Math.round(hx), Math.round(hy)];
    }
    function penDrag(X, Y, e) {
      if (!drag.moved && hyp(X - drag.start[0], Y - drag.start[1]) < 3) return;
      drag.moved = true;
      const nodes = pen.nodes;
      if (drag.kind === "penNew") { // drag out a curve: the outgoing handle follows the cursor, the incoming one mirrors it (Alt: only the outgoing one moves)
        const nd = drag.node; nd.out = pullHandle(nd, X, Y, e);
        if (!e.altKey) nd.in = [2 * nd.x - nd.out[0], 2 * nd.y - nd.out[1]];
      } else if (drag.kind === "penLast") { // re-pull the last point's outgoing handle only
        const nd = nodes[nodes.length - 1]; nd.out = pullHandle(nd, X, Y, e);
      } else if (drag.kind === "penClose") { // shape the closing curve from the first point
        const f = nodes[0], h = pullHandle(f, X, Y, e);
        f.in = [2 * f.x - h[0], 2 * f.y - h[1]];
        if (!e.altKey) f.out = h;
        pen.closePreview = true;
      }
      penSync();
      if (drag.kind === "penClose") { const i = D.c.indexOf(pen.ct); D.c[i] = pen.ct = nodesToContour(nodes, true); }
      live();
    }
    function penUp(d) {
      if (!pen) return;
      const nodes = pen.nodes;
      if (d.kind === "penClose") { finishPen(true); return; }
      if (d.kind === "penLast" && !d.moved) nodes[nodes.length - 1].out = null; // click the last point: the next line starts straight
      penSync(); commit();
    }
    function penBack() { // remove the last point while drawing
      if (!pen) return;
      pen.nodes.pop();
      if (!pen.nodes.length) { const i = D.c.indexOf(pen.ct); if (i >= 0) D.c.splice(i, 1); pen = null; commit(); return; }
      penSync(); commit();
    }
    function finishPen(closed) {
      if (!pen) return;
      const p = pen; pen = null;
      const i = D.c.indexOf(p.ct);
      if (p.nodes.length < 2) { if (i >= 0) D.c.splice(i, 1); }
      else {
        if (!closed) { p.nodes[p.nodes.length - 1].out = null; p.nodes[0].in = null; } // a font outline always closes: stopping early closes it with a straight line
        const ct = nodesToContour(p.nodes, true);
        if (i >= 0) D.c[i] = ct; else D.c.push(ct);
      }
      svg.style.cursor = tool === "select" ? "default" : "crosshair";
      commit();
    }

    /* ---------- brush ---------- */
    // A freehand stroke is smoothed, resampled, given a width (nib, pressure, taper), then cut into short pieces that
    // can't fold over themselves. All pieces wind the same way, so they fill together here and merge into one outline
    // on export, where overlaps are removed.
    let stroke = null;
    function brushAdd(e) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of evs.length ? evs : [e]) {
        const [X, Y] = pos(ev), x = fx(X), y = fy(Y), last = stroke.pts[stroke.pts.length - 1];
        if (last && hyp(x - last[0], y - last[1]) < 1.5) continue;
        stroke.pts.push([x, y, ev.pressure || 0.5]);
      }
      draw();
    }
    function brushUp() {
      const s = stroke; stroke = null;
      let cts = s && s.pts.length ? strokeToContours(s.pts, s.pressure, BR) : [];
      // fewer, cleaner points to edit afterwards (the engine's simplifier keeps corners and extremes)
      const simp = root.TLEngine && root.TLEngine.simplifyCubic;
      if (simp && cts.length) cts = simp(cts, Math.max(1.5, BR.size * 0.025));
      if (cts.length) { D.c.push(...cts); sel.clear(); commit(); } else draw();
    }

    /* ---------- pixel ---------- */
    let cells = null;
    const cellAt = (X, Y) => [Math.floor(fx(X) / PX.size), Math.floor(fy(Y) / PX.size)];
    function pixelDown(X, Y) {
      if (D.c.length && !isPixelDrawing(D, PX) && !confirm("Turn this letter into pixels on the grid? Its outline is replaced by the pixels it covers. (Undo brings it back.)")) return;
      cells = cellsFromDrawing(D, PX.size, 0, 0);
      const [i, j] = cellAt(X, Y);
      drag = { kind: "pixel", paint: !cells.has(cellKey(i, j)), last: [i, j] };
      setCell(i, j);
      D.c = pixelContours(cells, PX); live();
    }
    function setCell(i, j) { if (drag.paint) cells.add(cellKey(i, j)); else cells.delete(cellKey(i, j)); }
    function pixelMove(X, Y) {
      const [i, j] = cellAt(X, Y), [li, lj] = drag.last;
      if (i === li && j === lj) return;
      const n = Math.max(Math.abs(i - li), Math.abs(j - lj)); // every cell along the way, so fast drags leave no gaps
      for (let k = 1; k <= n; k++) setCell(Math.round(li + (i - li) * k / n), Math.round(lj + (j - lj) * k / n));
      drag.last = [i, j];
      D.c = pixelContours(cells, PX); live();
    }

    /* ---------- keys ---------- */
    function onKey(e) {
      if (e.target.matches("input, select, textarea")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === " ") { spaceDown = true; svg.style.cursor = "grab"; e.preventDefault(); return; }
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); sel.clear(); D.c.forEach((ct, ci) => ct.forEach((_, pi) => sel.add(`${ci}:${pi}`))); draw(); return; }
      if (e.key === "Escape") { if (pen) finishPen(false); else if (sel.size) { sel.clear(); draw(); } else close(); return; }
      if (e.key === "v" || e.key === "V") setTool("select");
      if (e.key === "p" || e.key === "P") setTool("pen");
      if (e.key === "b" || e.key === "B") setTool("brush");
      if (e.key === "x" || e.key === "X") setTool("pixel");
      if (e.key === "d" || e.key === "D") setTool("stamp");
      if (pen && e.key === "Enter") { e.preventDefault(); finishPen(false); return; }
      if (pen && (e.key === "Backspace" || e.key === "Delete")) { e.preventDefault(); penBack(); return; }
      if ((e.key === "Backspace" || e.key === "Delete") && sel.size) { e.preventDefault(); deleteSelected(); return; }
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (arrows[e.key] && sel.size) {
        e.preventDefault(); const m = e.shiftKey ? 10 : 1, [dx, dy] = arrows[e.key];
        const moved = new Set();
        for (const k of sel) { const [ci, pi] = k.split(":").map(Number), ct = D.c[ci], p = ct[pi], n = ct.length; const group = [p]; if (p.on) { const a = ct[(pi - 1 + n) % n], b = ct[(pi + 1) % n]; if (!a.on) group.push(a); if (!b.on) group.push(b); } for (const q of group) if (!moved.has(q)) { q.x += dx * m; q.y += dy * m; moved.add(q); } }
        commit();
      }
    }
    function onKeyUp(e) { if (e.key === " ") { spaceDown = false; svg.style.cursor = tool === "select" ? "default" : "crosshair"; } }
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKeyUp);
    const ro = new ResizeObserver(() => { view = null; draw(); }); ro.observe(svg);

    function close() { finishPen(false); applyShape(); document.removeEventListener("keydown", onKey); document.removeEventListener("keyup", onKeyUp); ro.disconnect(); wrap.remove(); o.onClose && o.onClose(); }
    requestAnimationFrame(() => { fit(); draw(); });
    return { close, previewEl: preview, setGhost(g) { o.ghost = g; draw(); } };
  }
  root.TLEditor = { open, strokeToContours, nodesToContour, shapeDrawing, cellsFromDrawing, traceCells, pixelContours, isPixelDrawing, stampContour, inkSides, STAMPS };
})(typeof self !== "undefined" ? self : this);
