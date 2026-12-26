(function (root) {
  'use strict';
  const RE = /^TS-([A-Z]{2})(\d{2})(\d{2})([A-Z]*)$/;
  const coreOf = c => c.replace(/-R$/, '');
  function shapeOf(code, info) {
    const i = info && info[code]; if (i && (i.kind || i.od)) return { kind: i.kind || '', od: i.od || null, len: i.len || null, by: 'hand' };
    const m = code.match(RE); return m ? { kind: m[1], size: m[2] + m[3], od: +m[3], by: 'code' } : null;
  }
  function likeness(a, b, info) {
    if (coreOf(a) === coreOf(b)) return 3;
    const x = shapeOf(a, info), y = shapeOf(b, info); if (!x || !y || !x.od || !y.od) return 0;
    if (Math.abs(x.od - y.od) >= 1 || (x.size && y.size && x.size !== y.size)) return 0;
    if (x.len && y.len && Math.abs(x.len - y.len) > Math.max(x.len, y.len) * 0.15) return 0;
    return x.kind && x.kind === y.kind ? 2 : 1;
  }
  const LIKE = ['', '寸法が同じ・形は別', '形と寸法が同じ', '図面番号が同じ'];
  function cheaper(D, info, no) {
    const codes = Object.keys(D.parts), key = {}, out = []; const put = (k, c) => (key[k] ||= []).push(c);
    codes.forEach(c => { put('c' + coreOf(c), c); const s = shapeOf(c, info); if (s && s.od) for (const d of [-1, 0, 1]) put('o' + (Math.round(s.od) + d), c); });
    codes.forEach(c => {
      const s = shapeOf(c, info), near = new Set([...(key['c' + coreOf(c)] || []), ...(s && s.od ? key['o' + Math.round(s.od)] || [] : [])]); near.delete(c);
      const price = D.parts[c], qty = (D.partQty && D.partQty[c]) || 0;
      const cands = [...near].map(k => ({ code: k, price: D.parts[k], like: likeness(c, k, info), no: !!(no && no[c + '|' + k]) })).filter(k => k.like && k.price < price * 0.99)
        .map(k => ({ ...k, diff: price - k.price, year: (price - k.price) * qty })).sort((a, b) => a.no - b.no || b.like - a.like || a.price - b.price);
      if (cands.length) out.push({ code: c, price, qty, cands });
    });
    const top = x => { const k = x.cands.find(q => !q.no); return k ? k.year + (k.like > 1 ? 1e12 : 0) : -1; };
    return out.sort((a, b) => top(b) - top(a) || b.price - a.price);
  }
  const sum = a => a.reduce((s, x) => s + x, 0);
  function windowOf(data, opt) {
    const n = data.periods.length, len = data.periods[0].length, m = Math.min(12, Math.max(1, opt.months || 12));
    if (len === 4) return { kind: 'year', cur: v => v[n - 1] * 12 / m, prev: v => v[n - 2], series: v => v.map((x, i) => i === n - 1 ? x * 12 / m : x), label: `${data.periods[n - 1]}年${m < 12 ? `（${m}か月分を1年に直した値）` : ''}と${data.periods[n - 2]}年`, year: 1 };
    if (n >= 24) { const w = Math.floor(n / 12); return { kind: 'm12', cur: v => sum(v.slice(-12)), prev: v => sum(v.slice(-24, -12)), series: v => Array.from({ length: w }, (_, i) => sum(v.slice(n - 12 * (w - i), n - 12 * (w - i - 1)))), label: '直近12か月と、その前の12か月', year: 1 }; }
    if (n >= 15 && len === 7) return { kind: 'yoy3', cur: v => sum(v.slice(-3)), prev: v => sum(v.slice(-15, -12)), series: v => v, label: '直近3か月と、前の年の同じ3か月', year: 4 };
    const k = Math.min(3, Math.floor(n / 2)); return { kind: 'last', cur: v => sum(v.slice(-k)), prev: v => sum(v.slice(-2 * k, -k)), series: v => v, label: `直近${k}か月と、その前の${k}か月`, year: 12 / k };
  }
  const man = v => { const a = Math.round(Math.abs(v) / 1e4); return (v < 0 ? '−' : '') + (a >= 1e4 ? (Math.floor(a / 1e4) + '億' + (a % 1e4 ? (a % 1e4).toLocaleString('ja-JP') + '万' : '')) : a.toLocaleString('ja-JP') + '万') + '円'; };
  function runOfTrend(s) { let up = 0, down = 0; for (let i = s.length - 1; i > 0 && s[i] > s[i - 1]; i--) up++; for (let i = s.length - 1; i > 0 && s[i] < s[i - 1]; i--) down++; return { up, down }; }
  function salesView(data, opt) {
    const o = { ratio: 1.5, line: 5e7, months: 12, ...opt }, W = windowOf(data, o);
    const rows = data.rows.map(r => {
      const cur = W.cur(r.v), prev = W.prev(r.v), d = cur - prev, x = prev > 0 ? cur / prev : null, yr = cur * W.year, yp = prev * W.year, s = W.series(r.v), t = runOfTrend(s), long = W.kind === 'year' || W.kind === 'm12', notes = [];
      let state = 'flat';
      if (cur <= 0 && prev > 0) { state = 'stop'; notes.push(`${man(prev)}から0円。注文が止まっている`); }
      else if (prev <= 0 && cur > 0) { state = 'new'; notes.push(!long ? `前の期間は0円。今は${man(cur)}` : s.slice(0, -1).some(q => q > 0) ? `取引が戻った。${man(cur)}` : `新しい取引。${man(cur)}`); }
      else if (x != null && x >= o.ratio) { state = 'up'; notes.push(`${x.toFixed(1)}倍に増えた。${man(prev)}→${man(cur)}`); }
      else if (x != null && x <= 1 / o.ratio) { state = 'down'; notes.push(`${Math.round((1 - x) * 100)}%減った。${man(prev)}→${man(cur)}`); }
      if (yp < o.line && yr >= o.line) notes.push(`${W.year > 1 ? '1年に直すと' : ''}${man(o.line)}を超えた`);
      else if (yr < o.line && d > 0 && yr + d * W.year >= o.line) notes.push(`同じだけ伸びると、次で${man(o.line)}を超える`);
      if (long && t.up >= 2) notes.push(`${t.up}年続けて増えている`); if (long && t.down >= 2 && state !== 'stop') notes.push(`${t.down}年続けて減っている`);
      return { name: r.name, cur, prev, d, x, state, notes, s, up: t.up, down: t.down, yr };
    });
    const total = { cur: sum(rows.map(r => r.cur)), prev: sum(rows.map(r => r.prev)) };
    const grow = rows.filter(r => r.d > 0 && r.notes.length).sort((a, b) => b.d - a.d), lose = rows.filter(r => r.d < 0 && r.notes.length).sort((a, b) => a.d - b.d);
    const season = [];
    if (data.periods[0].length === 7 && data.periods.length >= 24) {
      const all = data.periods.map((p, i) => ({ y: p.slice(0, 4), m: +p.slice(5), v: sum(data.rows.map(r => r.v[i])) })), by = {}; all.forEach(a => (by[a.y] ||= []).push(a));
      const full = Object.values(by).filter(l => l.length === 12); if (full.length >= 2) for (let m = 1; m <= 12; m++) { const k = full.map(l => l.find(a => a.m === m).v / (sum(l.map(a => a.v)) / 12)); if (k.every(q => q >= 1.25)) season.push({ m, up: true, k: sum(k) / k.length }); if (k.every(q => q <= 0.75)) season.push({ m, up: false, k: sum(k) / k.length }); }
    }
    return { label: W.label, rows: rows.sort((a, b) => b.cur - a.cur), grow, lose, total, season };
  }
  root.Extra = { shapeOf, likeness, LIKE, cheaper, salesView, man };
  if (typeof module !== 'undefined') module.exports = root.Extra;
})(typeof window !== 'undefined' ? window : globalThis);
