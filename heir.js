(function (root) {
  'use strict';
  const SIZE = ['kiln', 'hanger', 'pack'], r2 = v => v == null ? null : Math.round(v * 100) / 100, sheets = (it, re) => it.proc2.filter(l => re.test(l.label)).length;
  const isCo2 = (C, w) => !(C.HOW[w.how] && C.HOW[w.how].main), tacked = e => e.spec.tack ?? sheets(e.it, /^仮付け$/) > 0;
  const DIMS = { mat: { t: '材質', text: 1, must: 1 }, od: { t: '外径', u: 'mm', min: 6, max: 101.6 }, t: { t: '肉厚', u: 'mm', min: 0.5, max: 12 }, len: { t: '長さ', u: 'mm', min: 20, max: 6000 }, bends: { t: '曲げ回数', u: '回', max: 14, int: 1 } };
  function keys(C, T, e) {
    const s = e.spec, w = s.welds, own = (e.custom && e.custom.todo) || [];
    return [...Object.keys(DIMS).map(k => 'dim_' + k).filter(k => own.includes(k)), 'parts', 'painted', ...(s.bends && C.needR(T, e.pipe.od) ? ['R'] : []), ...(w.length ? w.map((_, i) => 'weld' + i) : ['weld0']), ...(w.some(q => isCo2(C, q)) ? ['tack'] : []), ...(sheets(e.it, /リーク|気密/) ? ['test'] : []), 'hole', 'kiln', ...(s.painted ? ['hanger'] : []), 'pack'];
  }
  const partText = l => l.length ? l.map(p => `${p[0]}×${p[1]}`).join('、') : 'なし';
  function parseParts(t, old = []) {
    return String(t || '').normalize('NFKC').split(/[、,\n]/).map(s => s.trim()).filter(s => s && s !== 'なし').map(s => { const m = /^(.*\S)\s*[×✕*]\s*(\d{1,3})$/.exec(s), c = m ? m[1] : s, o = old.find(p => p[0] === c); return [c, m ? +m[2] : 1, ...(o && o[2] != null ? [o[2]] : [])]; });
  }
  function rows(C, T, e, rs, picks) {
    const x = e.custom, s = e.spec, mins = re => { const l = rs.filter(r => re.test(r.key)).map(r => C.used(r, picks[r.key], 'b').min); return !l.length ? 0 : l.some(v => v == null) ? null : r2(l.reduce((a, v) => a + v, 0)); };
    const one = k => {
      if (/^dim_/.test(k)) { const d = k.slice(4); return { ...DIMS[d], v: d === 'bends' ? s.bends : e.pipe[d] }; }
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
  const ROW = { parts: /^part\d/, painted: /^paintMat$/, R: /^bend$/, tack: /^tack\d/, test: /^(leak|air\d)/, hole: /^p1h\d/, kiln: /^kiln$/, hanger: /^paint$/, pack: /^packing$/ };
  function cost(C, rs, picks, k) {
    const i = k.slice(4), l = rs.filter(r => /^weld/.test(k) ? r.key === 'weld' + i || r.key === 'wtack' + i : ROW[k] && ROW[k].test(r.key)); if (!l.length) return null;
    const u = l.map(r => [r, C.used(r, picks && picks[r.key], 'b')]); return u.some(([r, q]) => q.from === 'b' && r.b && r.b.src === 'none') ? 'none' : u.reduce((s, q) => s + q[1].amount, 0);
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
  const DRAWN = ['name', 'mat', 'od', 't', 'len', 'bends'], MAIL = ['company', 'qty', 'year', 'due'], SOFT = ['company', 'year', 'due'], empty = x => x == null || x === '';
  const mark = (quote, chk, v) => [...DRAWN, ...(quote ? MAIL : [])].filter(k => SOFT.includes(k) ? chk.includes(k) && (k === 'due' || !empty(v[k])) : chk.includes(k) || empty(v[k]));
  const stop = (quote, chk, v) => mark(quote, chk, v).filter(k => !(k === 'due' && empty(v[k])));
  const thick = v => !empty(v.od) && !empty(v.t) && v.t * 2 >= v.od;
  root.Heir = { SIZE, DIMS, DRAWN, MAIL, SOFT, keys, rows, cost, set, ask, mark, stop, thick, partText, parseParts };
  if (typeof module !== 'undefined') module.exports = root.Heir;
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof window !== 'undefined') (window.Mods ||= []).push(x => {
  'use strict';
  const { $, C, S, U, D, esc, yen, entry, calc, inp, refresh, draw, toast, untoast, toasted, ACT, SET, HOOK, STAY } = x, H = window.Heir, T = () => D().tables;
  const own = e => (e && e.custom && e.custom.todo) || [], blank = v => v == null || v === '', now = () => performance.now();
  const todo = e => own(e).length ? H.keys(C, T(), e).filter(k => own(e).includes(k)) : [];
  const list = (e, c = calc(e)) => H.rows(C, T(), e, c.rows, c.picks);
  const names = e => list(e).filter(r => own(e).includes(r.k)).map(r => r.t);
  const seen = (i, ks) => { if (i && i.todo) i.todo = i.todo.filter(k => !ks.includes(k)); }, again = (i, ks) => { if (i && i.todo) i.todo = [...new Set([...i.todo, ...ks])]; };
  const hold = e => { const n = todo(e).length; return n ? `引き継いだ欄をあと${n}か所確かめると、見積書に入れられます` : ''; };
  const spot = () => U.view === 'arrive' ? 'a:' + (U.arr || '') : 'c:' + (U.id || '');
  const HELP = { tack: '1本にかかる時間（分）', test: '1本にかかる時間（分）', hole: '1本にかかる時間（分）', kiln: '1釜の値段 ÷ この本数 ＝ 1本のパーカー代', hanger: '1ハンガーの値段 × この数 ＝ 1本の塗装代', pack: '1本にかかる時間（分）' };
  const box = (r, on, y, h) => `<div class="fr ${on ? 'q' : ''} ${r.text ? 'long' : ''}"><label for="hr-${r.k}" ${HELP[r.k] ? `title="${HELP[r.k]}"` : ''}>${esc(r.t)}${r.u ? `<small>${r.u}</small>` : ''}${y == null ? '' : `<b class="yen">${y === 'none' ? '計算できません' : yen(y)}</b>`}</label><span>${r.yes ? `<select id="hr-${r.k}" data-set="heir" data-k="${r.k}" data-i="${esc(spot())}" data-name="${esc(r.t)}"><option value="0">なし</option><option value="1" ${r.v === '1' ? 'selected' : ''}>あり</option></select>` : inp('hr-' + r.k, r.v, { set: 'heir', k: r.k, i: spot(), label: r.t, text: r.text, min: r.min, max: r.max, int: r.int, must: r.text && !r.must ? 0 : 1, cls: on ? 'chk' : '' })}</span>${on ? `<button type="button" tabindex="-1" id="hs-${r.k}" data-act="heirok" data-v="${r.k}" data-was="${esc(String(r.v ?? ''))}" data-row="${esc(r.t)}" aria-label="${esc(r.t)}は合っている">合っている</button>` : '<em>確かめました</em>'}${h ? `<p class="hint">${esc(h)}</p>` : ''}</div>`;
  const flat = s => String(s).replace(/[\r\n]/g, '');
  const note = (l, left) => { const sp = spot(), m = U.hrow && U.hrow.sp === sp ? U.hrow.m : {}, n = {}, t = now(); l.forEach(r => { if (!left.includes(r.k)) return; const s = String(r.v ?? '') + '\n' + r.t, o = m[r.k], i = $('#hr-' + r.k), typed = !!i && i.tagName === 'INPUT' && i.value !== flat(i.defaultValue); n[r.k] = o && o.s === s && !typed ? o : { s, t }; }); U.hrow = { sp, m: n }; };
  const boxes = (l, left, c, hint = {}) => { note(l, left); return `<div class="frs heir">${l.map(r => box(r, left.includes(r.k), c ? H.cost(C, c.rows, c.picks, r.k) : null, hint[r.k])).join('')}</div>`; };
  const back = e => !!(e && U.back && U.back.item === e.id);
  x.LEAVE.cost = () => { U.back = null; U.cseen = null; };
  HOOK.heir = (e, c) => { const l = todo(e), b = back(e); if (!l.length) note([], []); return l.length ? `<fieldset id="heir"><legend class="dot">もとの品番から引き継いだ欄　あと${l.length}か所</legend>${boxes(list(e, c).filter(r => l.includes(r.k)), l, c)}<p class="sub">図面や作り方と見比べて、違えば直し、同じなら「合っている」かEnterを押してください。全部終わると、${b ? '届いた図面に戻って、' : ''}見積書に入れられます。</p></fieldset>` : b ? '<p class="btns" id="heirdone" style="margin:16px 0"><b style="align-self:center">引き継いだ欄を、すべて確かめました。</b><button class="btn main" id="hback" data-act="hback">届いた図面に戻る</button></p>' : ''; };
  const cost = {
    rows: () => list(entry(U.id)),
    put: (k, v) => S.change(w => { const i = w.items.find(q => q.id === U.id), p = w.picks[U.id] ||= {}; H.set(i, entry(U.id).it, p, k, v); seen(i, [k]); if (k === 'painted') again(i, ['hanger']); if (!Object.keys(p).length) delete w.picks[U.id]; }),
    ok: k => S.change(w => seen(w.items.find(q => q.id === U.id), [k])),
    left: () => todo(entry(U.id)),
    next: k => { const e = entry(U.id), all = H.keys(C, T(), e), l = todo(e), n = l.find(q => all.indexOf(q) > all.indexOf(k)) || l[0]; return n ? 'hr-' + n : back(e) ? 'hback' : 'toquote'; }
  };
  const at = () => U.view === 'arrive' ? x.heirArrive : cost;
  SET.heir = (k, i, v) => { if (i !== spot()) return; if (/^dim_/.test(k)) return SET[k === 'dim_bends' ? 'spec' : 'pipe'](k.slice(4), null, v); at().put(k, v); };
  const fin = k => { untoast(); U.focus = at().next(k); if (U.focus === 'toquote' || U.focus === 'hback') toast('引き継いだ欄を、すべて確かめました', true); };
  function done(k) {
    const r = at().rows().find(q => q.k === k); if (r && blank(r.v)) { U.focus = 'hr-' + k; toast(`${r.t}を入れてください`); return; }
    at().ok(k); fin(k);
  }
  const near = (p, q) => Math.abs(p[0] - q[0]) < 20 && Math.abs(p[1] - q[1]) < 20;
  x.twice = () => { const p = U.pt || null, t = now(), w = U.okAt, hit = !!w && t - w.t < 400 && (!p || !w.p || near(p, w.p)); U.okAt = { t, p }; return hit; };
  x.keyed = () => { U.okAt = { t: now(), p: null }; };
  document.addEventListener('click', e => {
    const p = U.pt = e.detail === 0 ? null : [e.clientX || 0, e.clientY || 0], w = U.okAt, b = e.target.closest && e.target.closest('button,input,select,a,label,summary');
    if (p && w && w.p && now() - w.t < 400 && near(p, w.p) && !/^(hs-|ao-)/.test((b && b.id) || '')) { e.preventDefault(); e.stopPropagation(); U.okAt = { t: now(), p }; x.hurry(); }
  }, true);
  x.rejected = () => { const r = U.rej, n = now(); if (!r) return false; if (n - r.at > 600) { U.rej = null; return false; } r.at = n; toast(r.msg); U.focus = r.id; return true; };
  x.hurry = () => {
    const n = now(), again = U.dropAt != null && n - U.dropAt < 1000, r = U.rej; U.dropAt = n;
    if (r && n - r.at <= 600) r.at = n;
    if (again && !toasted()) toast('続けて押した分は、受け付けていません。画面を見てから押してください', false, 4000);
  };
  const fresh = () => { if (U.view !== 'cost') return x.fresh(); const n = now(); if (n - (U.ht || 0) >= 600) return false; U.ht = n; return true; };
  const unseen = (r, b) => {
    const o = U.hrow && U.hrow.sp === spot() && U.hrow.m[r.k], n = now(), stop = m => { U.focus = 'hr-' + r.k; toast(m, false, 7000); return true; };
    if (!b) return stop(`${r.t}は、確かめ直しになりました。見てから「合っている」を押してください`);
    if (b && flat(String(r.v ?? '')) !== flat(b.dataset.was)) return stop(`${r.t}の値が変わりました。見てから「合っている」を押してください`);
    if (b && r.t !== b.dataset.row) return stop(`この行は「${r.t}」に替わりました。見てから「合っている」を押してください`);
    if (o && n - o.t < 400) { o.t = n; return stop(`${r.t}は、いま画面に出た（替わった）ばかりです。見てから「合っている」を押してください`); }
    return false;
  };
  ACT.heirok = t => {
    const k = t.dataset.v, tw = x.twice(), fr = fresh(); if (tw || fr) { x.hurry(); return STAY; }
    if (x.rejected()) return;
    const r = at().rows().find(q => q.k === k); if (!r || !at().left().includes(k)) return fin(k);
    if (unseen(r, t)) return;
    const i = $('#hr-' + k); if (i && i.tagName === 'INPUT' && i.value !== flat(i.defaultValue)) { U.focus = 'hr-' + k; return void toast(`${r.t}に打った値は、入っていません。値を見てから「合っている」を押してください`, false, 7000); }
    done(k);
  };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !/^hr-/.test(e.target.id || '')) return; e.preventDefault(); if (e.repeat) return;
    const k = e.target.id.slice(3), same = e.target.tagName === 'SELECT' || e.target.value === flat(e.target.defaultValue); if (same && x.rejected()) return refresh(draw);
    const r = same && at().left().includes(k) && at().rows().find(q => q.k === k); if (r && unseen(r, $('#hs-' + k))) return refresh(draw);
    x.keyed(); U.bad = false; e.target.blur(); if (U.bad) { U.bad = false; U.focus = 'hr-' + k; } else done(k); refresh(draw);
  });
  x.heir = { H, T, todo, list, names, seen, again, hold, boxes, gone: () => note([], []) };
});
