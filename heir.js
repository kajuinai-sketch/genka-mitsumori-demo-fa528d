(function (root) {
  'use strict';
  const SIZE = ['kiln', 'hanger', 'pack'], r2 = v => v == null ? null : Math.round(v * 100) / 100, sheets = (it, re) => it.proc2.filter(l => re.test(l.label)).length;
  const isCo2 = (C, w) => !(C.HOW[w.how] && C.HOW[w.how].main), tacked = e => e.spec.tack ?? sheets(e.it, /^仮付け$/) > 0;
  function keys(C, T, e) {
    const s = e.spec, w = s.welds;
    return ['parts', 'painted', ...(s.bends && C.needR(T, e.pipe.od) ? ['R'] : []), ...(w.length ? w.map((_, i) => 'weld' + i) : ['weld0']), ...(w.some(q => isCo2(C, q)) ? ['tack'] : []), ...(sheets(e.it, /リーク|気密/) ? ['test'] : []), 'hole', 'kiln', ...(s.painted ? ['hanger'] : []), 'pack'];
  }
  const partText = l => l.length ? l.map(p => `${p[0]}×${p[1]}`).join('、') : 'なし';
  function parseParts(t, old = []) {
    return String(t || '').normalize('NFKC').split(/[、,\n]/).map(s => s.trim()).filter(s => s && s !== 'なし').map(s => { const m = /^(.*\S)\s*[×✕*]\s*(\d{1,3})$/.exec(s), c = m ? m[1] : s, o = old.find(p => p[0] === c); return [c, m ? +m[2] : 1, ...(o && o[2] != null ? [o[2]] : [])]; });
  }
  function rows(C, T, e, rs, picks) {
    const x = e.custom, s = e.spec, mins = re => { const l = rs.filter(r => re.test(r.key)).map(r => C.used(r, picks[r.key], 'b').min); return !l.length ? 0 : l.some(v => v == null) ? null : r2(l.reduce((a, v) => a + v, 0)); };
    const one = k => {
      const i = +k.slice(4), w = /^weld/.test(k) && s.welds[i];
      if (/^weld/.test(k)) return w ? { t: `${isCo2(C, w) ? '溶接' : C.HOW[w.how].name} φ${w.od}`, u: 'か所', v: w.n, max: 20, int: 1 } : { t: '溶接', u: 'か所', v: 0, max: 20, int: 1 };
      return {
        parts: () => ({ t: '購入部品', v: partText(s.parts), text: 1 }), painted: () => ({ t: '塗装', v: s.painted ? '1' : '0', yes: 1 }), R: () => ({ t: '曲げR', u: 'mm', v: s.R ?? null, min: 1, max: 999 }),
        tack: () => ({ t: '仮付け', u: '分', v: tacked(e) ? mins(/^tack\d/) : 0, max: 999 }), test: () => ({ t: rs.some(r => r.key === 'leak') ? 'リーク検査' : '気密試験', u: '分', v: mins(/^(leak|air\d)/), max: 999 }),
        hole: () => ({ t: '穴あけ・カエリ取', u: '分', v: mins(/^p1h\d/), max: 999 }), kiln: () => ({ t: '1釜の本数', u: '本', v: x.kilnN ?? e.it.kiln.n, min: 1, max: 9999, int: 1 }),
        hanger: () => ({ t: 'ハンガー数', v: x.hangerN ?? (e.it.hanger.n || null), max: 99 }), pack: () => ({ t: '梱包', u: '分', v: x.packMin ?? e.it.packing.min, max: 99 })
      }[k]();
    };
    return keys(C, T, e).map(k => ({ k, min: 0, ...one(k) }));
  }
  function set(x, it, p, k, v) {
    const spread = (name, n) => { for (let i = 0; i < n; i++) p[name + i] = { hand: i ? 0 : v }; }, w = x.spec.welds;
    if (/^weld/.test(k)) { const q = w[+k.slice(4)]; if (q) q.n = v; else if (v) w.push({ od: x.pipe.od, n: v }); return; }
    ({
      parts: () => { x.spec.parts = parseParts(v, x.spec.parts); }, painted: () => { x.spec.painted = v === '1'; }, R: () => { x.spec.R = v; },
      tack: () => { x.spec.tack = v > 0; const n = Math.max(1, sheets(it, /^仮付け$/)); if (v > 0) spread('tack', n); else for (let i = 0; i < n; i++) delete p['tack' + i]; },
      test: () => { if (sheets(it, /リーク/)) p.leak = { hand: v }; spread('air', sheets(it, /気密/)); if (p.leak && p.air0) p.air0 = { hand: 0 }; },
      hole: () => { const n = it.proc1.filter(l => !/^(切断|面取り|曲げ)/.test(l.label)).length; if (n) spread('p1h', n); else { delete p.p1h0; x.holeMin = v; } },
      kiln: () => { x.kilnN = v; }, hanger: () => { x.hangerN = v; }, pack: () => { x.packMin = v; }
    })[k]();
  }
  function ask(ks, read, rev) {
    const l = ks.filter(k => !read.includes(k)); if (!rev) return l; const ch = k => rev.changed.includes(k), size = ['od', 'len', 'bends'].some(ch);
    return l.filter(k => rev.todo.includes(k) || ['parts', 'painted', 'R'].includes(k) || (size && SIZE.includes(k)) || (k === 'hanger' && ch('painted')) || (ch('parts') && (/^weld/.test(k) || ['tack', 'test', 'hole'].includes(k))));
  }
  root.Heir = { SIZE, keys, rows, set, ask, partText, parseParts };
  if (typeof module !== 'undefined') module.exports = root.Heir;
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof window !== 'undefined') (window.Mods ||= []).push(x => {
  'use strict';
  const { C, S, U, D, esc, entry, calc, inp, refresh, draw, toast, untoast, ACT, SET, HOOK } = x, H = window.Heir, T = () => D().tables;
  const own = e => (e && e.custom && e.custom.todo) || [], blank = v => v == null || v === '';
  const todo = e => own(e).length ? H.keys(C, T(), e).filter(k => own(e).includes(k)) : [];
  const list = (e, c = calc(e)) => H.rows(C, T(), e, c.rows, c.picks);
  const names = e => list(e).filter(r => own(e).includes(r.k)).map(r => r.t);
  const seen = (i, ks) => { if (i && i.todo) i.todo = i.todo.filter(k => !ks.includes(k)); }, again = (i, ks) => { if (i && i.todo) i.todo = [...new Set([...i.todo, ...ks])]; };
  const hold = e => { const n = todo(e).length; return n ? `引き継いだ欄をあと${n}か所確かめると、見積書に入れられます` : ''; };
  const box = (r, on) => `<div class="fr ${on ? 'q' : ''} ${r.text ? 'long' : ''}"><label for="hr-${r.k}">${esc(r.t)}${r.u ? `<small>${r.u}</small>` : ''}</label><span>${r.yes ? `<select id="hr-${r.k}" data-set="heir" data-k="${r.k}"><option value="0">なし</option><option value="1" ${r.v === '1' ? 'selected' : ''}>あり</option></select>` : inp('hr-' + r.k, r.v, { set: 'heir', k: r.k, label: r.t, text: r.text, min: r.min, max: r.max, int: r.int, must: r.text ? 0 : 1, cls: on ? 'chk' : '' })}</span>${on ? `<button type="button" id="hs-${r.k}" data-act="heirok" data-v="${r.k}" aria-label="${esc(r.t)}は合っている">合っている</button>` : '<em>確かめました</em>'}</div>`;
  const boxes = (l, left) => `<div class="frs heir">${l.map(r => box(r, left.includes(r.k))).join('')}</div>`;
  HOOK.heir = (e, c) => { const l = todo(e); return l.length ? `<fieldset id="heir"><legend class="dot">もとの品番から引き継いだ欄　あと${l.length}か所</legend>${boxes(list(e, c).filter(r => l.includes(r.k)), l)}<p class="sub">図面や作り方と見比べて、違えば直し、同じなら「合っている」を押してください。全部終わると、見積書に入れられます。</p></fieldset>` : ''; };
  const cost = {
    rows: () => list(entry(U.id)),
    put: (k, v) => S.change(w => { const i = w.items.find(q => q.id === U.id), p = w.picks[U.id] ||= {}; H.set(i, entry(U.id).it, p, k, v); seen(i, [k]); if (k === 'painted') again(i, ['hanger']); if (!Object.keys(p).length) delete w.picks[U.id]; }),
    ok: k => S.change(w => seen(w.items.find(q => q.id === U.id), [k])),
    next: k => { const e = entry(U.id), all = H.keys(C, T(), e), l = todo(e), n = l.find(q => all.indexOf(q) > all.indexOf(k)) || l[0]; return n ? 'hr-' + n : 'toquote'; }
  };
  const at = () => U.view === 'arrive' ? x.heirArrive : cost;
  SET.heir = (k, i, v) => { at().put(k, v); };
  function done(k) {
    const r = at().rows().find(q => q.k === k); if (r && blank(r.v)) { U.focus = 'hr-' + k; toast(`${r.t}を入れてください`); return; }
    at().ok(k); untoast(); U.focus = at().next(k); if (U.focus === 'toquote') toast('引き継いだ欄を、すべて確かめました', true);
  }
  ACT.heirok = t => done(t.dataset.v);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || !/^hr-/.test(e.target.id || '')) return; e.preventDefault();
    const k = e.target.id.slice(3); U.bad = false; e.target.blur(); if (U.bad) { U.bad = false; U.focus = 'hr-' + k; } else done(k); refresh(draw);
  });
  x.heir = { H, T, todo, list, names, seen, again, hold, boxes };
});
