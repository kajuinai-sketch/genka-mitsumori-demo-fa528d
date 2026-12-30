(async function () {
  'use strict';
  const $ = s => document.querySelector(s), main = $('#main'), C = window.Calc, S = window.Store;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let D0;
  try { const r = await fetch('data.json'); if (!r.ok) throw new Error('data.json がありません。build_data.py を実行してください'); D0 = await r.json(); await S.load(); }
  catch (e) { main.innerHTML = `<p class="wait">${esc(e.message || 'サーバーにつながりません')}</p>`; return; }
  const noDraw = new URLSearchParams(location.search).has('nodrawing');
  const jp = v => (Math.round(v) || 0).toLocaleString('ja-JP').replace('-', '−'), yen = v => jp(v) + '円';
  const sign = v => { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toLocaleString('ja-JP'); };
  const plain = v => String(v ?? '').replace(/[<>&"']/g, ''), dims = p => `φ${plain(p.od)}×${plain(p.t)}×${plain(p.len)}`;
  const FLOW = [['arrive', '届いた図面'], ['cost', '原価'], ['quote', '見積書'], ['deal', '決まった値段'], ['actual', '実際との差']], MORE = [['find', '似た図面'], ['price', '単価'], ['table', '作業時間の表'], ['sales', '売上の変化'], ['inspect', '検品']];
  const GROUPS = [['material', '材料'], ['parts', '購入部品・塗料'], ['proc1', '切断・面取り・曲げ'], ['weld', '溶接・検査'], ['surface', 'パーカー・塗装'], ['packing', '梱包'], ['out', '外に頼む分'], ['setup', '段取り']];
  const U = { view: 'list', id: D0.items[0].code, quote: null, table: 'bendS', bends: 1, edit: null, kind: 'pipes', pf: '', only: false, padd: {} };
  const VIEW = {}, OWN = {}, PICK = {}, LEAVE = {}, HOOK = {};
  let memoKey = '', memoD = null;
  function D() {
    const k = JSON.stringify([S.work.table, S.work.spec, S.work.prices, S.work.rules]);
    if (k !== memoKey) { memoKey = k; memoD = build(S.work.prices, S.work.rules); }
    return memoD;
  }
  const build = (prices, rules) => C.withRules(C.withAdded(C.withPrices({ ...D0, items: D0.items.map(i => ({ ...i, spec: { ...i.spec, ...S.work.spec[i.code] } })) }, prices), S.work.table), rules);
  const asEntry = x => { const own = D().items.find(i => i.code === x.base), it = own || standIn(x); return { id: x.id, name: x.name, custom: x, it, lost: own ? '' : x.base, pipe: { ...it.pipe, ...x.pipe }, spec: { ...it.spec, ...x.spec }, qty: x.qty }; };
  const entries = () => [...D().items.map(it => ({ id: it.code, name: it.code, it, pipe: it.pipe, spec: it.spec, qty: it.qty })), ...S.work.items.map(asEntry)];
  const standIn = x => C.similar({ items: D().items }, { od: x.pipe.od, len: x.pipe.len, bends: x.spec.bends, mat: x.pipe.mat })[0].it;
  const entry = id => entries().find(e => e.id === id);
  const PLACES = [{ id: 'cn', name: '中国工場', rate: 30, once: 24000, days: 30, ok: { rate: true, once: true, days: true } }, { id: 'co', name: '協力工場', rate: 50, once: 4000, days: 10, ok: { rate: true, once: true, days: true } }];
  const places = (w = S.work) => w.places || PLACES, placeOf = id => places().find(p => p.id === id);
  const plansOf = (e, w = S.work) => {
    if (w.plans[e.id]) return w.plans[e.id].filter(p => places(w).some(q => q.id === p.place));
    const has = k => k === 'bend' ? !!e.spec.bends : k !== 'weld' || e.spec.welds.length, l = places(w); return ['bend', 'weld', 'cut'].filter(has).slice(0, Math.min(2, l.length)).map((what, i) => ({ id: 'p' + (i + 1), place: l[i].id, what, price: null }));
  };
  const chosen = e => { const id = S.work.make[e.id]; return id ? plansOf(e).find(p => p.id === id) || null : null; };
  function calc(e, d = D(), lot = S.work.lots[e.id], how = chosen(e)) {
    const picks = { setup: 'b', out: 'b', ...(e.picks || S.work.picks[e.id]) }, x = e.custom;
    const rows = C.rows(d, e.it, x ? { pipe: x.pipe, spec: x.spec, price: x.price, pipeCode: x.pipeCode, kilnN: x.kilnN, hangerN: x.hangerN, packMin: x.packMin, holeMin: x.holeMin } : null, lot);
    const def = x ? 'b' : 'a';
    const use = how ? C.outside(d, rows, picks, def, how, placeOf(how.place), lot) : rows;
    return { rows: use, picks, def, how, a: x ? null : C.total(e.it, rows, null, 'a'), b: C.total(e.it, rows, null, 'b'), now: C.total(e.it, use, picks, def) };
  }
  const runOf = (id, qty) => { const n = Math.min(S.work.lots[id] || Infinity, qty || Infinity); return isFinite(n) ? n : 0; };
  const pickItem = (name, id, cur, o) => { const e = cur && entry(cur); return field(name, id, U.typed && U.typed.id === id ? U.typed.v : e ? e.name : '', { ...o, text: 1, list: id + '-l', ph: '品番の一部を入力' }) + `<datalist id="${id}-l">${entries().reverse().map(q => `<option value="${esc(q.name)}">${esc(q.pipe.mat)}　${dims(q.pipe)}</option>`).join('')}</datalist>`; };
  function itemOf(v, id) {
    const n = s => String(s || '').normalize('NFKC').toUpperCase().replace(/\s/g, ''), w = n(v), es = entries().reverse(), own = es.find(e => n(e.name) === w) || es.find(e => e.custom && n(e.custom.no) === w), l = own ? [own] : es.filter(e => hits(e, word(v)));
    U.typed = l.length === 1 ? null : { id, v };
    return l.length === 1 ? { id: l[0].id } : { err: l.length ? `「${v}」に当てはまる品番が${l.length.toLocaleString()}件あります。もう少し入れてください` : `「${v}」は見つかりません` };
  }
  const calcFor = (e, qty) => calc(e, D(), runOf(e.id, qty));
  const diff = r => (r.b ? r.b.amount : 0) - (r.a ? r.a.amount : 0);
  const gapOf = (p, q) => Math.round(p) - Math.round(q);
  const biggest = (rows, picked = {}) => rows.filter(r => r.key !== 'setup' && r.key !== 'out' && !picked[r.key]).sort((x, y) => Math.abs(diff(y)) - Math.abs(diff(x)))[0];
  const holesOf = c => c.rows.filter(r => r.a && r.a.note && r.b && r.b.src !== 'none' && Math.round(r.b.amount) > 0 && (c.picks[r.key] || c.def) === 'a'), holeText = l => l.map(r => `${esc(r.label.replace(/　/g, ' '))}（図面・表では${yen(r.b.amount)}）`).join('、');
  const finish = s => s.painted ? 'パーカー＋塗装' : 'パーカー';
  const num = s => { const t = String(s).normalize('NFKC').replace(/[,円分%本個φ\s]/g, ''); return t === '' ? null : Number(t); };
  const inp = (id, v, o = {}) => `<input id="${esc(id)}" class="${o.text ? '' : 'num'} ${o.cls || ''}" ${o.text ? '' : 'inputmode="decimal"'} ${o.list ? `list="${esc(o.list)}"` : ''} autocomplete="off" value="${esc(v ?? '')}" placeholder="${esc(o.ph || '')}" ${o.label ? `aria-label="${esc(o.label)}"` : ''} data-set="${o.set}" data-k="${esc(o.k ?? '')}" data-i="${esc(o.i ?? '')}" data-name="${esc(o.name || o.label || '')}" ${o.min != null ? `data-min="${o.min}"` : ''} ${o.max != null ? `data-max="${o.max}"` : ''} ${o.int ? 'data-int="1"' : ''} ${o.must ? 'data-must="1"' : ''}>`;
  const field = (name, id, v, o = {}) => `<label class="f ${o.wide || ''}">${esc(name)}${inp(id, v, { ...o, name })}${o.hint != null ? `<em>${esc(o.hint)}</em>` : ''}</label>`;
  const ownDraw = id => S.work.drawings[id], urls = d => d.pages.map(p => `img/${d.id}-${p}`);
  const thumb = (d, act, v) => `<button type="button" class="draw" id="draw" data-act="${act}" data-v="${esc(v)}" aria-label="図面を大きく開く"><img src="${esc(urls(d)[0])}" alt=""></button>`;
  const dropBox = (id, v) => `<button type="button" class="drop" id="${id}" data-act="pickdraw" data-v="${esc(v)}">図面を登録する<small>PDF・写真をここに置くか、押して選ぶ</small></button>`;
  const dfoot = (d, v) => `<div class="dfoot"><small title="${esc(d.name)}">${esc(d.name)}${d.pages.length > 1 ? `　${d.pages.length}ページ` : ''}</small><button type="button" class="txt" id="dre" data-act="pickdraw" data-v="${esc(v)}">差し替える</button><button type="button" class="txt" id="drm" data-act="dropdraw" data-v="${esc(v)}">外す</button></div>`;
  function drawSection(e) {
    const own = ownDraw(e.id), org = e.it.code;
    if (own) return `<section data-drop="${esc(e.id)}"><h3>図面</h3>${thumb(own, 'viewown', e.id)}${dfoot(own, e.id)}</section>`;
    if (e.custom) return `<section data-drop="${esc(e.id)}"><h3>図面</h3>${dropBox('dadd', e.id)}</section><section><h3>元にした ${esc(org)} の図面</h3>${drawing(org)}</section>`;
    return `<section data-drop="${esc(e.id)}"><h3>図面</h3>${drawing(org)}<div class="dfoot">${morePages(org).length ? `<small>${morePages(org).length + 1}ページ</small>` : ''}<button type="button" class="txt" id="dadd" data-act="pickdraw" data-v="${esc(e.id)}">新しい図面に差し替える</button></div></section>`;
  }
  const morePages = code => ((D().items.find(i => i.code === code) || {}).drawPages || []).slice(1);
  const drawing = code => `<button class="draw" id="draw" data-act="view" data-v="${esc(code)}" aria-label="${esc(code)}の図面を大きく開く">${noDraw ? '<span>図面</span>' : `<img src="img/${encodeURIComponent(code)}.png" alt="">`}</button>`;
  function asks(code, all) {
    const it = D().items.find(i => i.code === code), st = S.work.asks[code] || {};
    return it.ask.map((q, i) => { const s = st[i] || {}, id = `ask-${code}-${i}`; return `<li>${all ? `<button class="code" data-act="open" data-v="${esc(code)}">${esc(code)}</button>` : ''}<label class="ck ${s.done ? 'done' : ''}"><input type="checkbox" id="${id}" data-set="askdone" data-k="${esc(code)}" data-i="${i}" ${s.done ? 'checked' : ''}><span>${esc(q)}</span></label>
      ${inp(id + 'm', s.memo, { set: 'askmemo', k: code, i, text: 1, cls: 'memo', ph: '答え・メモ', label: 'メモ' })}</li>`; }).join('');
  }
  const openAsks = code => D().items.find(i => i.code === code).ask.filter((_, i) => !(S.work.asks[code]?.[i]?.done)).length;
  const MAX = 100, hits = (e, q) => !q || (e.name + ' ' + e.pipe.mat + ' ' + dims(e.pipe)).normalize('NFKC').toLowerCase().includes(q), word = s => (s || '').normalize('NFKC').toLowerCase().trim();
  function shape(e, max) {
    const W = 132, w = Math.max(8, e.pipe.len / max * W), h = Math.min(18, 3 + e.pipe.od * 0.17), n = Math.min(e.spec.bends, Math.floor(w / 5)), at = i => (w * (i + 1) / (n + 1)).toFixed(1);
    return `<svg class="shape" width="${W}" height="20" viewBox="0 0 ${W} 20" role="img" aria-label="長さ${esc(e.pipe.len)}mm、曲げ${esc(e.spec.bends)}回"><title>長さと太さを見比べる印です。切れ目は曲げの数で、位置は実物と違います</title><rect x="0" y="${(10 - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/><path d="${Array.from({ length: n }, (_, i) => `M${at(i)} 0V20`).join('')}"/></svg>`;
  }
  function vList() {
    const es = entries(), org = es.filter(e => !e.custom).map(e => ({ e, c: calc(e) })), cus = es.filter(e => e.custom).reverse(), secOf = (e, c) => Math.round(C.times(c.rows, c.picks, c.def).full).toLocaleString() + '秒', max = Math.max(...es.map(e => e.pipe.len));
    const same = org.filter(x => Math.abs(x.c.a.total - x.e.it.total) < 0.01).length, left = org.reduce((s, x) => s + openAsks(x.e.id), 0), q = word(U.lf), hit = cus.filter(e => hits(e, q));
    const who = e => `<td><button class="code" id="go-${esc(e.id)}">${esc(e.name)}</button><br><small>${esc(e.pipe.mat)}　${dims(e.pipe)}</small></td><td class="sh">${shape(e, max)}<small>${e.spec.bends ? `曲げ${esc(e.spec.bends)}回` : '曲げなし'}</small></td>`;
    main.innerHTML = `<div class="page home">${HOOK.keep ? HOOK.keep() : ''}${HOOK.home ? HOOK.home() : ''}
      ${cus.length ? `<section><div class="phead"><div><h2>作った品番</h2><p class="sub">${cus.length.toLocaleString()}件。新しい順です。</p></div><span class="sp"></span><input id="lfind" type="search" style="width:250px" placeholder="品番・材質・寸法で探す" aria-label="品番・材質・寸法で探す" autocomplete="off" value="${esc(U.lf || '')}"></div>
      <div class="scroll"><table><thead><tr><th>品番</th><th>形</th><th>元にした品番</th><th class="n">元の原価</th><th class="n">差</th><th class="n">1本の時間</th><th class="n">使う原価</th></tr></thead><tbody>${hit.slice(0, MAX).map(e => { const c = calc(e), n = ctx.heir.todo(e).length, b = C.total(e.it, C.rows(D(), e.it), null, 'b').total; return `<tr class="go" data-act="open" data-v="${esc(e.id)}">${who(e)}<td>${esc(e.it.code)}${n ? `<br><small class="dot">確かめる欄 ${n}</small>` : ''}</td><td class="n">${yen(b)}</td><td class="n">${sign(c.now.total - b)}円</td><td class="n">${secOf(e, c)}</td><td class="n fig">${yen(c.now.total)}</td></tr>`; }).join('') || '<tr><td colspan="7"><small>見つかりません</small></td></tr>'}</tbody></table></div>${hit.length > MAX ? `<p class="sub" style="margin-top:8px">${hit.length.toLocaleString()}件のうち新しい${MAX}件を出しています。探して絞り込んでください。</p>` : ''}</section>` : ''}
      ${HOOK.master()}
      <section><div class="phead"><div><h2>見本の計算書の品番</h2><p class="sub">${same === org.length ? `${org.length}品番とも、計算書と同じ金額で計算できています。` : `${org.length}品番のうち${same}品番が、計算書と同じ金額です。`}</p></div><span class="sp"></span><button class="btn" id="csvall" data-act="csvall">CSVに書き出す</button></div>
      <div class="scroll"><table><thead><tr><th>品番</th><th>形</th><th class="n">計算書</th><th class="n">図面・表から</th><th class="n">差</th><th>計算書と一番違う所</th><th class="n">1本の時間</th><th class="n">使う原価</th></tr></thead><tbody>
      ${org.map(({ e, c }) => { const m = biggest(c.rows, S.work.picks[e.id]), d = m ? diff(m) : 0; return `<tr class="go" data-act="open" data-v="${esc(e.id)}">${who(e)}
        <td class="n">${yen(c.a.total)}</td><td class="n">${yen(c.b.total)}</td><td class="n">${sign(gapOf(c.b.total, c.a.total))}円</td>
        <td>${Math.abs(d) >= 1 ? `<span class="dot">${esc(m.label)}</span><br><small>計算書 ${yen(m.a ? m.a.amount : 0)}、図面・表 ${yen(m.b ? m.b.amount : 0)}</small>` : '<small>大きな差なし</small>'}</td><td class="n">${secOf(e, c)}</td><td class="n fig">${yen(c.now.total)}</td></tr>`; }).join('')}</tbody></table></div></section>
      <section><h2>確かめたいこと</h2><p class="sub" style="margin-bottom:10px">残り${left}件。答えを書いておくと、原価の画面にも出ます。</p><ul class="ask askall">${org.map(x => asks(x.e.id, true)).join('')}</ul></section></div>`;
  }
  function sideItems() {
    const li = e => `<li><button id="s-${esc(e.id)}" data-act="open" data-v="${esc(e.id)}" ${e.id === U.id ? 'aria-current="true"' : ''}><b>${esc(e.name)}</b><span>${jp(calc(e).now.total)}</span><small>${esc(e.pipe.mat)}　${dims(e.pipe)}</small></button></li>`;
    const q = word(U.find), es = entries().filter(e => hits(e, q)), org = es.filter(e => !e.custom), all = es.filter(e => e.custom).reverse(), cus = all.slice(0, 60), now = all.find(e => e.id === U.id); if (now && !cus.includes(now)) cus.unshift(now);
    return `${cus.length ? `<p>作った品番</p><ul>${cus.map(li).join('')}</ul>${all.length > cus.length ? `<p>ほか${(all.length - cus.length).toLocaleString()}件。上で探してください</p>` : ''}` : ''}${org.length ? `<p>見本の計算書の品番</p><ul>${org.map(li).join('')}</ul>` : ''}${es.length ? '' : '<p>見つかりません</p>'}`;
  }
  const sideList = () => `<aside class="side"><input id="find" type="search" placeholder="品番・寸法で探す" aria-label="品番・寸法で探す" autocomplete="off" value="${esc(U.find || '')}"><div id="sitems">${sideItems()}</div><button class="btn" id="new2" data-act="new">見積もりを始める</button></aside>`;
  function srcText(b) {
    switch (b.src) {
      case 'table': return (/測った値|の表/.test(b.ref) ? '' : '表 ') + b.ref;
      case 'estimate': return b.far ? '推定　近い実測なし' : `近い欄から推定　±${b.err.toFixed(2)}分`;
      case 'none': return `${b.why}。計算に入っていません`;
      default: return b.ref;
    }
  }
  const detail = (s, label) => s.text ? esc(label && label.endsWith('　' + s.text.split('　')[0]) ? s.text.split('　').slice(1).join('　') : s.text).replace('　', '<br>') : s.min != null ? s.min.toFixed(2) + '分' : '';
  const pct = v => String(Math.round(v * 1000) / 10 || 0).replace('-', '−') + '%', yen1 = v => (Math.round(v * 10) / 10).toLocaleString('ja-JP') + '円';
  function lineRow(r, c, custom) {
    const p = c.picks[r.key], hand = p && typeof p === 'object', cur = hand ? 'hand' : p || c.def, u = C.used(r, p, c.def), split = !custom && r.key !== 'out' && Math.abs(diff(r)) >= 0.5;
    const cell = (k, s) => { if (!s) return '<span class="plain">—</span>'; const d = detail(s, r.label) + (k === 'b' && s.up && s.src !== 'none' ? `　＋${pct(s.up)}` : ''), body = `${s.src === 'none' ? '—' : yen(s.amount)}<small>${s.src === 'estimate' ? `<span class="est">${d}</span>` : d}</small>`; return split ? `<button class="val" id="v-${r.key}-${k}" data-act="pick" data-k="${r.key}" data-v="${k}" aria-pressed="${cur === k}">${body}</button>` : `<span class="plain">${body}</span>`; };
    const note = [r.a && r.a.note ? `計算書は${r.a.note}` : '', ...(r.b ? srcText(r.b).split('　単価を更新').map((s, i) => i ? '単価を更新' + s : s) : []), r.b && r.b.ask ? '単価が円/本の可能性あり。単位を確認' : '', r.unit === '分' && r.mach ? `1分　人${yen1(r.charge)}＋機械${yen1(r.mach)}` : ''].filter(Boolean);
    return `<tr id="r-${r.key}"><td><span class="lab ${split || (r.b && r.b.src === 'none' && cur === 'b') ? 'dot' : ''}">${esc(r.label)}</span>${note.map(n => `<small>${esc(n)}</small>`).join('')}${HOOK.line ? HOOK.line(r) : ''}</td>${custom ? '' : `<td class="c">${cell('a', r.a)}</td>`}<td class="c">${cell('b', r.b)}</td>
      <td class="c"><div class="hand ${hand ? 'on' : ''}">${inp('h-' + r.key, hand ? p.hand : '', { set: 'hand', k: r.key, label: r.label + 'を手で直す', name: r.label, min: 0, max: r.unit === '分' ? 999 : 9999999 })}<span>${r.unit}</span></div></td><td class="n fig">${yen(u.amount)}</td></tr>`;
  }
  function formCustom(e, c) {
    const x = e.custom, p = x.pipe, sp = e.spec, found = C.pipeOf(D(), e.it, p, x.pipeCode), h = e.it, cand = C.pipesFor(D(), p.mat, p.od, p.t);
    return `<fieldset><legend>寸法と材料</legend><div class="form">
      ${field('材質', 'f-mat', p.mat, { set: 'pipe', k: 'mat', text: 1, list: 'mats', must: 1 })}${field('外径 mm', 'f-od', p.od, { set: 'pipe', k: 'od', min: 6, max: 101.6, must: 1 })}${field('肉厚 mm', 'f-t', p.t, { set: 'pipe', k: 't', min: 0.5, max: 12, must: 1 })}${field('長さ mm', 'f-len', p.len, { set: 'pipe', k: 'len', min: 20, max: 6000, must: 1 })}
      ${field('材料単価 円/kg', 'f-price', x.price, { set: 'x', k: 'price', min: 1, max: 99999, ph: found ? String(kg1(found)) : String(h.pipe.price), hint: found ? '空欄なら鋼管の表の単価' : '表にない寸法。空欄なら元の単価' })}${field('曲げ回数', 'f-bends', sp.bends, { set: 'spec', k: 'bends', min: 0, max: 14, int: 1, must: 1 })}${field('曲げR mm', 'f-R', sp.R, { set: 'spec', k: 'R', min: 1, max: 999, hint: 'φ21.7超で1Dの判定に使用' })}${field('年間本数', 'f-qty', x.qty, { set: 'x', k: 'qty', min: 1, max: 9999999, int: 1 })}
      ${cand.length > 1 ? `<label class="f w2">使う鋼管<select id="f-pc" data-set="x" data-k="pipeCode">${cand.map(q => `<option value="${esc(q.code)}" ${q === found ? 'selected' : ''}>${esc(q.code)}　${kg1(q)}円/kg　${esc(q.sup || '')}</option>`).join('')}</select><em>同じ寸法が${cand.length}件あります</em></label>` : ''}</div></fieldset>
      ${HOOK.heir(e, c)}
      <fieldset><legend>購入部品</legend>${sp.parts.map((q, i) => { const lp = D().parts[q[0]]; return `<div class="rows3">${inp('p-c' + i, q[0], { set: 'part', k: 0, i, text: 1, list: 'parts', label: '部品の品番', ph: '部品の品番' })}${inp('p-n' + i, q[1], { set: 'part', k: 1, i, min: 0, max: 999, label: '個数', must: 1 })}${inp('p-p' + i, q[2], { set: 'part', k: 2, i, min: 0, max: 999999, label: '単価', ph: lp != null ? lp + '円' : '単価 円' })}<button class="x" id="p-x${i}" data-act="delpart" data-i="${i}">外す</button></div>`; }).join('')}<button class="txt" id="addpart" data-act="addpart">部品を足す</button></fieldset>
      <fieldset><legend>溶接</legend>${sp.welds.map((w, i) => `<div class="rowsw"><select id="w-h${i}" data-set="weld" data-k="how" data-i="${i}" aria-label="溶接${i + 1}のしかた">${Object.entries(C.HOW).map(([k, h]) => `<option value="${k}" ${k === (w.how || 'co2') ? 'selected' : ''}>${h.pick}</option>`).join('')}</select><label>φ${inp('w-o' + i, w.od, { set: 'weld', k: 'od', i, min: 6, max: 101.6, must: 1, label: `溶接${i + 1}の外径` })}</label><label>${inp('w-n' + i, w.n, { set: 'weld', k: 'n', i, min: 0, max: 20, int: 1, must: 1, label: `溶接${i + 1}のか所数` })}か所</label><button class="x" id="w-x${i}" data-act="delweld" data-i="${i}">外す</button></div>`).join('')}
      <div class="wtools"><button class="txt" id="addweld" data-act="addweld">溶接を足す</button>${sp.welds.some(w => !C.HOW[w.how || 'co2'].main) ? `<label class="ck"><input type="checkbox" id="f-tack" data-set="tack" ${tackOf(e) ? 'checked' : ''}>CO2溶接は仮付けあり</label>` : ''}${sp.welds.some(w => C.HOW[w.how || 'co2'].main) ? '<small>TIG・ろう付けは、仮付けの時間も足します</small>' : ''}</div></fieldset>
      <fieldset><legend>仕上げ・梱包</legend><div class="form">${field('1釜の本数', 'f-kiln', x.kilnN ?? h.kiln.n, { set: 'x', k: 'kilnN', min: 1, max: 9999, int: 1, must: 1 })}<label class="f">塗装<select id="f-paint" data-set="painted"><option value="0">なし</option><option value="1" ${sp.painted ? 'selected' : ''}>あり</option></select></label>${sp.painted ? field('ハンガー数', 'f-hang', x.hangerN ?? (h.hanger.n || ''), { set: 'x', k: 'hangerN', min: 0, max: 99 }) : ''}${field('梱包 分', 'f-pack', x.packMin ?? h.packing.min, { set: 'x', k: 'packMin', min: 0, max: 99, must: 1 })}</div></fieldset>
      <datalist id="mats">${[...new Set(D().pipes.map(q => q.mat))].map(m => `<option value="${esc(m)}">`).join('')}</datalist><datalist id="parts">${Object.entries(D().parts).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}円</option>`).join('')}</datalist>`;
  }
  const tackOf = e => e.spec.tack ?? e.it.proc2.some(l => l.label === '仮付け');
  function lotSection(e) {
    return `<section><h3>1回に作る本数</h3>${field('本数', 'lot', S.work.lots[e.id], { set: 'lot', k: e.id, min: 1, max: 9999999, int: 1, ph: '例 300' })}<button class="txt" id="toplace" data-act="tab" data-v="place" style="margin-top:8px">本数と作る場所で比べる</button></section>`;
  }
  const plate = e => `<dl class="plate">${[['図面番号', esc(e.it.drawingNo)], ['材質', esc(e.pipe.mat)], ['外径', 'φ' + esc(e.pipe.od)], ['肉厚', esc(e.pipe.t)], ['長さ', esc(e.pipe.len.toLocaleString())], ['曲げ', e.spec.bends ? `${esc(e.spec.bends)}回${e.spec.R ? `　R${esc(e.spec.R)}` : ''}` : 'なし'], ['仕上げ', finish(e.spec)], ...(e.qty ? [['年間', esc(e.qty.toLocaleString()) + '本']] : [])].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const KIND = { material: 'buy', parts: 'buy', surface: 'fin', packing: 'fin', setup: 'oth', out: 'oth', freight: 'oth' }, SHORT = { parts: '部品・塗料', proc1: '切断・曲げ', weld: '溶接・検査', surface: 'パーカー・塗装', freight: '運賃・梱包材' };
  function dimBar(c) {
    const t = c.now.total, l = [...GROUPS, ['freight', '運賃ほか']].map(([k, n]) => ({ k, n: SHORT[k] || n, v: c.now.groups[k] || 0 })).filter(g => g.v > 0), head = '<path d="M0 4 12 0V8z"/></svg>';
    return `<div class="dim"><div class="ar"><svg class="l" viewBox="0 0 12 8" aria-hidden="true">${head}<svg class="r" viewBox="0 0 12 8" aria-hidden="true">${head}<b><small>1本の原価</small>${yen(t)}</b></div><ul>${l.map(g => { const p = g.v / t * 100; return `<li class="${KIND[g.k] || ''} ${p < 9 ? 'no' : p < 22 ? 'mid' : ''}" style="--w:${p.toFixed(2)}" title="${g.n}　${yen(g.v)}（${p.toFixed(0)}%）"><i></i><span>${g.n}<b>${yen(g.v)}</b></span></li>`; }).join('')}</ul>${c.now.mac ? `<p class="sub" style="margin-top:8px">時間でかかる分　人 ${yen(c.now.man)}　機械 ${yen(c.now.mac)}</p>` : ''}</div>`;
  }
  const missOf = c => c.rows.filter(r => C.used(r, c.picks[r.key], c.def).from === 'b' && r.b && r.b.src === 'none');
  function vCost() {
    const e = entry(U.id) || entries()[0]; U.id = e.id;
    if (U.back && U.back.item !== e.id) U.back = null; if (U.cseen !== e.id) { U.cseen = e.id; U.ht = performance.now(); }
    const c = calc(e), x = e.custom, m = x ? null : biggest(c.rows, S.work.picks[e.id]), hole = holesOf(c), edited = Object.keys(S.work.picks[e.id] || {}).length;
    const baseTotal = x && C.total(e.it, C.rows(D(), e.it, null, S.work.lots[e.id]), null, 'b').total, over = S.work.spec[e.id] || {};
    main.innerHTML = `<div class="work">${sideList()}<div class="body"><div class="bar"><div class="t">${x ? inp('f-name', x.name, { set: 'x', k: 'name', text: 1, cls: 'name', label: '品番', must: 1 }) : `<h2>${esc(e.name)}</h2>`}<p class="sub">${x ? `${esc(e.lost || e.it.code)} をもとに作成　${esc(e.pipe.mat)} ${dims(e.pipe)}　${finish(e.spec)}` : '見本の計算書がある品番'}</p></div>
      <dl class="sums">${x ? `<div><dt>元の品番</dt><dd>${jp(baseTotal)}<i>円</i></dd></div><div><dt>差</dt><dd>${sign(gapOf(c.now.total, baseTotal))}<i>円</i></dd></div>` : `<div><dt>計算書</dt><dd>${jp(c.a.total)}<i>円</i></dd></div><div><dt>図面・表から</dt><dd>${jp(c.b.total)}<i>円</i></dd></div>`}${HOOK.sum(e, c)}<div class="now"><dt>使う原価${c.now.groups.setup ? `（1回${S.work.lots[e.id].toLocaleString()}本）` : C.PROCS.some(([k]) => D().rule && (D().rule.proc[k] || {}).setup > 0) ? '（段取りを除く）' : ''}</dt><dd id="now">${jp(c.now.total)}<i>円</i></dd>${c.now.missing.length ? `<button class="txt dot" id="tomiss" data-act="tomiss">計算に入っていない ${c.now.missing.length}件</button>` : ''}</div></dl>
      <div class="acts"><button class="btn" id="copy" data-act="copy">もとにして作る</button><button class="btn main" id="toquote" data-act="toquote">見積書に入れる</button></div></div>
      <div class="cols"><div>
      ${e.lost ? `<p class="warn">もとの ${esc(e.lost)} の計算書がなくなったので、近い ${esc(e.it.code)} の計算書で計算しています。</p>` : ''}${hole.length ? `<p class="warn" id="hole">計算書の金額が空欄なので、0円で計算しています：${holeText(hole)}　<button class="txt" id="jump0" data-act="jump" data-v="${hole[0].key}">この行で使う方を選ぶ</button></p>` : ''}${c.now.missing.length ? `<p class="warn">計算に入っていない項目があります: ${esc(c.now.missing.join('、'))}。下の表の「手で直す」に入れてください（かからない時は0）。<button class="txt" id="tomiss2" data-act="tomiss">その行へ</button></p>` : ''}
      ${x ? formCustom(e, c) : `${plate(e)}${m && !hole.includes(m) && Math.abs(diff(m)) >= 1 ? `<div class="next"><b>計算書と一番違う所</b><span>${esc(m.label)}　計算書 ${yen(m.a ? m.a.amount : 0)}、図面・表 ${yen(m.b ? m.b.amount : 0)}</span><button class="txt" id="jump" data-act="jump" data-v="${m.key}">この行を見る</button></div>` : ''}`}
      ${c.how ? `<div class="next"><b>${esc(C.WHAT[c.how.what].name)}を${esc(placeOf(c.how.place).name)}に頼む計算です</b><button class="txt" id="unmake" data-act="unmake">社内で全部作る計算に戻す</button></div>` : ''}
      ${dimBar(c)}
      <div class="seg" id="tabs" style="margin-bottom:12px">${[['yen', '金額の内訳'], ['sec', '時間の内訳'], ['place', '本数と作る場所']].map(([k, t]) => `<button id="tab-${k}" data-act="tab" data-v="${k}" aria-pressed="${(U.tab || 'yen') === k}">${t}</button>`).join('')}</div>
      ${U.tab === 'sec' ? HOOK.time(e, c) : U.tab === 'place' ? HOOK.place(e) : `<div class="scroll"><table class="lines"><thead><tr><th>工程</th>${x ? '' : '<th class="n">計算書</th>'}<th class="n">${x ? '計算した値' : '図面・表から'}</th><th class="n">手で直す</th><th class="n">使う金額</th></tr></thead><tbody>
      ${GROUPS.map(([k, n]) => { const rs = c.rows.filter(r => r.group === k); return rs.length ? `<tr class="g"><td colspan="${x ? 3 : 4}">${n}</td><td class="n">${yen(c.now.groups[k])}</td></tr>${rs.map(r => lineRow(r, c, x)).join('')}` : ''; }).join('')}
      <tr class="s"><td colspan="${x ? 3 : 4}">運賃・梱包材　<small style="display:inline">小計の${(e.it.freight * 100).toFixed(2)}%＋${e.it.pack}円</small></td><td class="n fig">${yen(c.now.freight)}</td></tr><tr class="s t"><td colspan="${x ? 3 : 4}">原価</td><td class="n">${yen(c.now.total)}</td></tr></tbody></table></div>
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">${x ? '' : `<button class="btn" id="allb" data-act="allb">すべて図面・表の値にする</button>`}<button class="btn" id="clear" data-act="clear" ${edited ? '' : 'disabled'}>${x ? '手入力を消す' : '計算書の値に戻す'}</button><button class="btn" id="csv" data-act="csv">CSVに書き出す</button>${x ? '<span class="sp"></span><button class="x" id="del" data-act="delitem">この品番を削除</button>' : ''}</p>`}</div>
      <div class="rail">${drawSection(e)}${HOOK.kin(e)}
      ${x ? '' : `<section><h3>図面から拾った値</h3><div class="form" style="grid-template-columns:1fr 1fr">${field('曲げ回数', 'o-bends', e.spec.bends, { set: 'over', k: 'bends', min: 0, max: 14, int: 1, must: 1 })}${field('曲げR mm', 'o-R', e.spec.R, { set: 'over', k: 'R', min: 1, max: 999 })}</div>${Object.keys(over).length ? '<button class="txt" id="unover" data-act="unover">最初の値に戻す</button>' : ''}</section>`}
      ${U.tab === 'place' ? '' : lotSection(e)}
      ${!x && e.it.ask.length ? `<section><h3>確かめたいこと</h3><ul class="ask">${asks(e.id)}</ul></section>` : ''}</div></div></div></div>`;
  }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const DAYNG = '日付は 1/8 のように入れてください';
  function dayIn(t) {
    t = String(t || '').normalize('NFKC').trim(); if (!t) return ''; const m = /^(?:(20\d\d)\s*[年\/.\-]\s*)?(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})\s*日?\s*(?:\(.\))?$/.exec(t); if (!m) return null;
    const n = new Date(today() + 'T00:00'), at = y => { const d = new Date(y, m[2] - 1, +m[3]); return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] ? d : null; }; let d = at(m[1] ? +m[1] : n.getFullYear()); if (!m[1] && (!d || (n - d) / 864e5 > 60)) d = at(n.getFullYear() + 1) || d;
    return d && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const dayText = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? `${+m[2]}/${+m[3]}(${'日月火水木金土'[new Date(s + 'T00:00').getDay()]})` : ''; };
  const jdate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? `${+m[1]}年${+m[2]}月${+m[3]}日` : plain(s); };
  const quoteNo = w => { const d = today().replace(/-/g, ''); let n = 1; while (w.quotes.some(q => q.no === `${d}-${n}`)) n++; return `${d}-${n}`; };
  const keep = s => (/\d\s*[月/.\-]\s*\d/.test(s || '') ? '' : s || '');
  const newQuote = (w, to = '') => { const same = to && w.quotes.find(q => q.to === to), b = same || w.quotes[0] || {}, q = { id: S.nextId('q'), to, person: S.share && S.me ? S.me.name : b.person || '', no: quoteNo(w), date: today(), valid: keep(b.valid), delivery: same ? keep(b.delivery) : '', note: same ? keep(b.note) : '', lines: [] }; w.quotes.unshift(q); return q; };
  const addLine = (q, id, n) => {
    const e = entry(id), qty = n || S.work.lots[id] || e.qty || 1, cost = calcFor(e, qty).now.total, own = latest().find(d => d.item === id), last = q.to && S.work.quotes.find(k => k !== q && k.to === q.to && k.lines.length), add = last ? last.lines[0].unit / last.lines[0].costAt : 0;
    q.lines.push({ lid: S.nextId('l'), item: id, name: e.name, qty, unit: own ? own.final : Math.max(1, Math.round(cost * (add || 1))), costAt: cost, ...(own ? { by: `${jdate(own.date)}に決まった単価` } : add ? { by: `${q.to}への前回と同じ上乗せ` } : {}) });
  };
  function replyText(q) {
    const sub = q.lines.reduce((s, l) => s + l.unit * l.qty, 0);
    return [`${q.to || '（宛先）'}`, 'ご担当者様', '', 'いつもお世話になっております。', `株式会社見本パイプ${q.person ? `の${q.person}` : ''}です。`, '', `ご依頼の${q.lines.length > 1 ? `${q.lines.length}点の` : ''}お見積書をお送りします。`, '', ...q.lines.map(l => { const e = entry(l.item); return `・${(e && e.custom && e.custom.no) || (e ? e.name : l.name)}　${l.qty.toLocaleString()}本　単価 ${yen(l.unit)}`; }), `・小計（税抜）　${yen(sub)}`, ...(q.no ? [`・見積番号　${q.no}`] : []), ...(q.delivery ? [`・納期　${q.delivery}`] : []), ...(q.valid ? [`・有効期限　${q.valid}`] : []), '', 'ご確認をお願いいたします。'].join('\n');
  }
  const waiting4 = () => S.work.quotes.filter(q => q.sent && q.lines.some(l => !l.won));
  const stage = q => !q.lines.length ? '' : !q.sent ? 'まだ' : q.lines.every(l => l.won) ? '決まった' : '返事待ち';
  const faultOf = l => { const e = entry(l.item), c = e && calcFor(e, l.qty), cost = Math.round(c ? c.now.total : l.costAt); return { cost, low: l.unit < cost, flat: l.unit === cost, miss: c ? (c.now.missing || []).length : 0, todo: e ? ctx.heir.todo(e).length : 0, one: l.qty === 1 }; };
  const sigOf = q => JSON.stringify([q.id, q.lines.map(l => { const f = faultOf(l); return [l.lid, l.item, l.unit, l.qty, f.cost, f.miss, f.todo]; })]);
  const gate = act => { if (ngStop()) return true; if (U.rej && performance.now() - U.rej.at <= 600) { toast(U.rej.msg, false, 5000); U.focus = U.rej.id; return true; } const q = quote(), s = sigOf(q), l = q.sent ? [] : q.lines.filter(l => { const f = faultOf(l); return f.low || f.flat || f.miss || f.todo || f.one; }); if (!l.length || U.qsure === s) return false; U.qask = { act, sig: s }; U.focus = 'q-fix'; return true; };
  const far = (v, u) => !!v && !!u && (v * 2 <= u || v >= u * 2);
  function vQuote() {
    const qs = S.work.quotes, q = qs.find(x => x.id === U.quote) || qs[0]; U.quote = q ? q.id : null;
    const side = `<aside class="side"><ul>${qs.map(x => `<li><button id="q-${esc(x.id)}" data-act="openq" data-v="${esc(x.id)}" ${x === q ? 'aria-current="true"' : ''}><b title="${esc(x.to || '')}">${esc(x.to || '宛先なし')}</b><span>${stage(x)}</span><small>${x.lines.length ? `${esc((entry(x.lines[0].item) || x.lines[0]).name)}${x.lines.length > 1 ? ` ほか${x.lines.length - 1}件` : ''}　` : ''}${esc(dayText(x.date).replace(/\(.*/, '') || jdate(x.date))}</small></button></li>`).join('')}</ul><button class="btn" id="newq" data-act="newq">新しい見積書</button></aside>`;
    if (!q) { main.innerHTML = `<div class="work">${side}<div class="body"><div class="blank"><p>見積書はまだありません。</p><button class="btn main" id="newq2" data-act="newq">新しい見積書を作る</button></div></div></div>`; return; }
    const F = (n, k, o = {}) => `<label class="${q[k] ? '' : 'noprint'}"><span>${n}</span>${inp('qf-' + k, q[k], { set: 'q', k, text: 1, name: n, ...o })}<span class="po">${esc(q[k])}</span></label>`;
    const ls = q.lines.map((l, i) => { const e = entry(l.item), c = e && calcFor(e, l.qty); return { l, i, e, cost: c ? c.now.total : l.costAt, hole: c ? holesOf(c) : [], miss: c ? c.now.missing : [], sec: c ? C.times(c.rows, c.picks, c.def, runOf(l.item, l.qty)) : null, run: c && (c.now.groups.setup || c.now.groups.out) ? runOf(l.item, l.qty) : 0 }; });
    const sub = q.lines.reduce((s, l) => s + l.unit * l.qty, 0), tax = Math.floor(sub * 0.1), pay = l => (q.sent && l.won) || l.unit, wons = q.sent ? q.lines.filter(l => l.won).length : 0, got = q.lines.reduce((s, l) => s + pay(l) * l.qty, 0), gain = ls.reduce((s, x) => s + (pay(x.l) - Math.round(x.cost)) * x.l.qty, 0), work = ls.reduce((s, { l, sec }) => s + (sec ? sec.full * l.qty + sec.setup * Math.ceil(l.qty / runOf(l.item, l.qty)) : 0), 0);
    const addOf = x => (Math.round((x.l.unit / (Math.round(x.cost) || x.cost) - 1) * 1000) / 10).toFixed(1).replace(/^-0\.0$/, '0.0'), adds = [...new Set(ls.map(addOf))], nos = f => ls.filter(f).map(x => x.i + 1).join('・');
    const low = nos(x => x.l.unit < Math.round(x.cost)), flat = nos(x => x.l.unit === Math.round(x.cost)), gone = nos(x => x.miss.length), todo = nos(x => x.e && ctx.heir.todo(x.e).length), one = nos(x => x.l.qty === 1), warn = q.sent || !ls.length ? '' : [low && `原価より安い行があります（No.${low}）`, flat && `単価が原価のままの行があります（No.${flat}）`, gone && `計算に入っていない物がある行があります（No.${gone}）`, todo && `確かめていない欄がある行があります（No.${todo}）`, one && `本数が1本の行があります（No.${one}）`].filter(Boolean).join('。');
    const bad = !!(low || flat) && !q.sent || gain <= 0 && ls.length > 0, askNow = U.qask && U.qask.sig === sigOf(q) ? U.qask.act : null;
    const side2 = ({ l, i, e, cost, hole, miss, run }) => `<div class="mg"><span class="n" title="原価"><i class="lb">原価</i>${yen(cost)}</span><i class="lb add">上乗せ %</i>${inp('la-' + i, addOf({ l, cost }), { set: 'line', k: 'add', i, min: -99, max: 999, label: '上乗せ', must: 1 })}<span class="n ${pay(l) < Math.round(cost) ? 'dot' : ''}" title="1本の利益"><i class="lb">1本の利益</i>${sign(pay(l) - Math.round(cost))}円</span>${q.sent ? '<span></span>' : `<button class="x" id="lx-${i}" data-act="delline" data-i="${i}">外す</button>`}
      ${run ? `<p>1回${run.toLocaleString()}本で作る時の原価</p>` : ''}${!q.sent && Math.abs(cost - l.costAt) >= 0.5 ? `<p class="dot">原価が${yen(l.costAt)}から変わりました　<button class="txt" id="re-${i}" data-act="recalc" data-i="${i}">単価を計算し直す</button></p>` : ''}${hole.length ? `<p class="dot">計算書が空欄で、0円のまま：${holeText(hole)}</p>` : ''}${miss.length ? `<p class="dot">計算に入っていない：${esc(miss.map(m => m.replace(/　/g, ' ')).join('、'))}</p>` : ''}${e && ctx.heir.todo(e).length ? `<p class="dot">まだ確かめていない欄：${esc(ctx.heir.names(e).join('、'))}</p>` : ''}${l.won ? (q.sent ? '' : `<p>前に決まった単価は${yen(l.won)}です。単価か本数を変えると、返事待ちから始まります</p>`) : l.by ? `<p>${esc(l.by)}</p>` : hintPrice(e, cost, i, l.unit, q.to, q.sent)}${q.sent && e ? `<label class="won">決まった単価${inp('lw-' + i, l.won, { set: 'won', i, min: 1, max: 99999999, label: '決まった単価', ph: '円' })}</label>${far(l.won, l.unit) ? `<p class="dot">出した単価は${yen(l.unit)}です。けたを確かめてください</p>` : ''}` : ''}</div>`;
    main.innerHTML = `<div class="work">${side}<div class="body qd"><div class="bar"><div class="t"><h2>見積書</h2><p class="sub">${[q.sent ? `${jdate(q.sent)}に出しました` : '', q.hope ? `希望納期　${jdate(q.hope)}` : '', q.subject ? `件名「${esc(q.subject)}」` : ''].filter(Boolean).join('　') || '紙の上に、そのまま書けます'}${q.sent ? '　直す時は、先に「まだ」に戻してください' : ''}</p></div><dl class="sums"><div><dt>作る時間</dt><dd>${work ? (work / 3600).toLocaleString('ja-JP', { maximumFractionDigits: 1 }) : 0}<i>時間</i></dd></div><div><dt>${wons ? (wons === q.lines.length ? '決まった利益' : '利益（一部決定）') : '利益'}</dt><dd class="${bad ? 'low' : ''}" id="q-gain">${jp(gain)}<i>円</i></dd></div><div><dt>利益率</dt><dd class="${bad ? 'low' : ''}">${pct(got ? gain / got : 0)}</dd></div><div class="now"><dt>小計（税抜）</dt><dd id="qsum">${jp(sub)}<i>円</i></dd></div></dl><div class="acts"><button class="btn" id="qreply" data-act="qreply" ${q.lines.length ? '' : 'disabled'}>返信文をコピー</button><button class="btn" id="qsent" data-act="qsent" ${q.lines.length ? '' : 'disabled'}>${q.sent ? '「まだ」に戻す' : '出した'}</button><button class="btn ${q.sent ? '' : 'main'}" id="print" data-act="print" ${q.lines.length ? '' : 'disabled'}>印刷・PDF</button></div></div>
      <div class="pkey noprint">${warn ? `<p class="dot" id="q-warn">${warn}</p>${askNow ? `<span class="btns"><button class="btn main" id="q-fix" data-act="qfix">${one ? '本数を直す' : low || flat ? '単価を直す' : gone ? '原価を直す' : '欄を確かめる'}</button><button class="btn" id="q-go" data-act="qgo">${{ print: 'このまま印刷する', qreply: 'このまま返信文をコピー', qsent: 'このまま「出した」にする' }[askNow]}</button></span>` : ''}` : q.sent ? '<p></p>' : '<p><b>青い字</b>の所は、そのまま書き換えられます</p>'}${ls.length && !q.sent ? `<label class="${warn ? 'dot' : ''}">${ls.length > 1 ? '全部に同じ上乗せ' : '上乗せ'}${inp('qall', adds.length === 1 ? adds[0] : '', { set: 'qall', min: -99, max: 999, label: ls.length > 1 ? '全部に同じ上乗せ' : '上乗せ', ph: '行ごと' })}<i>%</i></label>` : ''}${q.sent ? '' : `<label class="${q.ask || (q.due && q.due <= today()) ? 'dot' : ''}">${q.ask ? '回答期限を確かめてください' : '回答期限'}${inp('qf-due', dayText(q.due), { set: 'q', k: 'due', text: 1, name: '回答期限', ph: '例 1/8' })}</label>${q.ask ? '<button class="txt" id="q-nodue" data-act="nodue">期限なし</button>' : ''}`}</div>
      <div class="paper"><h1>見積書</h1><div class="ptop"><div class="l"><label class="to">${inp('qf-to', q.to, { set: 'q', k: 'to', text: 1, ph: '会社名', label: '宛先' })}<span class="po">${esc(q.to) || '　'}</span><span class="on">御中</span></label><p class="lead">下記のとおり、お見積り申し上げます。</p><p class="pay"><span>お見積金額（税込）</span><b>${jp(sub + tax)}<i>円</i></b></p></div><div class="r">${F('見積番号', 'no')}<label><span>日付</span><input type="date" id="qf-date" value="${esc(q.date)}" data-set="q" data-k="date"><span class="po">${esc(jdate(q.date))}</span></label><p class="co"><b>株式会社 見本パイプ</b><br>〒000-0000<br>見本県見本市見本町1-2-3</p>${F('担当', 'person')}</div></div>
      <div class="qt"><div class="qr h"><div class="no">No.</div><div>品番・仕様</div><div>数量</div><div>単価</div><div>金額</div><div class="gap"></div><div class="mg"><p class="cap"><b>社内だけ</b>印刷には出ません</p><span class="n">原価</span><span class="n">上乗せ %</span><span class="n">1本の利益</span><span></span></div></div>
      ${ls.map(x => { const { l, i, e } = x; return `<div class="qr"><div class="no">${i + 1}</div><div>${e ? `<button class="code" id="ql-${i}" data-act="open" data-v="${esc(l.item)}">${esc(e.name)}</button><small>${esc(e.pipe.mat)}　${dims(e.pipe)}　${finish(e.spec)}</small>` : `<b class="fig">${esc(l.name)}</b><small class="noprint">品番は削除済み</small>`}</div><div class="n">${inp('lq-' + i, l.qty.toLocaleString(), { set: 'line', k: 'qty', i, min: 1, max: 9999999, int: 1, label: '数量', must: 1 })}<i class="u">本</i><span class="po">${esc(l.qty.toLocaleString())}本</span></div><div class="n">${inp('lu-' + i, l.unit.toLocaleString(), { set: 'line', k: 'unit', i, min: 1, max: 99999999, label: '単価', must: 1 })}<i class="u">円</i><span class="po">${yen(l.unit)}</span></div><div class="n fig">${yen(l.unit * l.qty)}</div><div class="gap"></div>${side2(x)}</div>`; }).join('')}
      <div class="qft"><div class="add noprint">${q.sent ? '' : pickItem('品番を足す', 'addline', '', { set: 'addline' })}</div><div class="qsum"><span>小計</span><b>${yen(sub)}</b><span>消費税 10%</span><b>${yen(tax)}</b><span class="z">合計</span><b class="z">${yen(sub + tax)}</b></div><div class="gap"></div><div class="mg all noprint"></div></div></div>
      <div class="pn ${q.delivery || q.valid || q.note ? '' : 'noprint'}">${F('納期', 'delivery', { ph: '例　ご注文から3週間' })}${F('有効期限', 'valid', { ph: '例　発行から1か月' })}${F('備考', 'note')}</div></div>
      <p class="n noprint" style="margin-top:14px;text-align:left"><button class="x" id="delq" data-act="delquote">この見積書を削除</button></p></div></div>`;
    if (q.sent) main.querySelectorAll('.paper input:not([id^=lw-])').forEach(n => { n.readOnly = true; n.classList.add('ro'); });
  }
  function dealRow(x) { const e = entry(x.item), cost = e ? calcFor(e, x.qty).now.total : x.costAt; return { x, e, cost, gain: x.final - cost, rate: (x.final - cost) / x.final }; }
  const latest = () => { const m = new Map(); S.work.deals.forEach(x => { const o = m.get(x.item); if (!o || x.date > o.date) m.set(x.item, x); }); return [...m.values()]; };
  function guess(e, cost, to) {
    const all = latest(), own = all.find(x => x.item === e.id); if (own) return { price: own.final, from: `前回 ${jdate(own.date)}${own.qty ? `・${own.qty.toLocaleString()}本` : ''}` };
    const m = ctx.master.last((e.custom && e.custom.no) || e.name, to); if (m) return { price: Math.round(m.final), from: `登録した単価${m.date ? ` ${jdate(m.date)}` : ''}${m.qty ? `・${m.qty.toLocaleString()}本` : ''}` };
    const g = C.expect(all.map(dealRow).filter(r => r.e).map(r => ({ name: r.e.name, od: r.e.pipe.od, len: r.e.pipe.len, mat: r.e.pipe.mat, bends: r.e.spec.bends, ratio: r.x.final / r.cost })), { ...e.pipe, bends: e.spec.bends }, cost);
    return g && { price: g.price, from: `似た ${g.used[0]}${g.used.length > 1 ? `ほか${g.used.length - 1}件` : ''} から` };
  }
  function hintPrice(e, cost, i, unit, to, sent) { const g = e && guess(e, cost, to); return !g ? '' : `<p>${esc(g.from)}　${g.price === Math.round(unit) ? `${yen(g.price)}と同じ` : sent ? yen(g.price) : `<button class="txt" id="lg-${i}" data-act="useguess" data-i="${i}" data-v="${g.price}">${yen(g.price)}にする</button>`}</p>`; }
  function follow(n, keys) { if (U.prev === 'cost' && n.at !== U.id && entry(U.id) && !n.edit && keys.every(k => n[k] == null || (n.auto && n.auto[k] === n[k]))) n.item = n.at = U.id; if (!entry(n.item)) n.item = ''; return n; }
  const rowsOf = id => waiting4().flatMap(q => q.lines.filter(l => l.item === id && !l.won).map(l => ({ q, l, key: q.id + ':' + l.lid })));
  const lineOf = n => (n.edit || !n.item || !n.from ? null : rowsOf(n.item).find(r => r.key === n.from) || null);
  const freeDeal = n => { const a = n.auto || {}; ['qty', 'ours'].forEach(k => { if (n[k] != null && n[k] === a[k]) delete n[k]; }); delete n.auto; };
  const dealOf = x => ({ edit: x.id, item: x.item, date: x.date, qty: x.qty ?? undefined, ours: x.ours ?? undefined, their: x.their ?? undefined, final: x.final, at: U.id, base: JSON.stringify(x) });
  function fillDeal(n) {
    if (n.edit) { const x = S.work.deals.find(d => d.id === n.edit); if (!x) return (U.deal = { item: '', date: today(), at: U.id }); return JSON.stringify(x) === n.base ? n : (U.deal = { ...dealOf(x), again: true }); }
    const l = rowsOf(n.item), auto = () => (l.length === 1 ? l[0].key : l.length ? '' : null);
    if (n.filled !== n.item) { freeDeal(n); n.filled = n.item; n.from = auto(); } else if (n.from == null || n.from === '' || (n.from !== 'none' && !l.some(r => r.key === n.from))) { const f = auto(); if (f !== n.from) { freeDeal(n); n.from = f; } }
    const h = lineOf(n), a = n.auto || {}; if (h) { const v = { qty: h.l.qty, ours: h.l.unit }; ['qty', 'ours'].forEach(k => { if (n[k] == null || n[k] === a[k]) n[k] = v[k]; }); n.auto = v; } return n;
  }
  function vDeal() {
    const n = fillDeal(follow(U.deal ||= { date: today() }, ['qty', 'ours', 'their', 'final'])), hits = n.edit ? [] : rowsOf(n.item), e = entry(n.item), all = S.work.deals.map(dealRow), rs = (U.old ? all : latest().map(dealRow)).sort((a, b) => a.rate - b.rate), avg = rs.length ? rs.reduce((s, r) => s + r.rate, 0) / rs.length : 0, top = Math.max(0.01, ...rs.map(r => Math.abs(r.rate))), older = all.length - latest().length, wait = waiting4();
    const df = (name, k, o) => field(name, 'd-' + k, n[k], { set: 'deal', k, min: 1, max: 99999999, ...o });
    main.innerHTML = `<div class="page"><div class="phead"><div><h2>決まった値段</h2><p class="sub">記録すると、高い品・安い品が分かり、次の見積書に単価の目安が出ます。</p></div><span class="sp"></span><button class="btn" id="dcsv" data-act="dealcsv" ${rs.length ? '' : 'disabled'}>CSVに書き出す</button></div>
      <div class="dform">${n.edit && e ? `<label class="f w2">品番<b class="fig" style="line-height:30px">${esc(e.name)}</b></label>` : pickItem('品番', 'd-item', n.item, { set: 'deal', k: 'item', wide: 'w2' })}<label class="f">日付<input type="date" id="d-date" value="${esc(n.date)}" data-set="deal" data-k="date"></label>${df('本数', 'qty', { int: 1 })}${df('当社が出した単価', 'ours')}${df('相手の値段', 'their')}${df('決まった単価', 'final')}<button class="btn main" id="dadd" data-act="adddeal">${n.edit ? '直して記録する' : '記録する'}</button></div>${n.edit ? '<p class="sub" style="margin-top:8px">前の記録を直しています' + (n.again ? '。ほかで直されたので、今の値を出しています' : '') + '　<button class="txt" id="dstop" data-act="stopdeal">やめる</button></p>' : hits.length ? `<div class="pick2" id="dhit" role="radiogroup" aria-label="どの見積書の返事か"><p class="${n.from === '' ? 'dot' : 'sub'}">${n.from === '' ? 'どの見積書の返事ですか。選ぶと、本数と単価が入ります' : 'この見積書の行にも記録します'}</p>${hits.map((h, i) => `<label class="ck"><input type="radio" name="dfrom" id="df-${i}" data-set="dfrom" data-k="${esc(h.key)}" ${n.from === h.key ? 'checked' : ''}>${esc(h.q.to || '宛先なし')}　${h.l.qty.toLocaleString()}本　${yen(h.l.unit)}　<span class="sub">${jdate(h.q.sent)}に出しました</span></label>`).join('')}<label class="ck"><input type="radio" name="dfrom" id="df-none" data-set="dfrom" data-k="none" ${n.from === 'none' ? 'checked' : ''}>見積書とは別の取引</label></div>` : ''}${far(n.final, n.ours) ? `<p class="sub" style="margin-top:8px"><span class="dot">当社が出した単価は${yen(n.ours)}です。決まった単価のけたを確かめてください</span></p>` : ''}
      ${e ? `<p class="sub" style="margin-top:8px">${esc(e.name)} の今の原価 ${yen(calcFor(e, n.qty).now.total)}</p>` : ''}
      ${wait.length ? `<div class="sec"><h3>返事を待っている見積書</h3><p class="sub" style="margin:-4px 0 8px">上で品番を選んでも、見積書を開いて「決まった単価」を入れても、両方に入ります。</p><ul class="kin">${wait.map(q => `<li><button class="txt" id="dw-${esc(q.id)}" data-act="openq" data-v="${esc(q.id)}">${esc(q.to || '宛先なし')}</button><span>${yen(q.lines.reduce((s, l) => s + l.unit * l.qty, 0))}</span><small>${jdate(q.sent)}に出しました　${q.lines.length}件</small></li>`).join('')}</ul></div>` : ''}
      <div class="sec"><div class="phead" style="margin-bottom:8px"><h3 style="margin:0">利益率の低い順${rs.length > 1 ? `　<span class="sub" style="font-weight:400">平均 ${pct(avg)}</span>` : ''}</h3><span class="sp"></span>${older ? `<label class="ck"><input type="checkbox" id="dold" data-set="old" ${U.old ? 'checked' : ''}>前の記録も出す（${older}件）</label>` : ''}</div>
      ${rs.length ? `<div class="scroll"><table class="dt"><thead><tr><th>品番</th><th>日付</th><th class="n">本数</th><th class="n">当社</th><th class="n">相手</th><th class="n">決まった単価</th><th class="n">原価</th><th class="n">1本の利益</th><th>利益率</th><th></th></tr></thead><tbody>${rs.map(({ x, e, cost, gain, rate }) => `<tr><td>${e ? `<button class="code" id="dg-${esc(x.id)}" data-act="open" data-v="${esc(x.item)}">${esc(e.name)}</button>` : `<b>${esc(x.name)}</b><br><small>品番は削除済み</small>`}</td><td><small>${esc(jdate(x.date))}</small></td><td class="n">${x.qty ? esc(x.qty.toLocaleString()) : ''}</td><td class="n">${x.ours ? yen(x.ours) : ''}</td><td class="n">${x.their ? yen(x.their) : ''}</td><td class="n fig">${yen(x.final)}</td><td class="n">${yen(cost)}${Math.abs(cost - x.costAt) >= 0.5 ? `<br><small>記録時 ${yen(x.costAt)}</small>` : ''}</td><td class="n">${sign(gain)}円</td><td class="rate"><span class="${gain < 0 ? 'dot' : ''}">${pct(rate)}</span><i class="${rate < 0 ? 'neg' : ''}" style="--w:${(Math.abs(rate) / top * 100).toFixed(1)}%"></i></td><td style="white-space:nowrap">${e ? `<button class="x" id="de-${esc(x.id)}" data-act="editdeal" data-v="${esc(x.id)}">直す</button>` : ''}<button class="x" id="dx-${esc(x.id)}" data-act="deldeal" data-v="${esc(x.id)}">削除</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">まだ記録がありません。</p>'}</div></div>`;
  }
  const kg1 = p => Math.round(C.kgPrice(p) * 10) / 10, KINDS = [['pipes', '鋼管'], ['parts', '購入部品'], ['rates', '加工・仕上げ'], ['rules', '工程ごとの決まり']];
  const RATES = [['charge', '加工の時間単価', '円/分', C.CHARGE], ['kiln', 'パーカー', '円/釜', C.KILN], ['hanger', '塗装', '円/ハンガー', C.HANGER]];
  const firstOf = (kind, code) => kind === 'parts' ? D0.parts[code] : kind === 'pipes' ? (D0.pipes.find(p => p.code === code) || {}).price : RATES.find(r => r[0] === code)[3];
  const nowOf = (kind, code, w = S.work) => { const p = w.prices[kind][code]; return p == null ? firstOf(kind, code) : kind === 'pipes' ? p.price : p; };
  function priceList(kind) {
    const used = new Map(), add = (k, n) => { if (k) used.set(k, [...new Set([...(used.get(k) || []), n])]); };
    entries().forEach(e => { if (kind === 'parts') e.spec.parts.forEach(p => add(p[0], e.name)); if (kind === 'pipes') { const b = calc(e).rows[0].b; add(b && b.code, e.name); } });
    const P = S.work.prices[kind], sup = D0.partSup || {};
    const list = kind === 'rates' ? RATES.map(([code, name, unit, first]) => ({ code, name, unit, first, now: nowOf(kind, code), used: [] }))
      : kind === 'pipes' ? D().pipes.map(p => ({ code: p.code, name: p.code, spec: `${p.mat}　φ${p.od}×${p.t}`, sup: p.sup, unit: p.kg ? '円/本' : '円/kg', hint: p.kg ? `${kg1(p)}円/kgとして計算` : p.ask ? '円/本の可能性あり。単位を確認' : '', ask: p.ask, first: p.added ? null : p.first ?? p.price, now: p.price, used: used.get(p.code) || [] }))
      : Object.entries(D().parts).map(([code, v]) => ({ code, name: code, spec: '', sup: sup[code] || '', unit: '円', first: D0.parts[code] ?? null, now: v, used: used.get(code) || [] }));
    return list.map(r => ({ ...r, changed: P[r.code] != null })).sort((a, b) => (b.used.length > 0) - (a.used.length > 0) || b.changed - a.changed);
  }
  function priceRows() {
    const q = U.pf.normalize('NFKC').toLowerCase().trim(), all = priceList(U.kind), hit = all.filter(r => (!U.only || r.changed) && (!q || (r.name + ' ' + (r.spec || '') + ' ' + (r.sup || '')).normalize('NFKC').toLowerCase().includes(q))), MAX = 100, rates = U.kind === 'rates';
    $('#pbody').innerHTML = hit.slice(0, MAX).map(r => `<tr><td><b class="fig">${esc(r.name)}</b>${r.hint ? `<br><small class="${r.ask ? 'dot' : ''}">${esc(r.hint)}</small>` : ''}</td>${rates ? '' : `<td>${esc(r.spec)}${r.spec && r.sup ? '　' : ''}<small>${esc(r.sup)}</small></td>`}<td class="n">${r.first == null ? '<small>追加</small>' : esc(r.first.toLocaleString())}</td>
      <td class="n">${inp('pr-' + r.code, r.now, { set: 'price', k: r.code, min: 0.01, max: 9999999, label: r.name + 'の単価', cls: r.changed ? 'up' : '' })}<span class="u">${r.unit}</span></td>${rates ? '' : `<td><small>${esc(r.used.slice(0, 3).join('、'))}${r.used.length > 3 ? ` ほか${r.used.length - 3}件` : ''}</small></td>`}<td>${r.changed ? `<button class="x" id="pb-${esc(r.code)}" data-act="priceback" data-v="${esc(r.code)}">${r.first == null ? '削除' : '元に戻す'}</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="6"><small>${U.only ? '変更した単価はありません' : '見つかりません'}</small></td></tr>`;
    $('#pcount').textContent = hit.length > MAX ? `${hit.length}件のうち${MAX}件を表示。探して絞り込んでください` : `${hit.length}件`;
  }
  function vRules() {
    const R = D().rule, r = S.work.rules, p = r.p || {}, ch = nowOf('rates', 'charge'), W = (k, f, v, o) => `<td class="n">${inp(`ru-${k}-${f}`, v, { set: 'rp', k, i: f, min: 0, cls: p[k] && p[k][f] != null ? 'up' : '', ...o })}</td>`;
    const NOM = new Set(['kiln', 'paint']), left = o => o && (o.cost || o.years || o.hours) ? [['cost', '値段'], ['years', '年数'], ['hours', '時間']].filter(([f]) => !o[f]).map(x => x[1]) : [];
    return `<div class="tools"><label class="f">時間への上乗せ<select id="ru-mode" data-set="rule" data-k="mode">${[['none', '付けない'], ['min', '下限を付ける'], ['max', '上限を付ける'], ['len', '長い物は上限、ほかは下限']].map(([k, t]) => `<option value="${k}" ${k === R.mode ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${R.mode === 'len' ? `<div style="width:150px">${field('長い物とする長さ mm', 'ru-len', R.long, { set: 'rule', k: 'len', min: 100, max: 6000, int: 1 })}</div>` : ''}<div style="width:130px">${field('年間の稼働日', 'ru-days', R.days, { set: 'rule', k: 'days', min: 1, max: 366, int: 1 })}</div></div>
      <div class="scroll"><table class="rt"><thead><tr><th rowspan="2">工程</th><th colspan="2" class="c">上乗せ %</th><th class="n" rowspan="2">段取り<br>分／回</th><th colspan="3" class="c">機械</th><th class="n" rowspan="2">1分の単価</th></tr><tr><th class="n">下限</th><th class="n">上限</th><th class="n">値段 万円</th><th class="n">償却 年</th><th class="n">稼働 時間/日</th></tr></thead><tbody>
      ${C.PROCS.map(([k, name]) => { const q = R.proc[k], o = p[k] || {}, miss = left(o); return `<tr><td><b class="fig">${esc(name)}</b></td>${W(k, 'min', Math.round(q.min * 1000) / 10, { max: 100, label: name + 'の上乗せの下限' })}${W(k, 'max', Math.round(q.max * 1000) / 10, { max: 100, label: name + 'の上乗せの上限' })}${W(k, 'setup', o.setup, { max: 9999, label: name + 'の段取り時間' })}${NOM.has(k) ? '<td colspan="3"></td><td class="n"><small>本数・ハンガー数で計算</small></td>' : `${W(k, 'cost', o.cost, { max: 999999, label: name + 'の機械の値段' })}${W(k, 'years', o.years, { max: 50, label: name + 'の償却年数' })}${W(k, 'hours', o.hours, { max: 24, label: name + 'の1日の稼働時間' })}<td class="n">${q.mach ? `<b class="fig">${yen1(ch + q.mach)}</b><br><small>人${yen1(ch)}＋機械${yen1(q.mach)}</small>` : `${yen1(ch)}<br><small class="${miss.length ? 'dot' : ''}">${miss.length ? 'あと ' + miss.join('・') : '人だけ'}</small>`}</td>`}</tr>`; }).join('')}</tbody></table></div>
      <ul class="notes"><li>上乗せの下限・上限は、見本の値です。</li><li>機械の1分 ＝ 値段 ÷ 償却年数 ÷ 年間の稼働日 ÷ 1日の稼働時間 ÷ 60</li><li>人の1分は「加工・仕上げ」の加工の時間単価です。</li><li>段取りは「原価」の画面で1回に作る本数を入れると、本数で割って原価に入ります。</li></ul>`;
  }
  const KN = k => (KINDS.find(x => x[0] === k) || ['', 'その他'])[1];
  function vPrice() {
    const rates = U.kind === 'rates', rules = !!OWN[U.kind], a = U.padd, P = S.work.prices, n = Object.keys(P.pipes).length + Object.keys(P.parts).length + Object.keys(P.rates).length;
    main.innerHTML = `<div class="page" data-drop="price"><div class="phead"><div><h2>単価</h2><p class="sub">変えた単価は「図面・表から」と新しい品番の原価に使います。6品番の計算書の値は変わりません。</p></div><span class="sp"></span>${rules && U.kind !== 'similar' ? '' : '<button class="btn main" id="pimp" data-act="pickprice">Excelを取り込む</button>'}</div>
      <div class="tools"><div class="seg">${KINDS.map(([k, t]) => `<button id="k-${k}" data-act="kind" data-v="${k}" aria-pressed="${k === U.kind}">${t}</button>`).join('')}</div>${rates || rules ? '' : `<input id="pfind" type="search" style="width:250px" placeholder="品番・材質・仕入先で探す" aria-label="品番・材質・仕入先で探す" autocomplete="off" value="${esc(U.pf)}">`}
      ${rules ? '' : `<label class="ck" style="width:auto"><input type="checkbox" id="ponly" data-set="only" ${U.only ? 'checked' : ''}>変更したものだけ（全体で${n}件）</label><span class="sub" id="pcount"></span>`}</div>
      ${rules ? OWN[U.kind]() : `<div class="scroll"><table class="pt"><thead><tr><th>${rates ? '項目' : '品番'}</th>${rates ? '' : `<th>${U.kind === 'pipes' ? '材質・寸法' : '仕入先'}</th>`}<th class="n">はじめの単価</th><th class="n">今の単価</th>${rates ? '' : '<th>使っている品番</th>'}<th></th></tr></thead><tbody id="pbody"></tbody></table></div>
      ${rates ? '' : `<div class="sec"><h3>${KN(U.kind)}を1件足す</h3><div class="padd">${field('品番', 'pa-code', a.code, { set: 'padd', k: 'code', text: 1, wide: 'w2' })}${U.kind === 'pipes' ? field('材質', 'pa-mat', a.mat, { set: 'padd', k: 'mat', text: 1 }) + field('外径 mm', 'pa-od', a.od, { set: 'padd', k: 'od', min: 3, max: 200 }) + field('肉厚 mm', 'pa-t', a.t, { set: 'padd', k: 't', min: 0.3, max: 20 }) : ''}${field(U.kind === 'pipes' ? '単価 円/kg' : '単価 円', 'pa-price', a.price, { set: 'padd', k: 'price', min: 0.01, max: 9999999 })}<button class="btn" id="padd" data-act="addprice">足す</button></div></div>`}
      <div class="sec"><h3>更新の記録</h3>${S.work.log.length ? `<ul class="log">${S.work.log.slice(0, 20).map(l => { const t = new Date(l.t), one = l.items.length === 1; const line = i => `${esc(l.kind === 'rates' ? (RATES.find(r => r[0] === i[0]) || i)[1] : i[0])}　${i[1] == null ? '新規' : esc(i[1].toLocaleString())} → ${i[2] == null ? '削除' : esc(i[2].toLocaleString())}`; return `<li><span class="sub">${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}</span><div>${one ? line(l.items[0]) : `<details><summary>${KN(l.kind)} ${l.items.length}件</summary>${l.items.slice(0, 300).map(line).join('<br>')}</details>`}<small>　${esc(l.by)}</small></div></li>`; }).join('')}</ul>` : '<p class="sub">まだ更新はありません。</p>'}</div>`}</div>`;
    if (!rules) priceRows(); else if (HOOK.price) HOOK.price();
  }
  function writePrices(w, kind, list, by) {
    const items = [];
    list.forEach(({ code, price, ...more }) => {
      const from = nowOf(kind, code, w) ?? null, first = firstOf(kind, code), P = w.prices[kind], to = price ?? first ?? null;
      if (to === from) return;
      const org = kind === 'pipes' ? D0.pipes.find(p => p.code === code) : null;
      if (to == null || (to === first && (!('kg' in more) || (more.kg || 0) === (org.kg || 0)))) delete P[code]; else P[code] = kind === 'pipes' ? { ...(P[code] || {}), ...more, price: to } : to;
      items.push([code, from, to]);
    });
    if (items.length) { w.log.unshift({ t: new Date().toISOString(), kind, by, items }); w.log.length = Math.min(w.log.length, 200); }
  }
  function moved(before, after) {
    return entries().map(e => { const t = d => { const c = calc(e, d); return e.custom ? c.now.total : c.b.total; }; return { name: e.name, a: t(before), b: t(after) }; }).filter(x => Math.abs(x.a - x.b) >= 0.5);
  }
  function changePrice(kind, list, by) {
    const before = D(); if (!S.change(w => writePrices(w, kind, list, by))) return;
    const m = moved(before, D()); toast(`単価を更新しました。${m.length ? `原価が動く品番は${m.length}件です` : '今の品番の原価は変わりません'}`, true);
  }
  function changeRule(fn) {
    const before = D(); if (!S.change(w => fn(w.rules))) return;
    const m = moved(before, D()); toast(`決まりを変えました。${m.length ? `原価が動く品番は${m.length}件です` : '今の品番の原価は変わりません'}`, true);
  }
  function drawImp() {
    const m = U.imp, on = m.changed.concat(m.news).filter(r => !m.off.has(r.code)), w = { prices: structuredClone(S.work.prices), log: [] };
    writePrices(w, m.kind, on, m.file); const mv = moved(D(), build(w.prices, S.work.rules));
    const row = r => { const p = r.from == null ? null : (r.price / r.from - 1) * 100; return `<tr><td><label class="ck"><input type="checkbox" id="im-${esc(r.code)}" data-set="impoff" data-k="${esc(r.code)}" ${m.off.has(r.code) ? '' : 'checked'}><span>${esc(r.code)}</span></label></td><td><small>${r.mat ? esc(`${r.mat}　φ${r.od}×${r.t}`) : esc(r.sup || '')}</small></td><td class="n">${r.from == null ? '新規' : esc(r.from.toLocaleString())}</td><td class="n">${esc(r.price.toLocaleString())}</td><td class="n">${p == null ? '' : `<span class="${Math.abs(p) >= 30 ? 'dot' : ''}">${p > 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%</span>`}</td></tr>`; };
    $('#impform').innerHTML = `<h2>${KN(m.kind)}の単価を取り込む</h2><p class="sub">${esc(m.file)}</p>
      <p style="margin-top:12px">変わる ${m.changed.length}件　新しい ${m.news.length}件　同じ ${m.same}件${m.gone ? `　ファイルにない ${m.gone}件（今の単価のまま）` : ''}${m.skipped.length ? `　単価を読めない ${m.skipped.length}件（取り込みません）` : ''}</p>
      ${m.changed.length + m.news.length ? `<div class="box"><table><thead><tr><th>品番</th><th></th><th class="n">今</th><th class="n">取り込む単価</th><th class="n">変化</th></tr></thead><tbody>${m.changed.concat(m.news).map(row).join('')}</tbody></table></div>
      <h3>原価が動く品番</h3>${mv.length ? `<div class="box" style="max-height:20vh"><table><tbody>${mv.map(x => `<tr><td>${esc(x.name)}</td><td class="n">${yen(x.a)} → ${yen(x.b)}</td><td class="n">${sign(x.b - x.a)}円</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub" style="margin-bottom:18px">ありません</p>'}` : '<p style="margin:16px 0">今の単価と同じ内容です。更新するものはありません。</p>'}
      <p class="n"><button type="button" class="btn" data-act="closeimp">やめる</button> ${on.length ? `<button type="button" class="btn main" id="im-go" data-act="applyimp">${on.length}件を更新する</button>` : ''}</p>`;
  }
  const pickFile = to => { window.Share.pick(to, U).then(fs => fs.length && take(fs, to)).catch(e => toast(e.message, false, 6000)); };
  $('#file').addEventListener('change', e => take(e.target.files, U.pick));
  async function post(url, body, name) {
    const raw = body instanceof Blob; let r;
    try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': raw ? 'application/octet-stream' : 'application/json', ...(name ? { 'X-Name': encodeURIComponent(name) } : {}) }, body: raw ? body : JSON.stringify(body) }); } catch { throw new Error('サーバーにつながりません。起動しているか確認してください'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || (r.status === 404 || r.status === 403 ? 'サーバーを起動し直してください' : 'うまく読めませんでした')); return j;
  }
  async function take(files, to) {
    if (PICK[to] && files.length) return PICK[to]([...files]);
    if (to === 'new' && files.length) { $('#new').close(); return PICK.reads([...files]); }
    const f = files[0]; if (!f) return; if (f.size > 40e6) return toast('ファイルは40MBまでです');
    const price = to === 'price'; toast(price ? '単価を読んでいます' : '図面を登録しています', false, 120000);
    try {
      const j = await post(price ? '/api/prices' : '/api/drawing', f);
      if (price) {
        const rows = [...new Map(j.rows.map(x => [x.code, x])).values()], known = new Set(priceList(j.kind).map(x => x.code)), changed = [], news = []; let same = 0;
        rows.forEach(x => { const from = known.has(x.code) ? nowOf(j.kind, x.code) : null; const o = { ...x, from }; if (j.kind === 'pipes') { o.kg = x.kg || 0; o.ask = x.ask || 0; } if (from == null) news.push(o); else if (from !== x.price) changed.push(o); else same++; });
        changed.sort((a, b) => Math.abs(b.price / b.from - 1) - Math.abs(a.price / a.from - 1));
        const inFile = new Set(rows.map(x => x.code)); U.imp = { kind: j.kind, file: f.name, changed, news, same, gone: [...known].filter(k => !inFile.has(k)).length, skipped: j.skipped, off: new Set() };
        untoast(); drawImp(); $('#imp').showModal(); return;
      }
      const d = { id: j.id, name: f.name, pages: j.pages };
      S.change(w => { w.drawings[to] = d; }); refresh(draw); const no = [j.skip ? `${j.skip}ページは、画像が大きすぎて入っていません` : '', j.more ? `${j.pages.length + (j.skip || 0) + 1}ページ目から後の${j.more}ページは入っていません` : ''].filter(Boolean).join('。'); toast('図面を登録しました' + (no && '。' + no), true, no ? 9000 : 0);
    } catch (e) { toast(e.message, false, 7000); }
  }
  const hasFile = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  let over = null; const mark = z => { if (over !== z) { over && over.classList.remove('over'); over = z; z && z.classList.add('over'); } };
  document.addEventListener('dragover', e => { if (hasFile(e)) { e.preventDefault(); mark(e.target.closest && e.target.closest('[data-drop]')); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) mark(null); });
  document.addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); const z = over; mark(null); if (z) take(e.dataTransfer.files, z.dataset.drop); else toast('図面の枠の中に置いてください'); });
  const kin = q => C.similar({ items: entries().map(e => ({ code: e.id, name: e.name, pipe: e.pipe, spec: e.spec })) }, q);
  function drawNew() {
    const q = U.newq, list = kin({ od: q.od ?? 0, len: q.len ?? 0, bends: q.bends ?? 0, mat: q.mat });
    $('#newform').innerHTML = `<h2>新しい見積もり</h2>
      <div class="newcols"><div data-drop="new"><button type="button" class="drop" id="n-draw" data-act="pickdraw" data-v="new">図面がある時<small>PDF・写真をここに置くか、押して選ぶ。<br>寸法は自動で読みます</small></button></div><div class="form">${field('品番', 'n-name', q.name, { set: 'n', k: 'name', text: 1, wide: 'w2' })}${field('材質', 'n-mat', q.mat, { set: 'n', k: 'mat', text: 1, list: 'nmats', wide: 'w2' })}${field('外径 mm', 'n-od', q.od, { set: 'n', k: 'od', min: 6, max: 101.6 })}${field('肉厚 mm', 'n-t', q.t, { set: 'n', k: 't', min: 0.5, max: 12 })}${field('長さ mm', 'n-len', q.len, { set: 'n', k: 'len', min: 20, max: 6000 })}${field('曲げ回数', 'n-bends', q.bends, { set: 'n', k: 'bends', min: 0, max: 14, int: 1 })}</div></div>
      <datalist id="nmats">${[...new Set(D().pipes.map(p => p.mat))].map(m => `<option value="${esc(m)}">`).join('')}</datalist>
      ${q.od || q.len ? '<h3 style="margin-top:20px">似ている順の品番</h3>' : '<p class="sub" style="margin-top:20px">図面がない時は、寸法を入れてください。似ている品番が近い順に並びます。</p>'}<ul>${(q.od || q.len ? list.slice(0, 8) : []).map(({ it }, i) => `<li><div><b class="fig">${esc(it.name)}</b><br><small>${esc(it.pipe.mat)}　${dims(it.pipe)}　曲げ${esc(it.spec.bends)}回　${finish(it.spec)}</small></div><span class="sp"></span><button type="button" class="btn ${i ? '' : 'main'}" id="n-go${i}" data-act="make" data-v="${esc(it.code)}">これをもとに作る</button></li>`).join('')}</ul>
      <p class="n" style="margin-top:16px"><button type="button" class="btn" data-act="closenew">やめる</button></p>`; ngShow();
  }
  function make(e, q = {}) { let id; S.change(w => { id = addItem(w, e, q); }); go('cost', id); }
  function draft(e, q = {}) {
    const x = e.custom, pick = (k, v) => q[k] ?? v, picks = {}, lost = [];
    const item = x ? structuredClone(x) : { base: e.it.code, pipe: { mat: e.it.pipe.mat, od: e.it.pipe.od, t: e.it.pipe.t, len: e.it.pipe.len }, spec: structuredClone({ bends: e.spec.bends, R: e.spec.R, painted: e.spec.painted, tack: tackOf(e), welds: e.spec.welds, parts: e.spec.parts }), qty: e.qty, price: null };
    const od0 = item.pipe.od; delete item.todo; item.id = ''; item.name = q.name || e.name + ' の変更案'; if (q.no) item.no = q.no; else delete item.no; if ('qty' in q) item.qty = q.qty;
    item.pipe = { mat: pick('mat', item.pipe.mat) || item.pipe.mat, od: pick('od', od0), t: pick('t', item.pipe.t), len: pick('len', item.pipe.len) };
    item.spec.bends = pick('bends', item.spec.bends); item.spec.welds.forEach(k => { if (Math.abs(k.od - od0) < 0.05) k.od = item.pipe.od; });
    if (item.pipe.t * 2 >= item.pipe.od) item.pipe.t = Math.round(item.pipe.od * 10 / 4) / 10;
    if (q.parts) item.spec.parts = structuredClone(q.parts); if (q.painted != null) item.spec.painted = q.painted; if (q.R) item.spec.R = q.R;
    if (['mat', 'od', 't'].some(k => item.pipe[k] !== e.pipe[k]) && x && item.price != null) { item.price = null; lost.push('price'); }
    if (x && S.work.picks[e.id]) {
      const shape = o => JSON.stringify([o.pipe.mat, o.pipe.od, o.pipe.t, o.pipe.len, o.spec.bends, o.spec.R ?? null, !!o.spec.painted]), same = shape(item) === shape(e), parts = JSON.stringify(item.spec.parts) === JSON.stringify(e.spec.parts);
      Object.entries(structuredClone(S.work.picks[e.id])).forEach(([k, v]) => { if (typeof v === 'object' && !/^(p1h|tack|air)\d/.test(k) && !(/^part\d/.test(k) ? parts : same)) lost.push(k); else picks[k] = v; });
    }
    const it = asEntry(item).it; Object.entries(q.fix || {}).forEach(([k, v]) => ctx.heir.H.set(item, it, picks, k, v));
    return { item, picks, lost };
  }
  const readOf = q => [...(q.parts ? ['parts'] : []), ...(q.painted != null ? ['painted'] : []), ...(q.R ? ['R'] : [])].filter(k => !(q.ask || []).includes(k));
  const DIM = ['mat', 'od', 't', 'len', 'bends'];
  function addItem(w, e, q = {}) {
    const { item, picks, lost } = draft(e, q), id = S.nextId('n'), h = ctx.heir, own = (e.custom && e.custom.todo) || [];
    const dim = DIM.filter(k => (q.blank || []).includes(k) || (own.includes('dim_' + k) && q[k] == null)).map(k => 'dim_' + k);
    Object.assign(item, { id, todo: [...dim, ...(q.todo || h.H.ask(h.H.keys(C, h.T(), asEntry(item)), readOf(q)))] });
    w.items.push(item); if (q.drawing) w.drawings[id] = q.drawing; if (Object.keys(picks).length) w.picks[id] = picks; S.dropped = lost.length;
    return id;
  }
  const custom = (w = S.work) => w.items.find(x => x.id === U.id), quote = (w = S.work) => w.quotes.find(x => x.id === U.quote);
  function dropPick(w, name, i, only) {
    const p = w.picks[U.id]; if (!p) return; delete p[name + i];
    if (!only) for (let n = i + 1; n < 40; n++) if (p[name + n] !== undefined) { p[name + (n - 1)] = p[name + n]; delete p[name + n]; }
    if (!Object.keys(p).length) delete w.picks[U.id];
  }
  const STAY = 'stay';
  const ACT = {
    nav: t => {
      const v = t.dataset.v, q = v === 'cost' && U.view === 'quote' && quote(), l = q && !q.lines.some(k => k.item === U.id) && q.lines.find(k => entry(k.item)); if (v === 'arrive' && HOOK.first && innerWidth > 900) HOOK.first();
      go(v, l ? l.item : undefined); const f = v === 'arrive' && document.activeElement; if (f && /^(af|hr)-/.test(f.id)) U.focus = f.id;
    },
    ngback: t => { const id = t.dataset.v, n = document.getElementById(id), q = ngs()[id]; if (n && q) n.value = q.was; delete ngs()[id]; U.skip = id; setTimeout(() => { if (U.skip === id) U.skip = null; }, 0); U.delAt = performance.now(); U.okAt = { t: U.delAt, p: U.pt || null }; U.focus = id; }, open: t => go('cost', t.dataset.v), openq: t => go('quote', t.dataset.v),
    new: () => { U.newq = { name: '', mat: '', bends: null }; drawNew(); $('#new').showModal(); $('#n-name').focus(); }, closenew: () => $('#new').close(),
    make: t => { if (ngStop()) return; const q = U.newq, blank = DIM.filter(k => q[k] == null || q[k] === ''); $('#new').close(); make(entry(t.dataset.v), { ...q, qty: q.qty ?? null, blank }); const l = ctx.heir.todo(entry(U.id)); if (l.length) U.focus = 'hr-' + l[0]; if (blank.length) toast(`${blank.map(k => ctx.heir.H.DIMS[k].t).join('・')}は、もとの品番の値です。橙の欄で確かめてください`, false, 7000); }, copy: () => { make(entry(U.id)); const n = $('#f-name'); n.focus(); n.select(); },
    pick: t => S.change(w => { const p = w.picks[U.id] ||= {}; if (t.dataset.v === 'a') delete p[t.dataset.k]; else p[t.dataset.k] = 'b'; if (!Object.keys(p).length) delete w.picks[U.id]; }),
    allb: () => { S.change(w => { const p = w.picks[U.id] ||= {}; calc(entry(U.id)).rows.forEach(r => { if (Math.abs(diff(r)) >= 0.5) p[r.key] = 'b'; }); }); toast('図面・表の値にしました', true); },
    clear: () => { S.change(w => { const p = Object.keys(w.picks[U.id] || {}), h = ctx.heir; h.again(custom(w), [['hole', /^p1h/], ['tack', /^tack/], ['test', /^(leak|air)/]].filter(([, re]) => p.some(k => re.test(k))).map(q => q[0])); delete w.picks[U.id]; }); toast('戻しました', true); },
    unover: () => S.change(w => { delete w.spec[U.id]; }),
    jump: t => { const r = $('#r-' + t.dataset.v); r.scrollIntoView({ block: 'center' }); const b = r.querySelector('button,input'); if (b) b.focus({ preventScroll: true }); return STAY; },
    tomiss: () => { const e = entry(U.id), c = calc(e), r = missOf(c)[0]; if (!r) return; U.tab = 'yen'; U.focus = 'h-' + r.key; },
    addpart: () => { S.change(w => { custom(w).spec.parts.push(['', 1]); }); U.focus = 'p-c' + (custom().spec.parts.length - 1); }, delpart: t => { const n = custom().spec.parts[+t.dataset.i][0]; S.change(w => { custom(w).spec.parts.splice(+t.dataset.i, 1); dropPick(w, 'part', +t.dataset.i); }); toast(`購入部品${n ? ` ${n} ` : ''}を外しました`, true, 12000); },
    addweld: () => { S.change(w => { const x = custom(w); x.spec.welds.push({ od: x.pipe.od, n: 1 }); }); U.focus = 'w-h' + (custom().spec.welds.length - 1); }, delweld: t => { const o = custom().spec.welds[+t.dataset.i].od; S.change(w => { const x = custom(w), i = +t.dataset.i; x.spec.welds.splice(i, 1); if (x.todo) x.todo = x.todo.filter(k => k !== 'weld' + i).map(k => /^weld/.test(k) && +k.slice(4) > i ? 'weld' + (k.slice(4) - 1) : k); ['weld', 'wtack'].forEach(n => dropPick(w, n, +t.dataset.i)); }); toast(`溶接 φ${o} を外しました`, true, 12000); },
    delitem: () => { const n = custom().name; S.change(w => { w.items = w.items.filter(x => x.id !== U.id); delete w.picks[U.id]; delete w.drawings[U.id]; delete w.lots[U.id]; delete w.inspect[U.id]; delete w.plans[U.id]; delete w.make[U.id]; }); go('list'); toast(`${n} を削除しました`, true); },
    toquote: () => {
      if (ngStop()) return;
      const no = ctx.heir.hold(entry(U.id)); if (no) { U.focus = 'hr-' + ctx.heir.todo(entry(U.id))[0]; return void toast(no, false, 6000); }
      const open = S.work.quotes.filter(x => !x.sent), q0 = open.find(x => x.id === U.quote) || open[0], had = q0 && q0.lines.some(l => l.item === U.id);
      if (had) { go('quote', q0.id); toast(`${entry(U.id).name} は、この見積書にもう入っています`); return STAY; }
      S.change(w => { const q = q0 ? w.quotes.find(x => x.id === q0.id) : newQuote(w); U.quote = q.id; addLine(q, U.id); }); go('quote', U.quote); toast(`${q0 && q0.to ? `${q0.to}の` : q0 ? '' : '新しい'}見積書に入れました`, true);
    },
    newq: () => { S.change(w => { U.quote = newQuote(w).id; }); go('quote', U.quote); $('#qf-to').focus(); },
    delquote: () => { const q = quote(); S.change(w => { w.quotes = w.quotes.filter(x => x.id !== U.quote); }); U.quote = null; toast(`${q.to || '宛先なし'}の見積書（${q.lines.length}件）を削除しました`, true, 12000); },
    delline: t => { const l = quote().lines[+t.dataset.i]; S.change(w => { quote(w).lines.splice(+t.dataset.i, 1); }); toast(`${(entry(l.item) || l).name} を外しました`, true, 12000); },
    recalc: t => { if (quote().sent) return; S.change(w => { const q = quote(w), l = q.lines[+t.dataset.i], cost = calcFor(entry(l.item), l.qty).now.total, u = l.unit; l.unit = Math.max(1, Math.round(cost * l.unit / l.costAt)); l.costAt = cost; if (l.unit !== u) reopen(w, q, l); }); },
    torule: () => { U.kind = 'rules'; go('price'); $('#ru-cut-setup').focus(); },
    qfix: () => {
      U.qask = null; const l = quote().lines.map((l, i) => ({ l, i, f: faultOf(l) })), at = (...k) => l.filter(x => k.some(n => x.f[n])), one = at('one')[0], low = at('low', 'flat'), g = at('miss')[0], o = at('todo')[0];
      if (one) U.focus = 'lq-' + one.i; else if (low.length) U.focus = l.length > 1 && low.length === l.length ? 'qall' : 'la-' + low[0].i;
      else if (g) { go('cost', g.l.item); return ACT.tomiss(); } else if (o) { go('cost', o.l.item); U.focus = 'hr-' + ctx.heir.todo(entry(o.l.item))[0]; }
    }, qgo: t => { const k = U.qask && U.qask.act; if (!k) return; U.qsure = sigOf(quote()); U.qask = null; const r = ACT[k](t); return k === 'print' ? undefined : r === STAY ? undefined : r; },
    qsent: () => { if (gate('qsent')) return; const on = !quote().sent; S.change(w => { const q = quote(w); if (on) q.sent = today(); else delete q.sent; }); toast(on ? '出した日を記録しました。返事が来たら「決まった単価」を入れてください' : '戻しました', true); },
    nodue: () => { S.change(w => { delete quote(w).ask; }); },
    qreply: () => { if (gate('qreply')) return; copyText(replyText(quote())).then(() => toast('返信文をコピーしました。メールに貼り付けて、見積書のPDFを付けてください', false, 6000), () => toast('コピーできませんでした')); return STAY; },
    useguess: t => { if (quote().sent) return; S.change(w => { const q = quote(w), l = q.lines[+t.dataset.i], e = entry(l.item), u = l.unit; l.unit = +t.dataset.v; delete l.by; if (e) l.costAt = calcFor(e, l.qty).now.total; if (l.unit !== u) reopen(w, q, l); }); },
    adddeal: () => {
      if (ngStop()) return; const n = U.deal, e = entry(n.item); if (!e) { U.focus = 'd-item'; return void toast('品番を選んでください'); } if (!n.final) { U.focus = 'd-final'; return void toast('決まった単価を入れてください'); } if (!n.date) return void toast('日付を入れてください');
      if (n.from === '') { U.focus = 'df-0'; return void toast('どの見積書の返事か、選んでください'); }
      if (far(n.final, n.ours)) { const t = performance.now(), sure = n.sure === n.final && t - n.sureAt > 600; n.sure = n.final; n.sureAt = t; if (!sure) { U.focus = 'd-final'; return void toast(`当社が出した単価は${yen(n.ours)}です。合っていれば、もう一度「記録する」を押してください`, false, 7000); } }
      const h = lineOf(n), o = { item: n.item, name: e.name, date: n.date, qty: n.qty || null, ours: n.ours || null, their: n.their || null, final: n.final, costAt: calcFor(e, n.qty).now.total };
      S.change(w => {
        const d = n.edit && w.deals.find(x => x.id === n.edit), key = d ? d.from : h && h.key, [qi, li] = (key || '').split(':'), q = key && w.quotes.find(q => q.id === qi), l = q && q.lines.find(l => l.lid === li); if (l) l.won = n.final;
        if (d) Object.assign(d, o, { costAt: d.costAt }); else w.deals.unshift({ id: S.nextId('d'), ...o, ...(key ? { from: key } : {}) });
      });
      U.deal = { item: '', date: today(), at: U.id }; U.focus = 'd-item'; toast(n.edit ? '記録を直しました' : h ? `記録しました。${h.q.to || '宛先なし'}の見積書にも入れました` : '記録しました', true);
    },
    editdeal: t => { const x = S.work.deals.find(d => d.id === t.dataset.v); if (!x) return; U.deal = dealOf(x); U.focus = 'd-final'; }, stopdeal: () => { U.deal = { item: '', date: today(), at: U.id }; },
    deldeal: t => { if (U.deal && U.deal.edit === t.dataset.v) U.deal = null; const d0 = S.work.deals.find(x => x.id === t.dataset.v), [qi, li] = ((d0 && d0.from) || '').split(':'); let q = null; S.change(w => { const k = w.quotes.find(k => k.id === qi), l = k && k.lines.find(l => l.lid === li); if (l && l.won) { delete l.won; q = k; } w.deals = w.deals.filter(x => x.id !== t.dataset.v); }); toast(`${d0 ? d0.name + ' の' : ''}記録を削除しました${q ? `。${q.to || '宛先なし'}の見積書は、返事待ちに戻りました` : ''}`, true, 12000); },
    dealcsv: () => { csv('決まった値段', [['品番', '日付', '本数', '当社が出した単価 円', '相手の値段 円', '決まった単価 円', '今の原価 円', '記録した時の原価 円', '1本の利益 円', '利益率 %'], ...S.work.deals.map(dealRow).map(({ x, e, cost, gain, rate }) => [e ? e.name : x.name, x.date, x.qty ?? '', x.ours ?? '', x.their ?? '', x.final, cost.toFixed(2), x.costAt.toFixed(2), gain.toFixed(2), (rate * 100).toFixed(1)])]); return STAY; },
    print: () => { if (gate('print')) return; refresh(draw); const q = quote(), o = document.title; document.title = ['見積書', q.to, q.date].filter(Boolean).join('_'); window.print(); document.title = o; return STAY; },
    pickdraw: t => { pickFile(t.dataset.v, '.pdf,.png,.jpg,.jpeg,.heic,.tif,.tiff,application/pdf,image/*', t.dataset.v === 'new'); return STAY; }, dropdraw: t => { S.change(w => { delete w.drawings[t.dataset.v]; }); toast('図面を外しました', true); },
    viewown: t => { const d = ownDraw(t.dataset.v); openView(d.name, urls(d)); return STAY; }, page: t => { showPage(U.pages.i + +t.dataset.v); return STAY; },
    pickprice: () => { pickFile('price', '.xlsx,.xlsm'); return STAY; }, kind: t => { U.kind = t.dataset.v; U.only = false; U.pf = ''; U.padd = {}; }, priceback: t => changePrice(U.kind, [{ code: t.dataset.v, price: null }], '手入力'),
    addprice: () => { const a = U.padd, pipe = U.kind === 'pipes', code = String(a.code || '').normalize('NFKC').trim(); if (!code || !a.price || (pipe && (!a.mat || !a.od || !a.t))) return void toast('すべての欄を入れてください'); if (nowOf(U.kind, code) != null) return void toast('同じ品番がすでにあります。上の表で単価を直してください'); if (pipe && a.t * 2 >= a.od) return void toast('肉厚が外径の半分以上になっています'); changePrice(U.kind, [pipe ? { code, price: a.price, mat: a.mat, od: a.od, t: a.t, sup: '' } : { code, price: a.price }], '手入力'); U.padd = {}; },
    closeimp: () => { $('#imp').close(); }, applyimp: () => { const m = U.imp, list = m.changed.concat(m.news).filter(r => !m.off.has(r.code)).map(({ from, ...r }) => r); $('#imp').close(); U.kind = m.kind; changePrice(m.kind, list, m.file); },
    undo: () => undo(),
    csv: () => { const e = entry(U.id), c = calc(e); csv(`原価_${e.name}`, [['区分', '工程', '計算書 円', '図面・表 円', '使う金額 円', '1本の時間 秒', '出どころ'], ...c.rows.map(r => { const p = c.picks[r.key], hand = p && typeof p === 'object'; return [GROUPS.find(g => g[0] === r.group)[1], r.label, r.a ? r.a.amount.toFixed(2) : '', r.b ? r.b.amount.toFixed(2) : '', C.used(r, p, c.def).amount.toFixed(2), r.unit === '分' && C.used(r, p, c.def).min != null ? (C.used(r, p, c.def).min * 60 * (1 + (C.used(r, p, c.def).from === 'a' ? 0 : r.up || 0))).toFixed(1) : '', hand ? '手入力' : (p || c.def) === 'a' ? '計算書' : r.b ? srcText(r.b) : '']; }), ['運賃・梱包材', '', c.a ? c.a.freight.toFixed(2) : '', c.b.freight.toFixed(2), c.now.freight.toFixed(2), '', ''], ['原価', '', c.a ? c.a.total.toFixed(2) : '', c.b.total.toFixed(2), c.now.total.toFixed(2), C.times(c.rows, c.picks, c.def).full.toFixed(1), '']]); return STAY; },
    csvall: () => { csv('品番の原価', [['品番', '材質', '外径', '肉厚', '長さ', '計算書 円', '図面・表 円', '使う原価 円', '1本の時間 秒'], ...entries().map(e => { const c = calc(e); return [e.name, e.pipe.mat, e.pipe.od, e.pipe.t, e.pipe.len, c.a ? c.a.total.toFixed(2) : '', c.b.total.toFixed(2), c.now.total.toFixed(2), C.times(c.rows, c.picks, c.def).full.toFixed(1)]; })]); return STAY; },
    view: t => { const c = t.dataset.v; openView(c + ' の図面', noDraw ? [''] : [`img/${encodeURIComponent(c)}.png`, ...morePages(c).map(n => 'drawings/' + encodeURIComponent(n))]); return STAY; },
    zoom: t => { zoom(+t.dataset.v); return STAY; }, closeview: () => { $('#view').close(); return STAY; }
  };
  const reopen = (w, q, l) => { if (!l.won) return; const d = w.deals.find(x => x.from === q.id + ':' + l.lid); delete l.won; if (d) delete d.from; };
  const SET = {
    hand: (k, i, v) => S.change(w => { const p = w.picks[U.id] ||= {}; if (v == null) delete p[k]; else p[k] = { hand: v }; if (!Object.keys(p).length) delete w.picks[U.id]; }),
    askdone: (k, i, v) => S.change(w => { ((w.asks[k] ||= {})[i] ||= {}).done = v; }), askmemo: (k, i, v) => S.change(w => { ((w.asks[k] ||= {})[i] ||= {}).memo = v; }),
    over: (k, i, v) => S.change(w => { (w.spec[U.id] ||= {})[k] = v; const o = D0.items.find(x => x.code === U.id).spec; if (o[k] === v) delete w.spec[U.id][k]; if (!Object.keys(w.spec[U.id]).length) delete w.spec[U.id]; }),
    price: (k, i, v) => { if (v == null && firstOf(U.kind, k) == null) return '単価を入れてください'; changePrice(U.kind, [{ code: k, price: v }], '手入力'); }, only: (k, i, v) => { U.only = v; }, padd: (k, i, v) => { U.padd[k] = v; }, impoff: (k, i, v) => { v ? U.imp.off.delete(k) : U.imp.off.add(k); },
    pipe: (k, i, v) => { const p = { ...custom().pipe, [k]: v }; if (p.t * 2 >= p.od) return '肉厚が外径の半分以上になっています'; S.change(w => { const x = custom(w), old = x.pipe.od; x.pipe[k] = v; x.pipeCode = null; if (k === 'od') x.spec.welds.forEach(q => { if (Math.abs(q.od - old) < 0.05) q.od = v; }); if (k === 'od' || k === 'len') ctx.heir.again(x, ctx.heir.H.SIZE); ctx.heir.seen(x, ['dim_' + k]); }); },
    spec: (k, i, v) => S.change(w => { custom(w).spec[k] = v; if (k === 'bends') { ctx.heir.again(custom(w), ctx.heir.H.SIZE); ctx.heir.seen(custom(w), ['dim_bends']); } else ctx.heir.seen(custom(w), [k]); }), x: (k, i, v) => S.change(w => { custom(w)[k] = v; ctx.heir.seen(custom(w), [{ kilnN: 'kiln', hangerN: 'hanger', packMin: 'pack' }[k]]); }),
    part: (k, i, v) => S.change(w => { const p = custom(w).spec.parts[i]; if (+k === 0) { p[0] = String(v || '').normalize('NFKC').trim(); p.length = 2; } else if (+k === 2 && v == null) p.length = 2; else p[k] = v; }),
    weld: (k, i, v) => S.change(w => { const q = custom(w).spec.welds[i]; if (k === 'how' && v === 'co2') delete q.how; else q[k] = v; if (k === 'n') ctx.heir.seen(custom(w), ['weld' + i]); if (k === 'how') ['weld', 'wtack'].forEach(n => dropPick(w, n, +i, true)); }),
    tack: (k, i, v) => S.change(w => { custom(w).spec.tack = v; ctx.heir.again(custom(w), ['tack']); }), painted: (k, i, v) => S.change(w => { custom(w).spec.painted = v === '1'; ctx.heir.seen(custom(w), ['painted']); ctx.heir.again(custom(w), ['hanger']); }),
    q: (k, i, v) => { if (k === 'due' && (v = dayIn(v)) == null) return DAYNG; S.change(w => { const q = quote(w); q[k] = v ?? ''; if (k === 'due') delete q.ask; if (HOOK.qfree) HOOK.qfree(w, q, k); }); }, addline: (k, i, v) => { if (!v) return void (U.typed = null); const p = itemOf(v, 'addline'); if (p.err) return p.err; const no = ctx.heir.hold(entry(p.id)); if (no) return no; S.change(w => addLine(quote(w), p.id)); },
    line: (k, i, v) => { if (quote().sent) return; S.change(w => {
      const q = quote(w), l = q.lines[i], e = entry(l.item), was = [l.unit, l.qty], flat = l.unit === Math.max(1, Math.round(l.costAt)), same = /への前回と同じ上乗せ$/.test(l.by || '');
      if (k === 'qty') { l.qty = v; if (e && (flat || same)) { const c = calcFor(e, v).now.total; l.unit = Math.max(1, Math.round(flat ? c : c * l.unit / l.costAt)); l.costAt = c; } }
      else { const cost = e ? calcFor(e, l.qty).now.total : l.costAt; if (k === 'add') l.unit = Math.max(1, Math.round((Math.round(cost) || cost) * (1 + v / 100))); else l[k] = v; l.costAt = cost; delete l.by; }
      if (l.unit !== was[0] || l.qty !== was[1]) reopen(w, q, l);
    }); },
    qall: (k, i, v) => { if (v == null) return; S.change(w => { const q = quote(w); q.lines.forEach(l => { const e = entry(l.item), cost = e ? calcFor(e, l.qty).now.total : l.costAt, u = l.unit; l.unit = Math.max(1, Math.round((Math.round(cost) || cost) * (1 + v / 100))); l.costAt = cost; delete l.by; if (l.unit !== u) reopen(w, q, l); }); }); toast(`${quote().lines.length}行に${v}%の上乗せを付けました`, true); },
    tb: (k, i, v) => { U.table = v; U.bends = 1; U.edit = null; }, bd: (k, i, v) => { U.bends = +v; U.edit = null; },
    won: (k, i, v) => S.change(w => { const q = quote(w), l = q.lines[i], e = entry(l.item), key = q.id + ':' + l.lid, d = w.deals.find(x => x.from === key); if (v == null) { delete l.won; w.deals = w.deals.filter(x => x.from !== key); return; } l.won = v; if (d) d.final = v; else w.deals.unshift({ id: S.nextId('d'), their: null, from: key, item: l.item, name: e.name, date: today(), qty: l.qty, ours: l.unit, final: v, costAt: calcFor(e, l.qty).now.total }); }),
    n: (k, i, v) => { U.newq[k] = v; },
    lot: (k, i, v) => S.change(w => { if (v == null) delete w.lots[k]; else w.lots[k] = v; }),
    deal: (k, i, v) => { if (k === 'item') { if (!v) return void (U.typed = null); const p = itemOf(v, 'd-item'); if (p.err) return p.err; v = p.id; if (U.deal.item && U.deal.item !== v) ['qty', 'ours', 'their', 'final', 'auto', 'from', 'sure'].forEach(q => { delete U.deal[q]; }); } U.deal[k] = v; }, dfrom: k => { freeDeal(U.deal); U.deal.from = k; }, old: (k, i, v) => { U.old = v; },
    rule: (k, i, v) => changeRule(r => { if (v == null || v === 'none') delete r[k]; else r[k] = v; }),
    rp: (k, f, v) => {
      const pc = f === 'min' || f === 'max', q = D().rule.proc[k], x = v == null ? null : pc ? v / 100 : v;
      if (x != null && ((f === 'min' && x > q.max) || (f === 'max' && x < q.min))) return '上乗せの下限が上限より大きくなっています';
      changeRule(r => { const p = (r.p ||= {})[k] ||= {}; if (x == null || (!pc && !x)) delete p[f]; else p[f] = x; if (pc && x != null && Math.abs(x - C.withRules(D0).rule.proc[k][f]) < 1e-9) delete p[f]; if (!Object.keys(p).length) delete r.p[k]; if (!Object.keys(r.p).length) delete r.p; });
    }
  };
  function read(t) {
    if (t.type === 'checkbox') return { v: t.checked };
    if (t.tagName === 'SELECT' || t.type === 'date') return { v: t.value };
    if (!t.classList.contains('num')) { const v = t.value.trim(); return !v && t.dataset.must ? { bad: `${t.dataset.name}を入れてください` } : { v }; }
    const v = num(t.value), lo = +t.dataset.min, hi = +t.dataset.max;
    if (v == null) return t.dataset.must ? { bad: `${t.dataset.name}を入れてください` } : { v: null };
    if (!isFinite(v) || v < lo || v > hi) return { bad: `${t.dataset.name}は${lo.toLocaleString()}〜${hi.toLocaleString()}の数字で入れてください` };
    return { v: t.dataset.int ? Math.round(v) : v };
  }
  let down = false, waiting = false;
  const later = () => { waiting = true; if (!down) setTimeout(flush, 0); };
  function flush() { if (!waiting || down) return; waiting = false; refresh(front()); }
  const front = () => $('#new').open ? drawNew : $('#imp').open ? drawImp : draw;
  const stale = () => { if (U.rej && performance.now() - U.rej.at > 600) U.rej = null; };
  addEventListener('pointerdown', () => { down = true; stale(); }, true); addEventListener('keydown', stale, true);
  ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { down = false; if (waiting) setTimeout(flush, 0); }, true));
  document.addEventListener('change', e => {
    const t = e.target.closest('[data-set]'); if (!t || (t.id && t.id === U.skip)) return;
    const r = read(t), err = r.bad || SET[t.dataset.set](t.dataset.k, t.dataset.i, r.v); U.bad = typeof err === 'string';
    if (typeof err === 'string') { toast(err); U.rej = { id: t.id, at: performance.now(), msg: err }; if (HOOK.bad) HOOK.bad(t); } else if (U.rej && U.rej.id === t.id) U.rej = null; if (HOOK.ng) HOOK.ng(t, typeof err === 'string' ? err : ''); if (typeof err !== 'string' && HOOK.again) HOOK.again(t);
    later();
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t || t.disabled) return;
    if (/^(del|mdel|plandel|placedel|actdel|measdel|smaildel|dropdraw)/.test(t.dataset.act)) { const n = performance.now(), hit = U.delAt != null && n - U.delAt < 600; U.delAt = n; if (hit) return; if (HOOK.ngcut && HOOK.ngcut(t)) return void refresh(front()); }
    if (ACT[t.dataset.act](t) !== STAY) refresh(front());
  });
  document.addEventListener('input', e => {
    const t = e.target; if (e.isComposing) return;
    if (t.id === 'pfind') { U.pf = t.value; priceRows(); }
    if (t.id === 'find') { U.find = t.value; $('#sitems').innerHTML = sideItems(); }
    if (t.id === 'lfind') { U.lf = t.value; const p = t.selectionStart; vList(); const n = $('#lfind'); n.focus(); n.setSelectionRange(p, p); }
  });
  document.addEventListener('compositionend', e => e.target.dispatchEvent(new Event('input', { bubbles: true })));
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); refresh(draw); }
    if (e.key === 'Escape' && (U.edit || U.mrow)) { U.edit = U.mrow = null; refresh(draw); }
    if (e.key === 'Enter' && e.target.closest && e.target.closest('dialog') && e.target.tagName === 'INPUT') e.preventDefault(), e.target.blur();
  });
  function undo() { const had = S.work.quotes.map(q => q.id), r = S.undo(), back = r && r !== 'taken' && S.work.quotes.find(q => !had.includes(q.id)); if (back && U.view === 'quote') U.quote = back.id;
    if (r === 'taken') toast('ほかの人が続きを直しているので、戻せません', false, 5000); else if (r) { if (U.view === 'cost' && !entry(U.id)) U.id = D0.items[0].code; toast('元に戻しました'); } else toast('戻せる変更はありません'); }
  let pickAll = null, picked = null;
  addEventListener('pointerdown', e => { const t = e.target, on = document.activeElement === t; pickAll = t.tagName === 'INPUT' && t.classList.contains('num') && (!on || (picked !== t && t.selectionStart === 0 && t.selectionEnd === t.value.length)) ? { t, x: e.clientX, y: e.clientY } : null; if (!on) picked = null; }, true);
  addEventListener('click', e => { const p = pickAll; pickAll = null; if (p && p.t === e.target && document.activeElement === p.t && Math.abs(e.clientX - p.x) < 4 && Math.abs(e.clientY - p.y) < 4) { p.t.setSelectionRange(p.t.value.length, p.t.value.length); p.t.select(); picked = p.t; } }, true);
  addEventListener('beforeprint', () => { if (U.view !== 'quote') return; const el = document.activeElement; if (el && el.tagName === 'INPUT') el.blur(); draw(); });
  const ngBase = () => [U.view, U.view === 'arrive' ? U.arr : U.view === 'quote' ? U.quote : U.view === 'cost' ? U.id : ''].join('/'), inNew = () => $('#new').open, ngAt = () => ngBase() + (inNew() ? '/new' : ''), ngs = () => (U.ng && U.ng[ngAt()]) || {};
  const ngRow = id => { const m = /^(l[aquw]-)(\d+)$/.exec(id), q = m && U.view === 'quote' && quote(), l = q && q.lines[+m[2]]; return l ? { p: m[1], lid: l.lid } : null; };
  HOOK.ng = (t, err) => {
    if (!t.id || t.tagName !== 'INPUT' || /^(checkbox|radio|date|range)$/.test(t.type) || (U.view === 'arrive' && t.dataset.i && ![U.arr, 'a:' + U.arr].includes(t.dataset.i))) return;
    const m = ngs(); if (err) m[t.id] = { v: t.value, msg: err, was: t.defaultValue, tab: U.tab, row: ngRow(t.id) }; else delete m[t.id]; U.ng = { ...U.ng, [ngAt()]: m };
  };
  HOOK.again = t => { const m = ngs(); Object.entries(m).forEach(([id, q]) => { const n = document.getElementById(id); if (!n || n === t || n.value !== q.v) return; const r = read(n); if (!r.bad && typeof SET[n.dataset.set](n.dataset.k, n.dataset.i, r.v) !== 'string') delete m[id]; }); };
  HOOK.ngcut = t => {
    const i = +t.dataset.i, re = { delpart: /^(p-[a-z]+|h-part)(\d+)$/, delweld: /^(w-[a-z]+|h-weld|h-wtack|hr-weld)(\d+)$/ }[t.dataset.act]; if (!re) return /^(mdel|plandel|placedel|actdel|measdel|smaildel)/.test(t.dataset.act) && ngStop();
    const m = ngs(), o = {}; Object.entries(m).forEach(([id, q]) => { const r = re.exec(id), n = r ? +r[2] : -1; if (n < i) o[id] = q; else if (n > i) o[r[1] + (n - 1)] = q; }); if (U.ng) U.ng[ngAt()] = o; return false;
  };
  const ngPut = (p, n) => { const q = s => n.closest(s), row = q('.fr,.rows3,.rowsw'), cell = q('td') || q('.qr>.mg') || q('.qr'); if (row) row.after(p); else if (cell) cell.append(p); else (q('label') || n).after(p); };
  function ngShow() {
    document.querySelectorAll('.ngm').forEach(p => p.remove()); const b = ngBase(), all = U.ng || {}, ls = U.view === 'quote' && quote() ? quote().lines : [];
    Object.keys(all).forEach(k => {
      if (k !== b && !(k === b + '/new' && inNew())) return void delete all[k];
      const m = all[k] = Object.fromEntries(Object.entries(all[k]).flatMap(([id, q]) => { const i = q.row ? ls.findIndex(l => l.lid === q.row.lid) : 0; return i < 0 ? [] : [[q.row ? q.row.p + i : id, q]]; }));
      Object.entries(m).forEach(([id, q]) => {
        const n = document.getElementById(id); if (!n) { if (q.tab === U.tab) delete m[id]; return; } if (n.defaultValue !== q.was) return void delete m[id];
        if (!n.classList.contains('ng')) { if (n.value === n.defaultValue) n.value = q.v; n.classList.add('ng'); n.setAttribute('aria-invalid', 'true'); n.setAttribute('aria-describedby', 'ng-' + id); }
        const p = document.createElement('output'); p.className = 'ngm noprint'; p.id = 'ng-' + id; p.innerHTML = `${esc(q.msg)}<button type="button" class="txt" tabindex="-1" data-act="ngback" data-v="${esc(id)}">${q.was ? `${esc(q.was)} に戻す` : '空に戻す'}</button>`; ngPut(p, n);
      });
    });
  }
  addEventListener('mousedown', e => { const b = e.target.closest && e.target.closest('[data-act=ngback]'), a = document.activeElement; if (b && a && a.id === b.dataset.v) e.preventDefault(); }, true);
  const ngStop = () => { const l = Object.entries(ngs())[0]; if (!l) return false; toast(l[1].msg, false, 5000); U.tab = l[1].tab; U.focus = l[0]; return true; };
  addEventListener('keydown', e => {
    const t = e.target, q = t && t.id && ngs()[t.id]; if (!q || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); ACT.ngback({ dataset: { v: t.id } }); refresh(front()); }
    if (e.key === 'Enter' && t.value === q.v) {
      let bad = true; if (!e.repeat) { U.bad = false; t.dispatchEvent(new Event('change', { bubbles: true })); bad = U.bad; U.bad = false; } if (bad) { e.preventDefault(); e.stopImmediatePropagation(); }
    }
  }, true);
  document.addEventListener('keydown', e => {
    const t = e.target, m = /^(la|lu|lq|lw)-(\d+)$/.exec(t.id || ''); if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !(m || t.id === 'd-final')) return; e.preventDefault(); if (e.repeat) return;
    const id = t.id, nx = m && m[1] + '-' + (+m[2] + 1); U.bad = false; t.blur(); const bad = U.bad; U.bad = false; U.focus = !bad && nx && document.getElementById(nx) ? nx : id; if (!bad && !m) ACT.adddeal(); refresh(draw);
  });
  function openView(name, list) { U.pages = { list, i: 0 }; $('#vname').textContent = name; $('#vpages').hidden = list.length < 2; $('#view').showModal(); showPage(0); }
  function showPage(i) { const p = U.pages; p.i = Math.min(p.list.length - 1, Math.max(0, i)); const im = $('#vimg'); if (p.list[p.i]) im.src = p.list[p.i]; else im.removeAttribute('src'); $('#vp').textContent = `${p.i + 1} / ${p.list.length}`; U.zoom = 1; zoom(0); $('#vbox').scrollTo(0, 0); }
  const box = $('#vbox');
  function zoom(d) { U.zoom = Math.min(4, Math.max(1, U.zoom + d * 0.5)); $('#vimg').style.width = U.zoom * 100 + '%'; $('#vz').textContent = Math.round(U.zoom * 100) + '%'; }
  let drag = null;
  box.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => { if (drag) { box.scrollLeft = drag.l - (e.clientX - drag.x); box.scrollTop = drag.t - (e.clientY - drag.y); } });
  ['pointerup', 'pointercancel'].forEach(n => box.addEventListener(n, () => { drag = null; }));
  async function copyText(s) {
    if (navigator.clipboard) return navigator.clipboard.writeText(s); const t = document.createElement('textarea'); t.value = s; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw new Error();
  }
  function csv(name, rows) {
    const q = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !isFinite(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = name.replace(/[\\/:*?"<>|]/g, '_') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  let toastT; const untoast = () => { clearTimeout(toastT); const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); };
  const toasted = () => { const t = $('#toast'); return t.matches(':popover-open') ? t.textContent : ''; };
  function toast(msg, canUndo, ms) { canUndo = canUndo && S.fresh; untoast(); const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${canUndo ? '<button class="txt" data-act="undo">元に戻す</button>' : ''}`; t.showPopover(); const sb = $('#status').getBoundingClientRect(); if (sb.right > 0) { t.style.setProperty('--r', Math.max(14, innerWidth - sb.right) + 'px'); t.style.setProperty('--t', Math.max(6, sb.top + sb.height / 2 - t.offsetHeight / 2) + 'px'); } toastT = setTimeout(untoast, ms || (canUndo ? 7000 : 3500)); }
  S.onChange = () => { if ($('#toast [data-act=undo]')) untoast(); };
  S.onStatus = () => { const s = $('#status'), bad = S.status === 'error' || S.off, m = { saved: S.at ? `${S.at.getHours()}:${String(S.at.getMinutes()).padStart(2, '0')} に保存しました` : '', saving: '保存しています', error: S.why || '保存できていません。自動でやり直します' }; s.innerHTML = S.off && S.status === 'saved' ? 'つながっていません。自動でやり直します' : esc(m[S.status]).replace('。', '。<wbr>'); s.classList.toggle('bad', !!bad); };
  let ime = false; addEventListener('compositionstart', () => { ime = true; }, true); addEventListener('compositionend', () => { ime = false; }, true);
  S.where = () => decodeURIComponent(location.hash.slice(1));
  S.busy = () => ime || !!document.querySelector('#new[open],#imp[open],#view[open]') || [...main.querySelectorAll('input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=search]),textarea')].some(t => { const q = ngs()[t.id]; return q ? t.value !== q.v : t.value !== t.defaultValue; });
  S.onSync = other => { if (other) { if (U.view === 'cost' && !entry(U.id)) U.id = D0.items[0].code; if (U.view !== 'team') { U.sync = true; try { refresh(draw); } finally { U.sync = false; } } else nav(); } if (ctx.bar) ctx.bar(); };
  Object.assign(VIEW, { list: vList, cost: vCost, quote: vQuote, deal: vDeal, price: vPrice }); OWN.rules = vRules;
  const draw = () => { if (LEAVE.now && LEAVE.now !== U.view) { LEAVE[LEAVE.now] && LEAVE[LEAVE.now](); } LEAVE.now = U.view; VIEW[U.view](); nav(); };
  function refresh(f) {
    const sig = e => (e && e.id ? String(e.value ?? '') + '\n' + ((e.dataset && e.dataset.name) || '') : ''), el0 = document.activeElement, was = (el0 && el0.id) || '', sig0 = sig(el0), id = U.focus || was, at = () => [U.view, U.arr, U.apage || 0].join('/'), at0 = at(), pos = ['.side', '#grid', '#look'].map(s => $(s) && [$(s).scrollTop, $(s).scrollLeft]), y = scrollY; U.nofocus = false; f();
    ['.side', '#grid', '#look'].forEach((s, i) => { if ($(s) && pos[i] && (i < 2 || at() === at0)) [$(s).scrollTop, $(s).scrollLeft] = pos[i]; }); const c = $('.side [aria-current="true"]'), sd = $('.side'); if (c && sd && c.getBoundingClientRect && c.id !== U.side) { const a = c.getBoundingClientRect(), b = sd.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) sd.scrollTop += a.top - b.top - b.height / 3; } U.side = c ? c.id : null; if (f === draw) scrollTo(0, y);
    const n = id && !U.nofocus && document.getElementById(id); if (n) { if (id !== was || sig(n) !== sig0) { U.ft = performance.now(); U.fid = id; } n.focus({ preventScroll: !U.focus }); if (n.tagName === 'INPUT' && n.select && n.type !== 'checkbox' && n.type !== 'search') n.select(); } U.focus = null;
  }
  function nav() {
    ngShow(); barSize(); const n = HOOK.count ? HOOK.count() : 0, cnt = { arrive: [n, '確かめていない図面'], quote: [S.work.quotes.filter(q => q.lines.length && !q.sent).length, '出していない見積書'], deal: [waiting4().length, '返事を待っている見積書'] };
    const b = ([k, t], i) => `<button id="nav-${k}" data-act="nav" data-v="${k}" ${k === U.view ? 'aria-current="page"' : ''}>${i == null ? '' : `<i>${i + 1}</i>`}${t}${cnt[k] && cnt[k][0] ? `<em title="${cnt[k][1]}" aria-label="${cnt[k][1]} ${cnt[k][0]}件">${cnt[k][0]}</em>` : ''}${k === 'arrive' && HOOK.fail && HOOK.fail() ? '<em class="stop" title="図面の受け取りが止まっています">止まっています</em>' : ''}</button>`;
    $('#nav').innerHTML = `<ol class="flow">${FLOW.map((v, i) => `<li>${b(v, i)}</li>`).join('')}</ol><div class="more">${MORE.map(v => b(v)).join('')}</div>`; document.title = (n ? `(${n}) ` : '') + '原価・見積｜見本'; if (ctx.bar) ctx.bar();
  }
  const barSize = () => { const b = $('#main .bar:not(.one)'), h = $('#main .lines thead'), r = document.documentElement.style; r.setProperty('--bar', (b ? b.offsetHeight : 0) + 'px'); r.setProperty('--th', (h && innerWidth >= 1000 ? h.offsetHeight : 0) + 'px'); };
  addEventListener('resize', barSize);
  const gs = $('#gs'), gsl = $('#gsl');
  function seek() {
    const q = word(gs.value), hit = s => String(s || '').normalize('NFKC').toLowerCase().includes(q); if (!q) { gsl.hidden = true; return; }
    const G = [['品番', entries().reverse().filter(e => hits(e, q)).map(e => ({ v: 'cost/' + e.id, name: e.name, sub: `${e.pipe.mat}　${dims(e.pipe)}`, side: yen(calc(e).now.total) }))],
      ['見積書', S.work.quotes.filter(k => hit([k.to, k.no, k.person, k.subject, ...k.lines.map(l => l.name)].join(' '))).map(k => ({ v: 'quote/' + k.id, name: k.to || '宛先なし', sub: `${k.no || ''}　${k.lines.length}件`, side: stage(k) }))],
      ['登録した品番', HOOK.mseek(q)], ['届いた図面', HOOK.seek ? HOOK.seek(hit) : []]].filter(g => g[1].length);
    gsl.innerHTML = G.map(([t, l]) => `<p>${t}${l.length > 6 ? `　${l.length.toLocaleString()}件のうち6件` : ''}</p>${l.slice(0, 6).map(r => `<button type="button" data-act="seek" data-v="${esc(r.v)}"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small><span class="sub">${esc(r.side)}</span></button>`).join('')}`).join('') || '<p style="padding-bottom:12px">見つかりません</p>';
    gsl.hidden = false; const f = gsl.querySelector('button'); if (f) f.classList.add('on');
  }
  const unseek = () => { gsl.hidden = true; gs.value = ''; };
  ACT.seek = t => { const v = t.dataset.v, i = v.indexOf('/'), view = v.slice(0, i), id = v.slice(i + 1); unseek(); gs.blur(); if (view === 'arrive') return ACT.totodo(t); if (view === 'master') return ACT.mstart({ dataset: { v: id } }); go(view, id); return STAY; };
  gs.addEventListener('focus', seek); gs.addEventListener('input', e => { if (!e.isComposing) seek(); });
  gs.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return; const l = [...gsl.querySelectorAll('button')], i = l.findIndex(b => b.classList.contains('on'));
    if (e.key === 'Escape') { unseek(); gs.blur(); } else if (e.key === 'Enter') { e.preventDefault(); if (l[i]) l[i].click(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && l.length) { e.preventDefault(); l[i] && l[i].classList.remove('on'); const n = l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]; n.classList.add('on'); n.scrollIntoView({ block: 'nearest' }); }
  });
  addEventListener('pointerdown', e => { if (!gsl.hidden && !e.target.closest('.gs')) gsl.hidden = true; });
  addEventListener('keydown', e => { if (e.key === '/' && !e.metaKey && !e.ctrlKey && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); gs.focus(); } });
  function render() { nav(); const cur = $('#nav [aria-current]'); if (cur) $('#nav').scrollLeft = cur.offsetLeft - $('#nav').offsetLeft - 60; refresh(draw); }
  const qfocus = () => { const q = quote(); if (!q || !q.lines.length) return null; if (!q.sent) { const o = q.lines.findIndex(l => l.qty === 1); return o < 0 ? 'qall' : 'lq-' + o; } const i = q.lines.findIndex(l => !l.won && entry(l.item)); return i < 0 ? null : 'lw-' + i; };
  function go(view, id) {
    if (view !== U.view) U.prev = U.view; U.view = view; U.edit = U.mrow = null; U.mm = {}; if (id) { if (view === 'quote') U.quote = id; else U.id = id; } if (view === 'quote') U.focus = qfocus();
    const h = '#' + view + (view === 'cost' ? '/' + U.id : view === 'quote' && U.quote ? '/' + U.quote : '');
    if (decodeURIComponent(location.hash) !== h) history.pushState(null, '', h); render(); scrollTo(0, 0);
  }
  function fromHash() { const el = document.activeElement; if (el && el !== document.body && el.blur) el.blur();
    const [v, i] = decodeURIComponent(location.hash.slice(1)).split('/'); U.view = VIEW[v] ? v : 'list'; if (v === 'cost' && i && entry(i)) U.id = i; if (v === 'quote' && i) U.quote = i; U.edit = null; render(); }
  const ctx = { $, main, C, S, U, D0, D, esc, jp, yen, sign, pct, dims, entries, entry, calc, calcFor, inp, field, pickItem, itemOf, drawNew, tackOf, finish, thumb, urls, openView, addItem, draft, asEntry, readOf, go, refresh, draw, render, csv, pickFile, post, toast, untoast, toasted, today, jdate, dayIn, dayText, DAYNG, VIEW, ACT, SET, KINDS, OWN, PICK, LEAVE, HOOK, STAY, noDraw, GROUPS, latest, addLine, newQuote, moved, kin, nav, places, placeOf, plansOf, chosen, runOf, dealRow, follow, shape, ngStop, noDrawOf: code => `img/${encodeURIComponent(code)}.png` };
  (window.Mods || []).forEach(f => f(ctx));
  addEventListener('popstate', fromHash); fromHash();
})();
