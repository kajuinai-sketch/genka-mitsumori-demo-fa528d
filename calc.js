(function (root) {
  'use strict';
  const EPS = 1e-6;
  const CHARGE = 60, PACK_RATE = 1.2, SCRAP = 1.05, FREIGHT = 0.05, PACK_MAT = 10, KILN = 9000, HANGER = 200, DAYS = 240, LONG = 2000;
  const PROCS = [['cut', '切断', 'p1'], ['chamfer', '面取り', 'p2'], ['bendS', '曲げ（小径）', 'p3'], ['bendL', '曲げ（大径）', 'p4'], ['weldA', 'CO2溶接（仮付けなし）', 'p5'], ['weldB', 'CO2溶接（仮付けあり）', 'p6'], ['tig', 'TIG溶接', 'p7'], ['ro', 'ろう付け', 'p8'], ['leak', 'リーク検査', 'p9'], ['kiln', 'パーカー', 'p10'], ['paint', '塗装', 'p11']];
  const HOW = { co2: { name: 'CO2溶接', pick: 'CO2溶接' },
    tig2: { name: 'TIG溶接', pick: 'TIG溶接（両端同時）', main: 'tig', tack: 'tigTack', proc: 'tig', times: n => Math.ceil(n / 2) },
    tig: { name: 'TIG溶接', pick: 'TIG溶接（1か所ずつ）', main: 'tigOne', tack: 'tigOneTack', proc: 'tig', times: n => n },
    ro: { name: 'ろう付け', pick: 'ろう付け', main: 'ro', tack: 'roTack', proc: 'ro', times: n => n } };
  function lookup(table, od, len, bends) {
    if (table.list) {
      const h = table.list.find(x => Math.abs(x.od - od) < 0.05);
      return h ? { v: h.v, ref: h.ref, sheet: table.sheet } : { v: null, why: '外径の欄なし' };
    }
    const g = bends == null ? table.groups[0] : table.groups.find(x => x.bends === bends);
    if (!g) return { v: null, why: bends + '回曲げの表なし' };
    const ci = g.cols.findIndex(c => c >= od - EPS), row = g.rows.find(r => r.max >= len - EPS);
    if (ci < 0 || !row) return { v: null, why: '表の範囲外' };
    const cell = row.cells[ci];
    return cell ? { v: cell.v, ref: cell.ref, sheet: table.sheet, col: g.cols[ci], row: row.max }
                : { v: null, why: '空欄', col: g.cols[ci], row: row.max, sheet: table.sheet };
  }
  const estCache = new Map();
  function points(table) {
    const out = [];
    (table.groups || []).forEach(g => {
      const seen = new Set();
      g.rows.forEach(r => r.cells.forEach((c, i) => {
        if (!c || seen.has(c.ref)) return;
        seen.add(c.ref);
        out.push({ od: g.cols[i], len: r.max, b: g.bends || 0, v: c.v, ref: c.ref });
      }));
    });
    return out;
  }
  function fit(pts) {
    const X = pts.map(p => [1, p.b, p.len / 1000, p.od / 10]), y = pts.map(p => p.v), n = 4;
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) =>
      j < n ? X.reduce((s, x) => s + x[i] * x[j], 0) + (i === j ? 1e-6 : 0) : X.reduce((s, x, k) => s + x[i] * y[k], 0)));
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
    }
    return A.map((r, i) => r[n] / r[i]);
  }
  const line = (w, q) => w[0] + w[1] * q.b + w[2] * q.len / 1000 + w[3] * q.od / 10;
  const dist = (p, q) => Math.hypot((p.b - q.b) / 1, (p.len - q.len) / 600, (p.od - q.od) / 8);
  function near4(pts, q) {
    const nb = [];
    for (const p of pts) {
      const d = dist(p, q);
      if (nb.length < 4 || d < nb[nb.length - 1].d) { nb.push({ p, d }); nb.sort((a, b) => a.d - b.d); if (nb.length > 4) nb.pop(); }
    }
    return nb;
  }
  function raw(pts, w, q) {
    const nb = near4(pts, q), sw = nb.reduce((s, x) => s + 1 / (x.d + 0.3), 0);
    return Math.max(0.05, line(w, q) + nb.reduce((s, x) => s + (x.p.v - line(w, x.p)) / (x.d + 0.3), 0) / sw);
  }
  function cellsOf(table) {
    const out = [];
    table.groups.forEach(g => g.rows.forEach(r => g.cols.forEach((od, i) => out.push({ od, len: r.max, b: g.bends || 0, c: r.cells[i] }))));
    return out;
  }
  function smooth(pts, w, cells, q, hideRef, cache) {
    let lo = 0, hi = Infinity;
    cells.forEach((k, i) => {
      const le = k.od <= q.od && k.len <= q.len && k.b <= q.b, ge = k.od >= q.od && k.len >= q.len && k.b >= q.b;
      if (!le && !ge) return;
      const v = cache[i] ??= (k.c && k.c.ref !== hideRef ? k.c.v : raw(pts, w, k));
      if (le && v > lo) lo = v; if (ge && v < hi) hi = v;
    });
    return (lo + hi) / 2;
  }
  function modelOf(table) {
    if (!estCache.has(table)) { const pts = points(table); estCache.set(table, { pts, w: fit(pts), cells: cellsOf(table), cache: [] }); }
    return estCache.get(table);
  }
  function errorOf(table) {
    const m = modelOf(table);
    if (!m.err) {
      const e = m.pts.map(p => { const o = m.pts.filter(x => x !== p); return Math.abs(smooth(o, fit(o), m.cells, p, p.ref, []) - p.v); }).sort((a, b) => a - b);
      m.err = { n: e.length, mae: e.reduce((s, x) => s + x, 0) / e.length, p80: e[Math.floor(e.length * 0.8)] };
    }
    return m.err;
  }
  function estimate(table, od, len, bends) {
    const g = table.groups.find(x => (x.bends || 0) === (bends || 0)) || table.groups[0], m = modelOf(table);
    const col = g.cols.find(c => c >= od - EPS), row = g.rows.find(r => r.max >= len - EPS);
    if (m.pts.length < 8 || col == null || !row) return null;
    const q = { od: col, len: row.max, b: bends || 0 }, nb = near4(m.pts, q);
    return { v: Math.round(smooth(m.pts, m.w, m.cells, q, null, m.cache) * 100) / 100, used: nb.map(x => x.p), far: nb[0].d > 1.5, sheet: table.sheet };
  }
  function timeFor(table, od, len, bends) { return { ...timeAt(table, od, len, bends), at: { od, len, bends: bends || 0 } }; }
  function timeAt(table, od, len, bends) {
    const h = lookup(table, od, len, bends);
    if (h.v != null) return { min: h.v, src: 'table', ref: h.sheet + ' ' + h.ref, table: table.name };
    const e = /空欄/.test(h.why) ? estimate(table, od, len, bends) : null;
    if (e) { const er = errorOf(table); return { min: e.v, src: 'estimate', ref: h.sheet, table: table.name, err: er.mae, n: er.n, used: e.used, far: e.far }; }
    return { min: null, src: 'none', ref: table.sheet, table: table.name, why: h.why };
  }
  const pipeWeight = p => (p.od - p.t) * p.t * 0.02466 * 0.001 * p.len;
  function cost(x) {
    const p = x.pipe, material = pipeWeight(p) * SCRAP * p.price * (p.n || 1);
    const parts = x.parts.reduce((s, i) => s + i.n * i.price, 0) + (x.paintMat || 0);
    const sum = g => x.lines.filter(l => l.group === g && l.counted !== false && l.min != null)
      .reduce((s, l) => s + l.min * (l.charge || CHARGE), 0);
    const packing = x.packing.min * (x.packing.charge || CHARGE) * PACK_RATE;
    const kiln = x.kiln.n ? x.kiln.cost / x.kiln.n : 0;
    const paint = x.hanger.n * x.hanger.cost * (x.hanger.rate || 1);
    const proc1 = sum('proc1'), weld = sum('proc2'), base = material + parts + proc1 + weld + packing + kiln + paint;
    const freight = base * (x.freight ?? FREIGHT) + (x.pack ?? PACK_MAT), safety = base * (x.safety || 0);
    return { material, parts, proc1, weld, packing, kiln, paint, base, freight, safety, total: base + freight + safety };
  }
  function fromSheet(it) {
    const conv = (l, group) => ({ group, label: l.label, min: l.min, charge: l.charge, counted: l.amount != null, src: 'sheet', ref: l.ref });
    const plain = it.hanger.n * it.hanger.cost;
    return {
      pipe: { ...it.pipe }, parts: it.parts.map(p => ({ ...p })), paintMat: it.paintMat,
      lines: [...it.proc1.map(l => conv(l, 'proc1')), ...it.proc2.map(l => conv(l, 'proc2'))],
      packing: { ...it.packing }, kiln: { ...it.kiln },
      hanger: { cost: it.hanger.cost, n: it.hanger.n, rate: plain ? it.hanger.amount / plain : 1 },
      freight: it.freight, pack: it.pack, safety: it.safety
    };
  }
  const r2 = v => Math.round(v * 100) / 100;
  function bendTable(T, od, R) { return od <= 25.4 + EPS ? T.bendS : (R && R <= od * 1.2 ? T.bendT : T.bendL); }
  const needR = (T, od) => bendTable(T, od, 1) !== bendTable(T, od, 1e9);
  function autoTimes(T, pipe, spec, tack) {
    const { od, len } = pipe, o = {};
    o.cut = timeFor(len > LONG ? T.cutLong : T.cut, od, len);
    o.chamfer = timeFor(od <= 25.4 + EPS ? T.chamfer : T.chamferSemi, od, len);
    if (spec.bends) o.bend = { ...timeFor(bendTable(T, od, spec.R), od, len, spec.bends), proc: od <= 25.4 + EPS ? 'bendS' : 'bendL' };
    o.welds = spec.welds.map(w => {
      const k = HOW[w.how];
      if (k && k.main) {
        const m = k.times(w.n), all = t => ({ ...t, per: m, min: t.min == null ? null : t.min * m });
        return { ...all(timeFor(T[k.main], w.od, len)), n: w.n, od: w.od, proc: k.proc, tack: all(timeFor(T[k.tack], w.od, len)) };
      }
      const t = tack ? timeFor(T.weldB, w.od, len) : timeFor(T.weldA, w.od, len);
      return { ...t, per: w.n, one: t.min, n: w.n, od: w.od, proc: tack ? 'weldB' : 'weldA', min: t.min == null ? null : r2(t.min) * w.n };
    });
    o.leak = timeFor(T.leak, od, len);
    return o;
  }
  const kgPrice = p => p.kg ? p.price / p.kg : p.price;
  const firstPrice = p => p.firstKg ?? kgPrice(p);
  function pipesFor(D, mat, od, t) {
    const norm = s => String(s).replace(/[-\s]/g, '').toUpperCase();
    return D.pipes.filter(p => p.od && Math.abs(p.od - od) < 0.05 && Math.abs(p.t - t) < 0.05 && norm(p.mat).startsWith(norm(mat)));
  }
  const pipeOf = (D, it, pipe, code) => findPipe(D, pipe.mat, pipe.od, pipe.t, pipe.mat === it.pipe.mat && pipe.od === it.pipe.od && pipe.t === it.pipe.t ? it.pipe.price : null, code);
  function findPipe(D, mat, od, t, price, code) {
    const c = pipesFor(D, mat, od, t), near = p => Math.abs(firstPrice(p) - (price || firstPrice(p)));
    return c.find(p => p.code === code) || c.sort((a, b) => near(a) - near(b) || !!(a.kg || a.ask) - !!(b.kg || b.ask))[0] || null;
  }
  function rows(D, it, change, lot) {
    const R = { charge: CHARGE, ...D.rates }, ch = change || null, T = D.tables, pipe = { ...it.pipe, ...(ch && ch.pipe) }, spec = { ...it.spec, ...(ch && ch.spec) };
    const tack = spec.tack ?? it.proc2.some(l => l.label === '仮付け'), A = autoTimes(T, pipe, spec, tack), out = [];
    const same = ref => ch ? { src: 'base', ref: '元の品番と同じ' } : { src: 'sheet', ref: '計算書 ' + ref };
    const up = k => (D.rule && k ? D.rule.up(k, pipe.len) : 0), mach = k => (D.rule && k && D.rule.proc[k] ? D.rule.proc[k].mach : 0);
    const push = (key, group, label, a, b, unit, proc) => out.push({ key, group, label, unit: unit || '円', charge: R.charge, proc, up: up(proc), mach: mach(proc), a: ch ? null : a, b: b && proc ? { ...b, up: up(proc), mach: mach(proc) } : b });
    const time = (key, group, label, sh, t, proc) => push(key, group, label,
      sh ? { min: sh.min, amount: sh.amount == null ? 0 : sh.amount, note: sh.amount == null ? '金額が空欄' : '', ref: sh.ref } : null,
      t ? { min: t.min, amount: (t.min || 0) * (R.charge + mach(proc)) * (1 + up(proc)), src: t.src, ref: t.ref, table: t.table, err: t.err, n: t.n, used: t.used || [], far: t.far, why: t.why, at: t.at, per: t.per || 1 } : null, '分', proc);
    const keepSheet = (key, group, sh) => push(key, group, sh.label, { min: sh.min, amount: sh.amount || 0, ref: sh.ref }, { min: sh.min, amount: sh.min * R.charge, ...same(sh.ref) }, '分');
    const pl = pipeOf(D, it, pipe, ch && ch.pipeCode), w0 = pipeWeight(it.pipe) * SCRAP, w1 = pipeWeight(pipe) * SCRAP;
    const own = ch && ch.price != null, price = own ? ch.price : pl ? kgPrice(pl) : it.pipe.price, r1 = v => Math.round(v * 10) / 10;
    const upd = (a, b) => a != null && a !== b ? '　単価を更新 ' + r1(a) + '→' + r1(b) + '円' : '';
    push('material', 'material', '鋼管　' + pipe.mat, { amount: w0 * it.pipe.price, kg: w0, text: w0.toFixed(3) + 'kg × ' + it.pipe.price + '円' },
      { amount: w1 * price, kg: w1, text: w1.toFixed(3) + 'kg × ' + r1(price) + '円', ...(own ? { src: 'hand', ref: '単価は手入力' } : pl ? { src: 'table', ref: '鋼管の表 ' + pl.code + (pl.first != null ? upd(firstPrice(pl), kgPrice(pl)) : ''), code: pl.code, ask: !!pl.ask } : { src: 'base', ref: '表にない寸法。単価は元の品番と同じ' }) });
    const np = Math.max(ch ? 0 : it.parts.length, spec.parts.length);
    for (let i = 0; i < np; i++) {
      const s = it.parts[i], d = spec.parts[i], lp = d && D.parts[d[0]], pr = d && (d[2] ?? lp);
      push('part' + i, 'parts', '部品　' + (d ? d[0] || '未入力' : s.code), s ? { amount: s.n * s.price, text: s.code + '　' + s.n + '個 × ' + s.price + '円' } : null,
        !d ? null : pr == null ? { amount: 0, src: 'none', table: '購入部品の表', why: '単価なし' }
          : { amount: d[1] * pr, text: d[0] + '　' + d[1] + '個 × ' + pr + '円', ...(d[2] != null ? (ch ? { src: 'hand', ref: '単価は手入力' } : { src: 'drawing', ref: '図面の書き込み' }) : { src: 'table', ref: '購入部品の表' + upd(D.partsFirst && D.partsFirst[d[0]], lp) }) });
    }
    const area = pipe.od * pipe.len / (it.pipe.od * it.pipe.len);
    if (ch ? spec.painted : (it.paintMat || spec.paintMat)) {
      const base = it.spec.paintMat, moved = Math.abs(area - 1) > 1e-9;
      push('paintMat', 'parts', '塗料代', { amount: it.paintMat }, ch && !base ? { amount: 0, src: 'none', table: '塗料代', why: '元の品番に塗料代なし' }
        : { amount: Math.ceil((base || 0) * (ch ? area : 1) - 1e-9), ...(ch && moved ? { src: 'scaled', ref: '元の品番を表面積で換算' } : ch ? { src: 'base', ref: '元の品番と同じ' } : { src: 'drawing', ref: '図面の書き込み' }) });
    }
    const find = (arr, w) => arr.find(l => l.label.startsWith(w));
    time('cut', 'proc1', '切断', find(it.proc1, '切断'), A.cut, 'cut');
    time('chamfer', 'proc1', '面取り', find(it.proc1, '面取り'), A.chamfer, 'chamfer');
    if (A.bend || (!ch && find(it.proc1, '曲げ'))) time('bend', 'proc1', '曲げ　' + spec.bends + '回', find(it.proc1, '曲げ'), A.bend, A.bend && A.bend.proc);
    const holes = it.proc1.filter(l => !/^(切断|面取り|曲げ)/.test(l.label)); holes.forEach((l, i) => keepSheet('p1h' + i, 'proc1', l));
    if (ch && ch.holeMin && !holes.length) push('p1h0', 'proc1', '穴あけ・カエリ取', null, { min: ch.holeMin, amount: ch.holeMin * R.charge, src: 'hand', ref: '手入力' }, '分');
    if (tack && (!ch || spec.welds.some(w => !(w.how && HOW[w.how] && HOW[w.how].main)))) {
      const tk = it.proc2.filter(l => l.label === '仮付け'); tk.forEach((l, i) => keepSheet('tack' + i, 'weld', l));
      if (!tk.length) push('tack0', 'weld', '仮付け', null, { min: null, amount: 0, src: 'none', table: '仮付け', why: '元の品番に仮付けの時間なし' }, '分');
    }
    const co2 = it.proc2.filter(l => l.label === 'CO2溶接');
    spec.welds.forEach((w, i) => {
      const h = HOW[w.how] || HOW.co2, t = A.welds[i], at = '　φ' + w.od + '×' + w.n + 'か所';
      if (t.tack) time('wtack' + i, 'weld', h.name + 'の仮付け' + at, null, t.tack, t.proc);
      time('weld' + i, 'weld', h.name + at, h.main ? null : co2[i], t, t.proc);
    });
    const lk = find(it.proc2, 'リーク'); if (lk) time('leak', 'weld', 'リーク検査', lk, A.leak, 'leak');
    it.proc2.filter(l => /気密/.test(l.label)).forEach((l, i) => keepSheet('air' + i, 'weld', l));
    const k = it.kiln, h = it.hanger, pk = it.packing, plain = h.n * h.cost;
    const kn = (ch && ch.kilnN) || k.n, hn = spec.painted ? ((ch && ch.hangerN) ?? h.n) : 0, pm = (ch && ch.packMin) ?? pk.min;
    const from = (v, b, ref) => ch && v !== b ? { src: 'hand', ref: '手入力' } : same(ref);
    const kt = (n, c) => '1釜 ' + c.toLocaleString('ja-JP') + '円 ÷ ' + n + '本', uk = 1 + up('kiln'), uh = 1 + up('paint'), kc = R.kiln ?? k.cost, hc = R.hanger ?? h.cost;
    push('kiln', 'surface', 'パーカー', { amount: k.cost / k.n, text: kt(k.n, k.cost) }, { amount: kc / kn * uk, text: kt(kn, kc), ...from(kn, k.n, '皮膜の行') }, '円', 'kiln');
    if (hn || (!ch && h.n)) push('paint', 'surface', '塗装', { amount: h.amount, text: h.cost + '円 × ' + h.n + 'ハンガー' + (h.amount > plain + 0.01 ? ' × ' + (h.amount / plain).toFixed(2) : '') },
      spec.painted ? { amount: hn * hc * uh, text: hc + '円 × ' + hn + 'ハンガー', ...from(hn, h.n, '塗装の行') } : { amount: 0, text: '塗装の指示なし', src: 'drawing', ref: '図面の色指定' }, '円', spec.painted ? 'paint' : undefined);
    else if (ch && spec.painted) push('paint', 'surface', '塗装', null, { amount: 0, src: 'none', table: '塗装', why: 'ハンガー数が未入力' });
    push('packing', 'packing', '梱包', { min: pk.min, amount: pk.min * CHARGE * PACK_RATE, ref: '梱包の行' }, { min: pm, amount: pm * R.charge * PACK_RATE, ...from(pm, pk.min, '梱包の行') }, '分');
    const st = setupOf(D, out, lot, R.charge); if (st) out.push(st);
    return out;
  }
  function setupOf(D, list, lot, charge) {
    if (!(lot > 0 && D.rule)) return null;
    const P = D.rule.proc, ks = [...new Set(list.filter(r => r.proc && r.b && r.b.src !== 'none').map(r => r.proc))].filter(k => P[k].setup > 0), min = ks.reduce((s, k) => s + P[k].setup, 0);
    return min ? { key: 'setup', group: 'setup', label: '段取り', unit: '円', charge, up: 0, mach: 0, a: null, b: { amount: ks.reduce((s, k) => s + P[k].setup * (charge + P[k].mach), 0) / lot, setup: min, text: min + '分 ÷ ' + lot.toLocaleString('ja-JP') + '本', src: 'rule', ref: ks.map(k => P[k].name + P[k].setup + '分').join('、') } } : null;
  }
  const WHAT = { cut: { name: '切断・面取り', on: r => r.key === 'cut' || r.key === 'chamfer' }, bend: { name: '曲げ', on: r => r.key === 'bend' }, weld: { name: '溶接・検査', on: r => r.group === 'weld' },
    surface: { name: 'パーカー・塗装', on: r => r.group === 'surface' }, all: { name: '材料から塗装まで全部', on: r => ['material', 'parts', 'proc1', 'weld', 'surface'].includes(r.group) } };
  function outsidePrice(rs, picks, def, plan, place) {
    if (plan.price != null) return plan.price; if (!place.rate) return null; let s = 0;
    for (const r of rs.filter(WHAT[plan.what].on)) { const u = used(r, picks[r.key], def); if (r.unit !== '分' || u.min == null) return null; s += u.min * (1 + (u.from === 'a' ? 0 : r.up || 0)) * place.rate; }
    return s;
  }
  function outside(D, rs, picks, def, plan, place, lot) {
    const W = WHAT[plan.what]; if (!rs.some(W.on)) return rs;
    const rest = rs.filter(r => !W.on(r) && r.key !== 'setup'), charge = rs[0].charge, one = outsidePrice(rs, picks, def, plan, place), st = setupOf(D, rest, lot, charge), r1 = v => (Math.round(v * 10) / 10).toLocaleString('ja-JP');
    const why = one == null ? '1本の値段が未入力' : place.once && !(lot > 0) ? '1回に作る本数が未入力' : '';
    const b = why ? { amount: 0, src: 'none', table: '作る場所', why } : { amount: one + (place.once ? place.once / lot : 0), text: r1(one) + '円' + (place.once ? ' ＋ ' + place.once.toLocaleString('ja-JP') + '円 ÷ ' + lot.toLocaleString('ja-JP') + '本' : ''), src: 'place', ref: plan.price != null ? '1本の値段は入力した値' : '社内と同じ時間 × ' + r1(place.rate) + '円/分' };
    return [...rest, { key: 'out', group: 'out', label: W.name + 'を' + place.name, unit: '円', charge, up: 0, mach: 0, a: null, b }, ...(st ? [st] : [])];
  }
  function crossing(f, g) {
    const f1 = f(1), f2 = f(2), g1 = g(1), g2 = g(2), a = 2 * f2 - f1, b = 2 * g2 - g1, p = 2 * (f1 - f2), q = 2 * (g1 - g2), d = a - b, k = q - p;
    if (Math.abs(d) < 0.005) return { type: Math.abs(k) < 0.005 ? 'same' : k < 0 ? 'always' : 'never' };
    if (d > 0) return k <= d ? { type: 'always' } : { type: 'from', n: Math.floor(k / d + 1e-6) + 1 };
    return k >= d ? { type: 'never' } : { type: 'upto', n: Math.ceil(k / d - 1e-6) - 1 };
  }
  function used(r, pick, def) {
    if (pick && typeof pick === 'object') return { from: 'hand', min: r.unit === '分' ? pick.hand : null, amount: r.unit === '分' ? pick.hand * (r.charge + (r.mach || 0)) * (1 + (r.up || 0)) * (r.group === 'packing' ? PACK_RATE : 1) : pick.hand };
    const k = pick || def, s = r[k];
    if (s) return { from: k, min: s.min, amount: s.amount };
    return k === 'a' ? { from: 'a', amount: 0 } : { from: 'b', amount: 0 };
  }
  function total(it, rs, pick, def) {
    const g = { material: 0, parts: 0, proc1: 0, weld: 0, surface: 0, packing: 0, out: 0, setup: 0 }, missing = []; let man = 0, mac = 0;
    rs.forEach(r => { const u = used(r, pick && pick[r.key], def || 'a'); g[r.group] += u.amount; if (r.unit === '分') { const m = u.from === 'a' ? 0 : u.amount * (r.mach || 0) / (r.charge + (r.mach || 0)); mac += m; man += u.amount - m; } if (u.from === 'b' && r.b && r.b.src === 'none') missing.push(r.key === 'out' ? r.label + '（' + r.b.why + '）' : r.label); });
    const base = Object.values(g).reduce((s, x) => s + x, 0);
    g.freight = base * it.freight + it.pack + base * it.safety;
    return { groups: g, base, total: base + g.freight, freight: g.freight, missing, man, mac };
  }
  function times(rs, pick, def, lot) {
    const list = rs.filter(r => r.unit === '分').map(r => { const u = used(r, pick && pick[r.key], def || 'a'), src = u.from === 'hand' ? 'hand' : u.from === 'a' ? 'sheet' : r.b ? r.b.src : 'none', up = u.from === 'a' ? 0 : r.up || 0;
      return { key: r.key, group: r.group, label: r.label, sec: u.min == null ? null : u.min * 60, up, src, table: r.b && r.b.table, at: r.b && r.b.at, per: (r.b && r.b.per) || 1 }; });
    const net = list.reduce((s, x) => s + (x.sec || 0), 0), full = list.reduce((s, x) => s + (x.sec || 0) * (1 + x.up), 0), st = rs.find(r => r.key === 'setup'), setup = lot > 0 && st ? st.b.setup * 60 : 0;
    return { list, net, full, setup, lot: lot > 0 ? setup + full * lot : null, missing: list.filter(x => x.sec == null).map(x => x.label), guess: list.filter(x => x.src === 'estimate').length };
  }
  const measured = ms => { const n = ms.reduce((s, m) => s + m.n * (m.per || 1), 0); return n ? Math.round(ms.reduce((s, m) => s + m.min, 0) / n * 1e4) / 1e4 : null; };
  function cellFor(table, od, len, bends) {
    if (table.list) { const h = table.list.find(x => Math.abs(x.od - od) < 0.05); return { bends: 0, od: h ? h.od : od, len: 0, cell: h || null }; }
    const g = table.groups && (table.groups.find(x => (x.bends || 0) === (bends || 0)) || (table.groups[0].bends ? null : table.groups[0])); if (!g) return null;
    const i = g.cols.findIndex(c => c >= od - EPS), row = g.rows.find(r => r.max >= len - EPS); return i < 0 || !row ? null : { bends: g.bends || 0, od: g.cols[i], len: row.max, cell: row.cells[i] };
  }
  function withAdded(D, added) {
    const keys = Object.keys(added || {}); if (!keys.length) return D;
    const T = { ...D.tables };
    [...new Set(keys.map(k => k.split('|')[0]))].forEach(name => {
      const t = T[name]; if (!t) return;
      if (t.list) {
        const at = od => added[[name, 0, od, 0].join('|')], mk = (od, v, c) => ({ od, v, ref: '測った値 φ' + od, added: true, first: c ? c.v : null }), has = new Set(t.list.map(x => x.od));
        const more = keys.map(k => k.split('|')).filter(k => k[0] === name && !has.has(+k[2])).map(k => mk(+k[2], at(+k[2]), null));
        T[name] = { ...t, list: [...t.list.map(x => at(x.od) == null ? x : mk(x.od, at(x.od), x)), ...more].sort((a, b) => a.od - b.od) }; return;
      }
      T[name] = { ...t, groups: t.groups.map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, cells: r.cells.map((c, i) => {
        const v = added[[name, g.bends || 0, g.cols[i], r.max].join('|')];
        return v == null ? c : { v, ref: '測った値 φ' + g.cols[i] + '・～' + r.max + (g.bends ? '・' + g.bends + '回' : ''), added: true, first: c ? c.v : null };
      }) })) })) };
    });
    return { ...D, tables: T };
  }
  function withPrices(D, prices) {
    const { parts = {}, pipes = {}, rates = {} } = prices || {};
    if (![parts, pipes, rates].some(x => Object.keys(x).length)) return D;
    const has = new Set(D.pipes.map(p => p.code)), first = {};
    Object.keys(parts).forEach(k => { if (D.parts[k] != null) first[k] = D.parts[k]; });
    return { ...D, rates: { ...rates }, parts: { ...D.parts, ...parts }, partsFirst: first,
      pipes: [...D.pipes.map(p => pipes[p.code] ? { ...p, ...pipes[p.code], first: p.price, firstKg: kgPrice(p) } : p), ...Object.entries(pipes).filter(([k]) => !has.has(k)).map(([code, p]) => ({ code, ...p, added: true }))] };
  }
  const machine = (o, days) => o && o.cost && o.years && o.hours ? o.cost * 10000 / (o.years * days * o.hours * 60) : 0;
  function withRules(D, rules) {
    const r = rules || {}, p = r.p || {}, mode = r.mode || 'none', long = r.len || LONG, days = r.days || DAYS, no = Object.fromEntries((D.safety || []).map(x => [x.no, x])), proc = {};
    PROCS.forEach(([k, name, n]) => { const o = p[k] || {}, f = no[n] || {}; proc[k] = { name, min: o.min ?? f.min ?? 0, max: o.max ?? f.max ?? 0, setup: o.setup || 0, mach: machine(o, days) }; });
    return { ...D, rule: { proc, mode, long, days, up: (k, len) => !proc[k] || mode === 'none' ? 0 : mode === 'min' ? proc[k].min : mode === 'max' || len >= long ? proc[k].max : proc[k].min } };
  }
  const gap = (a, b) => Math.hypot((a.od - b.od) / 8, (a.len - b.len) / 600, a.bends - b.bends) + (a.mat && b.mat && a.mat !== b.mat ? 0.5 : 0);
  const similar = (D, q) => D.items.map(it => ({ it, d: gap({ ...it.pipe, bends: it.spec.bends }, q) })).sort((a, b) => a.d - b.d);
  function expect(deals, q, cost) {
    const nb = deals.map(x => ({ x, d: gap(x, q) })).filter(k => k.d <= 2).sort((a, b) => a.d - b.d).slice(0, 3); if (!nb.length) return null;
    const w = nb.reduce((s, k) => s + 1 / (k.d + 0.3), 0), ratio = nb.reduce((s, k) => s + k.x.ratio / (k.d + 0.3), 0) / w;
    return { ratio, price: Math.round(cost * ratio), used: nb.map(k => k.x.name) };
  }
  root.Calc = { needR, WHAT, outside, outsidePrice, crossing, times, measured, cellFor, PROCS, HOW, DAYS, LONG, withRules, machine, gap, expect, rows, used, total, withAdded, withPrices, pipesFor, pipeOf, kgPrice, similar, autoTimes, findPipe, lookup, estimate, errorOf, points, timeFor, pipeWeight, cost, fromSheet, CHARGE, PACK_RATE, SCRAP, FREIGHT, PACK_MAT, KILN, HANGER };
  if (typeof module !== 'undefined') module.exports = root.Calc;
})(typeof window !== 'undefined' ? window : globalThis);
