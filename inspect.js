(function (root) {
  'use strict';
  const W = 320, H = 240;
  function shrink(a, k) {
    const w = Math.floor(a.w / k), h = Math.floor(a.h / k), d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += a.d[(y * k + j) * a.w + x * k + i]; d[y * w + x] = s / (k * k); }
    return { w, h, d };
  }
  function blur(a, r) {
    const { w, h } = a, t = new Float32Array(w * h), o = new Float32Array(w * h), n = 2 * r + 1;
    for (let y = 0; y < h; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a.d[y * w + Math.min(w - 1, Math.max(0, i))]; for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += a.d[y * w + Math.min(w - 1, x + r + 1)] - a.d[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[Math.min(h - 1, Math.max(0, i)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    return { w, h, d: o };
  }
  function prep(a) {
    const s = blur(a, 1), m = blur(a, 40), d = new Float32Array(a.w * a.h); let v = 0;
    for (let i = 0; i < d.length; i++) { d[i] = s.d[i] - m.d[i]; v += d[i] * d[i]; }
    const k = 32 / Math.max(6, Math.sqrt(v / d.length)); for (let i = 0; i < d.length; i++) d[i] = Math.max(-110, Math.min(110, d[i] * k));
    return { w: a.w, h: a.h, d };
  }
  function move(a, dx, dy, deg) {
    const { w, h } = a, o = new Float32Array(w * h), c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), cx = w / 2, cy = h / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x - cx - dx, v = y - cy - dy, px = c * u + s * v + cx, py = -s * u + c * v + cy, x0 = Math.floor(px), y0 = Math.floor(py);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { o[y * w + x] = NaN; continue; }
      const fx = px - x0, fy = py - y0, i = y0 * w + x0; o[y * w + x] = (a.d[i] * (1 - fx) + a.d[i + 1] * fx) * (1 - fy) + (a.d[i + w] * (1 - fx) + a.d[i + w + 1] * fx) * fy;
    }
    return { w, h, d: o };
  }
  function corr(a, b, dx, dy, step) {
    const { w, h } = a; let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y += step) for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x += step) { const p = a.d[y * w + x], q = b.d[(y - dy) * w + x - dx]; if (p !== p || q !== q) continue; n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; }
    if (n < w * h * 0.4 / (step * step)) return -1; const va = aa - sa * sa / n, vb = bb - sb * sb / n; return va > 0 && vb > 0 ? (ab - sa * sb / n) / Math.sqrt(va * vb) : -1;
  }
  function align(a, b) {
    const a4 = shrink(a, 4), b4 = shrink(b, 4); let best = { s: -2 };
    for (let deg = -6; deg <= 6; deg += 2) { const r = deg ? move(b4, 0, 0, deg) : b4; for (let dy = -9; dy <= 9; dy++) for (let dx = -12; dx <= 12; dx++) { const s = corr(a4, r, dx, dy, 1); if (s > best.s) best = { s, dx: dx * 4, dy: dy * 4, deg }; } }
    const a2 = shrink(a, 2), b2 = shrink(b, 2); let c = { s: -2 };
    for (let deg = best.deg - 1.5; deg <= best.deg + 1.5; deg += 0.5) { const r = move(b2, 0, 0, deg); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = best.dx / 2 + dx, Y = best.dy / 2 + dy, s = corr(a2, r, X, Y, 1); if (s > c.s) c = { s, dx: X * 2, dy: Y * 2, deg }; } }
    let f = { s: -2 }; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const e of [-0.25, 0, 0.25]) { const m = move(b, c.dx + dx, c.dy + dy, c.deg + e), s = corr(a, m, 0, 0, 2); if (s > f.s) f = { s, dx: c.dx + dx, dy: c.dy + dy, deg: c.deg + e, img: m }; }
    return f;
  }
  function gapTo(a, b, r) {
    const { w, h } = a, o = new Float32Array(w * h), side = (d, f) => { const t = new Float32Array(w * h), u = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = d[y * w + x]; for (let i = -r; i <= r; i++) { const q = d[y * w + Math.min(w - 1, Math.max(0, x + i))]; if (q === q) v = v === v ? f(v, q) : q; } t[y * w + x] = v; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = t[y * w + x]; for (let i = -r; i <= r; i++) { const q = t[Math.min(h - 1, Math.max(0, y + i)) * w + x]; if (q === q) v = v === v ? f(v, q) : q; } u[y * w + x] = v; } return u; };
    const lo = side(b.d, Math.min), hi = side(b.d, Math.max), la = side(a.d, Math.min), ha = side(a.d, Math.max);
    for (let i = 0; i < o.length; i++) { const p = a.d[i], q = b.d[i]; o[i] = p !== p || q !== q ? 0 : Math.max(0, lo[i] - p, p - hi[i], la[i] - q, q - ha[i]); }
    return o;
  }
  function blobs(d, w, h, th) {
    const on = new Uint8Array(w * h), out = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (d[(y + j) * w + x + i] > th) n++; if (n >= 6) on[y * w + x] = 1; }
    for (let i = 0; i < on.length; i++) if (on[i] === 1) { const st = [i]; on[i] = 2; let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; while (st.length) { const k = st.pop(), x = k % w, y = (k - x) / w; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && on[Y * w + X] === 1) { on[Y * w + X] = 2; st.push(Y * w + X); } } } out.push({ n, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }); }
    return out.sort((a, b) => b.n - a.n);
  }
  const TH = 26, BASE = 26, STRICT = { easy: 2.2, mid: 1, hard: 0.55 };
  function noise(refs) { let m = 0; if (refs.length < 2) return 0; refs.forEach((r, i) => { const o = refs.filter((_, j) => j !== i), s = score(o, r); m = Math.max(m, s.size); }); return m; }
  function score(refs, img) {
    let min = null, best = null;
    refs.forEach(r => { const a = align(r, img), g = gapTo(r, a.img, 2); if (!best || a.s > best.s) best = { ...a }; if (!min) min = { g, a }; else { const t = (min.list ||= [min]); t.push({ g, a }); } });
    const list = min.list || [min], one = list.map(q => ({ q, b: blobs(q.g, W, H, TH) })).sort((x, y) => (x.b[0] ? x.b[0].n : 0) - (y.b[0] ? y.b[0].n : 0))[0];
    return { size: one.b[0] ? one.b[0].n : 0, blobs: one.b, match: one.q.a.s, at: { dx: one.q.a.dx, dy: one.q.a.dy, deg: one.q.a.deg } };
  }
  function judge(refs, img, level, known) {
    const s = score(refs, img), limit = Math.max(BASE, (known ?? noise(refs)) * 1.4) * (STRICT[level] || 1);
    if (s.match < 0.35) return { ok: false, far: true, limit, ...s };
    return { ok: s.size <= limit, far: false, limit, ...s, blobs: s.blobs.filter(b => b.n > limit * 0.5).slice(0, 5) };
  }
  function fromRGBA(px, w, h) { const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114; return { w, h, d }; }
  root.Inspect = { W, H, prep, align, judge, noise, score, fromRGBA };
  if (typeof module !== 'undefined') module.exports = root.Inspect;
})(typeof window !== 'undefined' ? window : globalThis);
