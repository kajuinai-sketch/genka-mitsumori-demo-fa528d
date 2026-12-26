(async function () {
  'use strict';
  const $ = s => document.querySelector(s), main = $('#main'), C = window.Calc, S = window.Store;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let D0;
  try { const r = await fetch('data.json'); if (!r.ok) throw new Error('data.json がありません。build_data.py を実行してください'); D0 = await r.json(); await S.load(); }
  catch (e) { main.innerHTML = `<p class="wait">${esc(e.message || 'サーバーにつながりません')}</p>`; return; }
  const noDraw = new URLSearchParams(location.search).has('nodrawing');
  const jp = v => Math.round(v).toLocaleString('ja-JP'), yen = v => jp(v) + '円';
  const sign = v => { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toLocaleString('ja-JP'); };
  const dims = p => `φ${p.od}×${p.t}×${p.len}`;
  const STEPS = ['図面が届く', '寸法を確かめる', '原価を確かめる', '見積書を出す', '決まった値段を記録する'];
  const steps = now => `<ol class="steps noprint" aria-label="見積もりの順番">${STEPS.map((s, i) => `<li ${i + 1 === now ? 'aria-current="step"' : ''}><b>${i + 1}</b>${s}</li>`).join('')}</ol>`;
  const VIEWS = [['list', '一覧'], ['arrive', '届いた図面'], ['cost', '原価'], ['quote', '見積書'], ['deal', '決まった値段'], ['price', '単価'], ['table', '作業時間の表'], ['sales', '売上の変化'], ['inspect', '検品']], LATER = ['price', 'sales'];
  const GROUPS = [['material', '材料'], ['parts', '購入部品・塗料'], ['proc1', '切断・面取り・曲げ'], ['weld', '溶接・検査'], ['surface', 'パーカー・塗装'], ['packing', '梱包'], ['setup', '段取り']];
  const U = { view: 'list', id: D0.items[0].code, quote: null, table: 'bendS', bends: 1, edit: null, kind: 'pipes', pf: '', only: false, padd: {} };
  const VIEW = {}, OWN = {}, PICK = {}, LEAVE = {}, HOOK = {};
  let memoKey = '', memoD = null;
  function D() {
    const k = JSON.stringify([S.work.table, S.work.spec, S.work.prices, S.work.rules]);
    if (k !== memoKey) { memoKey = k; memoD = build(S.work.prices, S.work.rules); }
    return memoD;
  }
  const build = (prices, rules) => C.withRules(C.withAdded(C.withPrices({ ...D0, items: D0.items.map(i => ({ ...i, spec: { ...i.spec, ...S.work.spec[i.code] } })) }, prices), S.work.table), rules);
  const entries = () => [...D().items.map(it => ({ id: it.code, name: it.code, it, pipe: it.pipe, spec: it.spec, qty: it.qty })),
    ...S.work.items.map(x => { const it = D().items.find(i => i.code === x.base); return { id: x.id, name: x.name, custom: x, it, pipe: { ...it.pipe, ...x.pipe }, spec: { ...it.spec, ...x.spec }, qty: x.qty }; })];
  const entry = id => entries().find(e => e.id === id);
  function calc(e, d = D(), lot = S.work.lots[e.id]) {
    const picks = { setup: 'b', ...S.work.picks[e.id] }, x = e.custom;
    const rows = C.rows(d, e.it, x ? { pipe: x.pipe, spec: x.spec, price: x.price, pipeCode: x.pipeCode, kilnN: x.kilnN, hangerN: x.hangerN, packMin: x.packMin } : null, lot);
    const def = x ? 'b' : 'a';
    return { rows, picks, def, a: x ? null : C.total(e.it, rows, null, 'a'), b: C.total(e.it, rows, null, 'b'), now: C.total(e.it, rows, picks, def) };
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
  const biggest = rows => rows.filter(r => r.key !== 'setup').sort((x, y) => Math.abs(diff(y)) - Math.abs(diff(x)))[0];
  const finish = s => s.painted ? 'パーカー＋塗装' : 'パーカー';
  const num = s => { const t = String(s).normalize('NFKC').replace(/[,円分%本個φ\s]/g, ''); return t === '' ? null : Number(t); };
  const inp = (id, v, o = {}) => `<input id="${id}" class="${o.text ? '' : 'num'} ${o.cls || ''}" ${o.text ? '' : 'inputmode="decimal"'} ${o.list ? `list="${o.list}"` : ''} autocomplete="off" value="${esc(v ?? '')}" placeholder="${esc(o.ph || '')}" ${o.label ? `aria-label="${esc(o.label)}"` : ''} data-set="${o.set}" data-k="${esc(o.k ?? '')}" data-i="${esc(o.i ?? '')}" data-name="${esc(o.name || o.label || '')}" ${o.min != null ? `data-min="${o.min}"` : ''} ${o.max != null ? `data-max="${o.max}"` : ''} ${o.int ? 'data-int="1"' : ''} ${o.must ? 'data-must="1"' : ''}>`;
  const field = (name, id, v, o = {}) => `<label class="f ${o.wide || ''}">${name}${inp(id, v, { ...o, name })}${o.hint != null ? `<em>${esc(o.hint)}</em>` : ''}</label>`;
  const ownDraw = id => S.work.drawings[id], urls = d => d.pages.map(p => `img/${d.id}-${p}`);
  const thumb = (d, act, v) => `<button type="button" class="draw" id="draw" data-act="${act}" data-v="${esc(v)}" aria-label="図面を大きく開く"><img src="${esc(urls(d)[0])}" alt=""></button>`;
  const dropBox = (id, v) => `<button type="button" class="drop" id="${id}" data-act="pickdraw" data-v="${esc(v)}">図面を登録する<small>PDF・写真をここに置くか、押して選ぶ</small></button>`;
  const dfoot = (d, v) => `<div class="dfoot"><small title="${esc(d.name)}">${esc(d.name)}${d.pages.length > 1 ? `　${d.pages.length}ページ` : ''}</small><button type="button" class="txt" id="dre" data-act="pickdraw" data-v="${esc(v)}">差し替える</button><button type="button" class="txt" id="drm" data-act="dropdraw" data-v="${esc(v)}">外す</button></div>`;
  function drawSection(e) {
    const own = ownDraw(e.id), org = e.it.code;
    if (own) return `<section data-drop="${esc(e.id)}"><h3>図面</h3>${thumb(own, 'viewown', e.id)}${dfoot(own, e.id)}</section>`;
    if (e.custom) return `<section data-drop="${esc(e.id)}"><h3>図面</h3>${dropBox('dadd', e.id)}</section><section><h3>元にした ${esc(org)} の図面</h3>${drawing(org)}</section>`;
    return `<section data-drop="${esc(e.id)}"><h3>図面</h3>${drawing(org)}<div class="dfoot"><button type="button" class="txt" id="dadd" data-act="pickdraw" data-v="${esc(e.id)}">新しい図面に差し替える</button></div></section>`;
  }
  const drawing = code => `<button class="draw" id="draw" data-act="view" data-v="${esc(code)}" aria-label="${esc(code)}の図面を大きく開く">${noDraw ? '<span>図面</span>' : `<img src="img/${encodeURIComponent(code)}.png" alt="">`}</button>`;
  function asks(code, all) {
    const it = D().items.find(i => i.code === code), st = S.work.asks[code] || {};
    return it.ask.map((q, i) => { const s = st[i] || {}, id = `ask-${code}-${i}`; return `<li>${all ? `<button class="code" data-act="open" data-v="${esc(code)}">${esc(code)}</button>` : ''}<label class="ck ${s.done ? 'done' : ''}"><input type="checkbox" id="${id}" data-set="askdone" data-k="${esc(code)}" data-i="${i}" ${s.done ? 'checked' : ''}><span>${esc(q)}</span></label>
      ${inp(id + 'm', s.memo, { set: 'askmemo', k: code, i, text: 1, cls: 'memo', ph: '答え・メモ', label: 'メモ' })}</li>`; }).join('');
  }
  const openAsks = code => D().items.find(i => i.code === code).ask.filter((_, i) => !(S.work.asks[code]?.[i]?.done)).length;
  const MAX = 100, hits = (e, q) => !q || (e.name + ' ' + e.pipe.mat + ' ' + dims(e.pipe)).normalize('NFKC').toLowerCase().includes(q), word = s => (s || '').normalize('NFKC').toLowerCase().trim();
  function vList() {
    const es = entries(), org = es.filter(e => !e.custom).map(e => ({ e, c: calc(e) })), cus = es.filter(e => e.custom).reverse(), secOf = (e, c) => Math.round(C.times(c.rows, c.picks, c.def).full).toLocaleString() + '秒';
    const same = org.filter(x => Math.abs(x.c.a.total - x.e.it.total) < 0.01).length, left = org.reduce((s, x) => s + openAsks(x.e.id), 0), q = word(U.lf), hit = cus.filter(e => hits(e, q));
    main.innerHTML = `<div class="page"><div class="start"><div><h2>今日見る物</h2>${HOOK.home ? HOOK.home() : ''}${steps(0)}</div><span class="btns"><button class="btn main" id="new1" data-act="new">見積もりを始める</button></span></div>
      ${cus.length ? `<div class="phead" style="margin-bottom:8px"><h2>作った品番　<span class="sub" style="font-weight:400">${cus.length.toLocaleString()}件</span></h2><span class="sp"></span><input id="lfind" type="search" style="width:250px" placeholder="品番・材質・寸法で探す" aria-label="品番・材質・寸法で探す" autocomplete="off" value="${esc(U.lf || '')}"></div>
      <div class="scroll"><table><thead><tr><th>品番</th><th>元にした品番</th><th class="n">元の原価</th><th class="n">差</th><th class="n">1本の時間</th><th class="n">使う原価</th></tr></thead><tbody>${hit.slice(0, MAX).map(e => { const c = calc(e), b = C.total(e.it, C.rows(D(), e.it), null, 'b').total; return `<tr class="go" data-act="open" data-v="${esc(e.id)}"><td><button class="code" id="go-${esc(e.id)}">${esc(e.name)}</button><br><small>${esc(e.pipe.mat)}　${dims(e.pipe)}</small></td><td>${esc(e.it.code)}</td><td class="n">${yen(b)}</td><td class="n">${sign(c.now.total - b)}円</td><td class="n">${secOf(e, c)}</td><td class="n fig">${yen(c.now.total)}</td></tr>`; }).join('') || '<tr><td colspan="6"><small>見つかりません</small></td></tr>'}</tbody></table></div>${hit.length > MAX ? `<p class="sub" style="margin-top:8px">${hit.length.toLocaleString()}件のうち新しい${MAX}件を出しています。探して絞り込んでください。</p>` : ''}` : ''}
      <div class="phead" ${cus.length ? 'style="margin-top:44px"' : ''}><div><h2>見本の計算書の品番</h2><p class="sub">${same === org.length ? `${org.length}品番とも、計算書と同じ金額で計算できています。` : `${org.length}品番のうち${same}品番が、計算書と同じ金額です。`}</p></div><span class="sp"></span><button class="btn" id="csvall" data-act="csvall">CSVに書き出す</button></div>
      <div class="scroll"><table><thead><tr><th>品番</th><th class="n">計算書</th><th class="n">図面・表から</th><th class="n">差</th><th>次に見直すのはここ</th><th class="n">1本の時間</th><th class="n">使う原価</th></tr></thead><tbody>
      ${org.map(({ e, c }) => { const m = biggest(c.rows), d = diff(m); return `<tr class="go" data-act="open" data-v="${esc(e.id)}"><td><button class="code" id="go-${esc(e.id)}">${esc(e.id)}</button><br><small>${esc(e.pipe.mat)}　${dims(e.pipe)}</small></td>
        <td class="n">${yen(c.a.total)}</td><td class="n">${yen(c.b.total)}</td><td class="n">${sign(c.b.total - c.a.total)}円</td>
        <td>${Math.abs(d) >= 1 ? `<span class="dot">${esc(m.label)}</span><br><small>計算書 ${yen(m.a ? m.a.amount : 0)}、図面・表 ${yen(m.b ? m.b.amount : 0)}</small>` : '<small>大きな差なし</small>'}</td><td class="n">${secOf(e, c)}</td><td class="n fig">${yen(c.now.total)}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="sec"><h3>確かめたいこと　残り${left}件</h3><ul class="ask askall">${org.map(x => asks(x.e.id, true)).join('')}</ul></div></div>`;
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
    const p = c.picks[r.key], hand = p && typeof p === 'object', cur = hand ? 'hand' : p || c.def, u = C.used(r, p, c.def), split = !custom && Math.abs(diff(r)) >= 0.5;
    const cell = (k, s) => { if (!s) return '<span class="plain">—</span>'; const d = detail(s, r.label) + (k === 'b' && s.up && s.src !== 'none' ? `　＋${pct(s.up)}` : ''), body = `${s.src === 'none' ? '—' : yen(s.amount)}<small>${s.src === 'estimate' ? `<span class="est">${d}</span>` : d}</small>`; return split ? `<button class="val" id="v-${r.key}-${k}" data-act="pick" data-k="${r.key}" data-v="${k}" aria-pressed="${cur === k}">${body}</button>` : `<span class="plain">${body}</span>`; };
    const note = [r.a && r.a.note ? `計算書は${r.a.note}` : '', ...(r.b ? srcText(r.b).split('　単価を更新').map((s, i) => i ? '単価を更新' + s : s) : []), r.b && r.b.ask ? '単価が円/本の可能性あり。単位を確認' : '', r.unit === '分' && r.mach ? `1分　人${yen1(r.charge)}＋機械${yen1(r.mach)}` : ''].filter(Boolean);
    return `<tr id="r-${r.key}"><td><span class="lab ${split || (r.b && r.b.src === 'none' && cur === 'b') ? 'dot' : ''}">${esc(r.label)}</span>${note.map(n => `<small>${esc(n)}</small>`).join('')}${HOOK.line ? HOOK.line(r) : ''}</td>${custom ? '' : `<td class="c">${cell('a', r.a)}</td>`}<td class="c">${cell('b', r.b)}</td>
      <td class="c"><div class="hand ${hand ? 'on' : ''}">${inp('h-' + r.key, hand ? p.hand : '', { set: 'hand', k: r.key, label: r.label + 'を手で直す', name: r.label, min: 0, max: r.unit === '分' ? 999 : 9999999 })}<span>${r.unit}</span></div></td><td class="n fig">${yen(u.amount)}</td></tr>`;
  }
  function formCustom(e) {
    const x = e.custom, p = x.pipe, sp = e.spec, found = C.pipeOf(D(), e.it, p, x.pipeCode), h = e.it, cand = C.pipesFor(D(), p.mat, p.od, p.t);
    return `<fieldset><legend>寸法と材料</legend><div class="form">
      ${field('材質', 'f-mat', p.mat, { set: 'pipe', k: 'mat', text: 1, list: 'mats', must: 1 })}${field('外径 mm', 'f-od', p.od, { set: 'pipe', k: 'od', min: 6, max: 101.6, must: 1 })}${field('肉厚 mm', 'f-t', p.t, { set: 'pipe', k: 't', min: 0.5, max: 12, must: 1 })}${field('長さ mm', 'f-len', p.len, { set: 'pipe', k: 'len', min: 20, max: 6000, must: 1 })}
      ${field('材料単価 円/kg', 'f-price', x.price, { set: 'x', k: 'price', min: 1, max: 99999, ph: found ? String(kg1(found)) : String(h.pipe.price), hint: found ? '空欄なら鋼管の表の単価' : '表にない寸法。空欄なら元の単価' })}${field('曲げ回数', 'f-bends', sp.bends, { set: 'spec', k: 'bends', min: 0, max: 14, int: 1, must: 1 })}${field('曲げR mm', 'f-R', sp.R, { set: 'spec', k: 'R', min: 1, max: 999, hint: 'φ21.7超で1Dの判定に使用' })}${field('年間本数', 'f-qty', x.qty, { set: 'x', k: 'qty', min: 1, max: 9999999, int: 1 })}
      ${cand.length > 1 ? `<label class="f w2">使う鋼管<select id="f-pc" data-set="x" data-k="pipeCode">${cand.map(q => `<option value="${esc(q.code)}" ${q === found ? 'selected' : ''}>${esc(q.code)}　${kg1(q)}円/kg　${esc(q.sup || '')}</option>`).join('')}</select><em>同じ寸法が${cand.length}件あります</em></label>` : ''}</div></fieldset>
      <fieldset><legend>購入部品</legend>${sp.parts.map((q, i) => { const lp = D().parts[q[0]]; return `<div class="rows3">${inp('p-c' + i, q[0], { set: 'part', k: 0, i, text: 1, list: 'parts', label: '部品の品番', ph: '部品の品番' })}${inp('p-n' + i, q[1], { set: 'part', k: 1, i, min: 0, max: 999, label: '個数', must: 1 })}${inp('p-p' + i, q[2], { set: 'part', k: 2, i, min: 0, max: 999999, label: '単価', ph: lp != null ? lp + '円' : '単価 円' })}<button class="x" id="p-x${i}" data-act="delpart" data-i="${i}">外す</button></div>`; }).join('')}<button class="txt" id="addpart" data-act="addpart">部品を足す</button></fieldset>
      <fieldset><legend>溶接</legend>${sp.welds.map((w, i) => `<div class="rowsw"><select id="w-h${i}" data-set="weld" data-k="how" data-i="${i}" aria-label="溶接${i + 1}のしかた">${Object.entries(C.HOW).map(([k, h]) => `<option value="${k}" ${k === (w.how || 'co2') ? 'selected' : ''}>${h.pick}</option>`).join('')}</select><label>φ${inp('w-o' + i, w.od, { set: 'weld', k: 'od', i, min: 6, max: 101.6, must: 1, label: `溶接${i + 1}の外径` })}</label><label>${inp('w-n' + i, w.n, { set: 'weld', k: 'n', i, min: 0, max: 20, int: 1, must: 1, label: `溶接${i + 1}のか所数` })}か所</label><button class="x" id="w-x${i}" data-act="delweld" data-i="${i}">外す</button></div>`).join('')}
      <div class="wtools"><button class="txt" id="addweld" data-act="addweld">溶接を足す</button>${sp.welds.some(w => !C.HOW[w.how || 'co2'].main) ? `<label class="ck"><input type="checkbox" id="f-tack" data-set="tack" ${tackOf(e) ? 'checked' : ''}>CO2溶接は仮付けあり</label>` : ''}${sp.welds.some(w => C.HOW[w.how || 'co2'].main) ? '<small>TIG・ろう付けは、仮付けの時間も足します</small>' : ''}</div></fieldset>
      <fieldset><legend>仕上げ・梱包</legend><div class="form">${field('1釜の本数', 'f-kiln', x.kilnN ?? h.kiln.n, { set: 'x', k: 'kilnN', min: 1, max: 9999, int: 1, must: 1 })}<label class="f">塗装<select id="f-paint" data-set="painted"><option value="0">なし</option><option value="1" ${sp.painted ? 'selected' : ''}>あり</option></select></label>${sp.painted ? field('ハンガー数', 'f-hang', x.hangerN ?? (h.hanger.n || ''), { set: 'x', k: 'hangerN', min: 0, max: 99 }) : ''}${field('梱包 分', 'f-pack', x.packMin ?? h.packing.min, { set: 'x', k: 'packMin', min: 0, max: 99, must: 1 })}</div></fieldset>
      <datalist id="mats">${[...new Set(D().pipes.map(q => q.mat))].map(m => `<option value="${esc(m)}">`).join('')}</datalist><datalist id="parts">${Object.entries(D().parts).map(([k, v]) => `<option value="${esc(k)}">${v}円</option>`).join('')}</datalist>`;
  }
  const tackOf = e => e.spec.tack ?? e.it.proc2.some(l => l.label === '仮付け');
  function lotSection(e) {
    const lot = S.work.lots[e.id], set = Object.values(D().rule.proc).some(p => p.setup), at = n => calc(e, D(), n);
    const ns = [...new Set([1, 10, 50, 100, 500, 1000, ...(lot ? [lot] : [])])].sort((a, b) => a - b), has = set && at(1).rows.some(r => r.key === 'setup');
    return `<section><h3>1回に作る本数と原価</h3>${field('1回に作る本数', 'lot', lot, { set: 'lot', k: e.id, min: 1, max: 9999999, int: 1, ph: '本数' })}
      ${has ? `<table class="lots"><thead><tr><th>本数</th><th class="n">1本の原価</th><th class="n">うち段取り</th></tr></thead><tbody>${ns.map(n => { const c = at(n); return `<tr ${n === lot ? 'class="now"' : ''}><td>${n.toLocaleString()}本</td><td class="n">${yen(c.now.total)}</td><td class="n">${yen(c.now.groups.setup)}</td></tr>`; }).join('')}</tbody></table>${lot ? '' : '<p class="sub" style="margin-top:6px">本数を入れると、使う原価に段取りが入ります。</p>'}`
        : `<p class="sub" style="margin-top:6px">段取り時間がまだないので、何本でも同じ原価になります。<button class="txt" id="torule" data-act="torule">段取り時間を入れる</button></p>`}</section>`;
  }
  function vCost() {
    const e = entry(U.id) || entries()[0]; U.id = e.id;
    const c = calc(e), x = e.custom, m = x ? null : biggest(c.rows), max = Math.max(...Object.values(c.now.groups)), edited = Object.keys(S.work.picks[e.id] || {}).length;
    const baseTotal = x && C.total(e.it, C.rows(D(), e.it, null, S.work.lots[e.id]), null, 'b').total, over = S.work.spec[e.id] || {};
    main.innerHTML = `<div class="work">${sideList()}<div class="body">${x ? steps(3) : ''}<div class="bar"><div class="t">${x ? inp('f-name', x.name, { set: 'x', k: 'name', text: 1, cls: 'name', label: '品番', must: 1 }) : `<h2>${esc(e.name)}</h2>`}<p class="sub">${x ? `${esc(e.it.code)} をもとに作成` : esc(e.it.drawingNo)}　${esc(e.pipe.mat)} ${dims(e.pipe)}　${finish(e.spec)}${e.qty ? `　年間${e.qty.toLocaleString()}本` : ''}</p></div>
      <dl class="sums">${x ? `<div><dt>元の品番</dt><dd>${jp(baseTotal)}<i>円</i></dd></div><div><dt>差</dt><dd>${sign(c.now.total - baseTotal)}<i>円</i></dd></div>` : `<div><dt>計算書</dt><dd>${jp(c.a.total)}<i>円</i></dd></div><div><dt>図面・表から</dt><dd>${jp(c.b.total)}<i>円</i></dd></div>`}${HOOK.sum(e, c)}<div class="now"><dt>使う原価</dt><dd id="now">${jp(c.now.total)}<i>円</i></dd></div></dl>
      <div class="acts"><button class="btn" id="copy" data-act="copy">もとにして作る</button><button class="btn main" id="toquote" data-act="toquote">見積書に入れる</button></div></div>
      <div class="cols"><div>
      ${c.now.missing.length ? `<p class="warn">計算に入っていない項目があります: ${esc(c.now.missing.join('、'))}。右の欄に手で入れてください。</p>` : ''}
      ${x ? formCustom(e) : `${m && Math.abs(diff(m)) >= 1 ? `<div class="next"><b>次に見直すのはここ</b><span>${esc(m.label)}　計算書 ${yen(m.a ? m.a.amount : 0)}、図面・表 ${yen(m.b ? m.b.amount : 0)}</span><button class="txt" id="jump" data-act="jump" data-v="${m.key}">この行を見る</button></div>` : ''}`}
      <div class="seg" style="margin-bottom:12px"><button id="tab-yen" data-act="tab" data-v="yen" aria-pressed="${U.tab !== 'sec'}">金額の内訳</button><button id="tab-sec" data-act="tab" data-v="sec" aria-pressed="${U.tab === 'sec'}">時間の内訳</button></div>
      ${U.tab === 'sec' ? HOOK.time(e, c) : `<div class="scroll"><table class="lines"><thead><tr><th>工程</th>${x ? '' : '<th class="n">計算書</th>'}<th class="n">${x ? '計算した値' : '図面・表から'}</th><th class="n">手で直す</th><th class="n">使う金額</th></tr></thead><tbody>
      ${GROUPS.map(([k, n]) => { const rs = c.rows.filter(r => r.group === k); return rs.length ? `<tr class="g"><td colspan="${x ? 3 : 4}">${n}</td><td class="n">${yen(c.now.groups[k])}</td></tr>${rs.map(r => lineRow(r, c, x)).join('')}` : ''; }).join('')}
      <tr class="s"><td colspan="${x ? 3 : 4}">運賃・梱包材　<small style="display:inline">小計の${(e.it.freight * 100).toFixed(2)}%＋${e.it.pack}円</small></td><td class="n fig">${yen(c.now.freight)}</td></tr><tr class="s t"><td colspan="${x ? 3 : 4}">原価</td><td class="n">${yen(c.now.total)}</td></tr></tbody></table></div>
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">${x ? '' : `<button class="btn" id="allb" data-act="allb">すべて図面・表の値にする</button>`}<button class="btn" id="clear" data-act="clear" ${edited ? '' : 'disabled'}>${x ? '手入力を消す' : '計算書の値に戻す'}</button><button class="btn" id="csv" data-act="csv">CSVに書き出す</button>${x ? '<span class="sp"></span><button class="x" id="del" data-act="delitem">この品番を削除</button>' : ''}</p>`}</div>
      <div class="rail">${drawSection(e)}
      ${x ? '' : `<section><h3>図面から拾った値</h3><div class="form" style="grid-template-columns:1fr 1fr">${field('曲げ回数', 'o-bends', e.spec.bends, { set: 'over', k: 'bends', min: 0, max: 14, int: 1, must: 1 })}${field('曲げR mm', 'o-R', e.spec.R, { set: 'over', k: 'R', min: 1, max: 999 })}</div>${Object.keys(over).length ? '<button class="txt" id="unover" data-act="unover">最初の値に戻す</button>' : ''}</section>`}
      ${lotSection(e)}
      <section><h3>原価の割合</h3><ul class="share">${[...GROUPS, ['freight', '運賃・梱包材']].filter(([k]) => k !== 'setup' || c.now.groups.setup).map(([k, n]) => `<li><span>${n}</span><span class="n">${yen(c.now.groups[k])}</span><span class="n sub">${(c.now.groups[k] / c.now.total * 100).toFixed(0)}%</span><i style="--w:${(c.now.groups[k] / max * 100).toFixed(1)}%"></i></li>`).join('')}</ul>${c.now.mac ? `<p class="sub" style="margin-top:8px">時間でかかる分　人 ${yen(c.now.man)}　機械 ${yen(c.now.mac)}</p>` : ''}</section>
      ${!x && e.it.ask.length ? `<section><h3>確かめたいこと</h3><ul class="ask">${asks(e.id)}</ul></section>` : ''}</div></div></div></div>`;
  }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const jdate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? `${+m[1]}年${+m[2]}月${+m[3]}日` : s || ''; };
  const quoteNo = w => { const d = today().replace(/-/g, ''); let n = 1; while (w.quotes.some(q => q.no === `${d}-${n}`)) n++; return `${d}-${n}`; };
  const keep = s => (/\d\s*[月/.\-]\s*\d/.test(s || '') ? '' : s || '');
  const newQuote = (w, to = '') => { const same = to && w.quotes.find(q => q.to === to), b = same || w.quotes[0] || {}, q = { id: S.nextId('q'), to, person: b.person || '', no: quoteNo(w), date: today(), valid: keep(b.valid), delivery: same ? keep(b.delivery) : '', note: same ? keep(b.note) : '', lines: [] }; w.quotes.unshift(q); return q; };
  const addLine = (q, id, n) => {
    const e = entry(id), qty = n || S.work.lots[id] || e.qty || 1, cost = calcFor(e, qty).now.total, own = latest().find(d => d.item === id), last = q.to && S.work.quotes.find(k => k !== q && k.to === q.to && k.lines.length), add = last ? last.lines[0].unit / last.lines[0].costAt : 0;
    q.lines.push({ item: id, name: e.name, qty, unit: own ? own.final : Math.max(1, Math.round(cost * (add || 1))), costAt: cost, ...(own ? { by: `${jdate(own.date)}に決まった単価` } : add ? { by: `${q.to}への前回と同じ上乗せ` } : {}) });
  };
  function replyText(q) {
    const sub = q.lines.reduce((s, l) => s + l.unit * l.qty, 0);
    return [`${q.to || '（宛先）'}`, 'ご担当者様', '', 'いつもお世話になっております。', `株式会社見本パイプ${q.person ? `の${q.person}` : ''}です。`, '', `ご依頼の${q.lines.length > 1 ? `${q.lines.length}点の` : ''}お見積書をお送りします。`, '', ...q.lines.map(l => { const e = entry(l.item); return `・${(e && e.custom && e.custom.no) || (e ? e.name : l.name)}　${l.qty.toLocaleString()}本　単価 ${yen(l.unit)}`; }), `・小計（税抜）　${yen(sub)}`, ...(q.no ? [`・見積番号　${q.no}`] : []), ...(q.delivery ? [`・納期　${q.delivery}`] : []), ...(q.valid ? [`・有効期限　${q.valid}`] : []), '', 'ご確認をお願いいたします。'].join('\n');
  }
  const stage = q => !q.lines.length ? '' : !q.sent ? 'まだ' : q.lines.every(l => l.won) ? '決まった' : '返事待ち';
  function vQuote() {
    const qs = S.work.quotes, q = qs.find(x => x.id === U.quote) || qs[0]; U.quote = q ? q.id : null;
    const side = `<aside class="side"><ul>${qs.map(x => `<li><button id="q-${x.id}" data-act="openq" data-v="${x.id}" ${x === q ? 'aria-current="true"' : ''}><b>${esc(x.to || '宛先なし')}</b><span>${stage(x)}</span><small>${x.lines.length}件　${esc(jdate(x.date))}</small></button></li>`).join('')}</ul><button class="btn" id="newq" data-act="newq">新しい見積書</button></aside>`;
    if (!q) { main.innerHTML = `<div class="work">${side}<div class="body"><div class="blank"><p>見積書はまだありません。</p><button class="btn main" id="newq2" data-act="newq">新しい見積書を作る</button></div></div></div>`; return; }
    const F = (n, k, o = {}) => field(n, 'qf-' + k, q[k], { set: 'q', k, text: 1, ...o });
    const ls = q.lines.map((l, i) => { const e = entry(l.item), c = e && calcFor(e, l.qty); return { l, i, e, cost: c ? c.now.total : l.costAt, miss: c ? c.now.missing : [], sec: c ? C.times(c.rows, c.picks, c.def, runOf(l.item, l.qty)) : null, run: c && c.now.groups.setup ? runOf(l.item, l.qty) : 0 }; });
    const sub = q.lines.reduce((s, l) => s + l.unit * l.qty, 0), tax = Math.floor(sub * 0.1), gain = ls.reduce((s, x) => s + (x.l.unit - x.cost) * x.l.qty, 0), work = ls.reduce((s, { l, sec }) => s + (sec ? sec.full * l.qty + sec.setup * Math.ceil(l.qty / runOf(l.item, l.qty)) : 0), 0);
    main.innerHTML = `<div class="work">${side}<div class="body">${steps(4)}<div class="bar"><div class="t"><h2>見積書</h2><p class="sub">${[q.sent ? `${jdate(q.sent)}に出しました` : '', q.due && !q.sent ? `<span class="${q.due <= today() ? 'dot' : ''}">回答期限　${jdate(q.due)}</span>` : '', q.hope ? `希望納期　${jdate(q.hope)}` : '', q.subject ? `件名「${esc(q.subject)}」` : ''].filter(Boolean).join('　') || '自動で保存されます'}</p></div><dl class="sums"><div><dt>作る時間</dt><dd>${work ? (work / 3600).toLocaleString('ja-JP', { maximumFractionDigits: 1 }) : 0}<i>時間</i></dd></div><div><dt>利益</dt><dd>${jp(gain)}<i>円</i></dd></div><div><dt>利益率</dt><dd>${sub ? (gain / sub * 100).toFixed(1) : '0.0'}<i>%</i></dd></div><div class="now"><dt>小計（税抜）</dt><dd id="qsum">${jp(sub)}<i>円</i></dd></div></dl><div class="acts"><button class="btn ${q.sent ? '' : 'main'}" id="print" data-act="print" ${q.lines.length ? '' : 'disabled'}>印刷・PDF</button><button class="btn" id="qreply" data-act="qreply" ${q.lines.length ? '' : 'disabled'}>返信文をコピー</button><button class="btn" id="qsent" data-act="qsent" ${q.lines.length ? '' : 'disabled'}>${q.sent ? '「まだ」に戻す' : '出した'}</button></div></div>
      <div class="qcols"><div class="qe"><div class="qf">${F('宛先', 'to', { ph: '会社名' })}${F('担当', 'person')}${F('見積番号', 'no')}<label class="f">日付<input type="date" id="qf-date" value="${esc(q.date)}" data-set="q" data-k="date"></label>${F('備考', 'note')}${F('有効期限', 'valid')}${F('納期', 'delivery')}</div>
      <div class="scroll" style="margin-top:22px"><table class="ql"><thead><tr><th>品番</th><th class="n">原価</th><th class="n">上乗せ %</th><th class="n">単価 円</th><th class="n">数量</th><th class="n">金額</th><th class="n">1本の利益</th><th></th></tr></thead><tbody>
      ${ls.map(({ l, i, e, cost, miss, run }) => { const moved = Math.abs(cost - l.costAt) >= 0.5; return `<tr><td>${e ? `<button class="code" id="ql-${i}" data-act="open" data-v="${esc(l.item)}">${esc(e.name)}</button>` : `${esc(l.name)}<br><small>品番は削除済み</small>`}${moved ? `<br><small class="dot">原価が${yen(l.costAt)}から変わりました</small> <button class="txt" id="re-${i}" data-act="recalc" data-i="${i}">単価を計算し直す</button>` : ''}${miss.length ? `<br><small class="dot">計算に入っていない：${esc(miss.map(m => m.replace(/　/g, ' ')).join('、'))}</small>` : ''}${q.sent && e ? `<label class="won">決まった単価${inp('lw-' + i, l.won, { set: 'won', i, min: 1, max: 99999999, label: '決まった単価', ph: '円' })}</label>` : ''}</td>
        <td class="n">${yen(cost)}${run ? `<br><small>1回${run.toLocaleString()}本の時</small>` : ''}</td><td class="n add">${inp('la-' + i, (Math.round((l.unit / cost - 1) * 1000) / 10).toFixed(1), { set: 'line', k: 'add', i, min: -99, max: 999, label: '上乗せ', must: 1 })}</td><td class="n">${inp('lu-' + i, l.unit, { set: 'line', k: 'unit', i, min: 1, max: 99999999, label: '単価', must: 1 })}${l.won ? '' : l.by ? `<small class="guess">${esc(l.by)}</small>` : hintPrice(e, cost, i, l.unit)}</td><td class="n">${inp('lq-' + i, l.qty, { set: 'line', k: 'qty', i, min: 1, max: 9999999, int: 1, label: '数量', must: 1 })}</td><td class="n fig">${yen(l.unit * l.qty)}</td><td class="n">${sign(l.unit - cost)}円</td><td><button class="x" id="lx-${i}" data-act="delline" data-i="${i}">外す</button></td></tr>`; }).join('')}</tbody></table></div>
      <div class="tools" style="margin-bottom:0">${pickItem('品番を足す', 'addline', '', { set: 'addline' })}${q.lines.length > 1 ? `<label class="f" style="width:150px">全部に同じ上乗せ %${inp('qall', '', { set: 'qall', min: -99, max: 999, label: '全部に同じ上乗せ' })}</label>` : ''}<span class="sp"></span><button class="x" id="delq" data-act="delquote">この見積書を削除</button></div></div>
      <div class="paper"><h1>見積書</h1><div class="ptop"><div><p class="to">${esc(q.to) || '　'}　御中</p></div><div class="r">${q.no ? `見積番号　${esc(q.no)}<br>` : ''}${esc(jdate(q.date))}<br><b>株式会社 見本パイプ</b><br>〒000-0000<br>見本県見本市見本町1-2-3${q.person ? `<br>担当　${esc(q.person)}` : ''}</div></div>
      <p class="pay"><span>お見積金額（税込）</span><b>${yen(sub + tax)}</b></p>
      <table><thead><tr><th>品番・仕様</th><th class="n">数量</th><th class="n">単価</th><th class="n">金額</th></tr></thead><tbody>${ls.map(({ l, e }) => `<tr><td>${esc(e ? e.name : l.name)}${e ? `<br><small>${esc(e.pipe.mat)}　${dims(e.pipe)}　${finish(e.spec)}</small>` : ''}</td><td class="n">${l.qty.toLocaleString()}本</td><td class="n">${yen(l.unit)}</td><td class="n">${yen(l.unit * l.qty)}</td></tr>`).join('') || '<tr><td colspan="4"><small>品番を足してください</small></td></tr>'}
      <tr class="tt"><td colspan="2"></td><td>小計</td><td class="n">${yen(sub)}</td></tr><tr class="tt"><td colspan="2"></td><td>消費税 10%</td><td class="n">${yen(tax)}</td></tr><tr class="tt z"><td colspan="2" style="border-top:0"></td><td>合計</td><td class="n">${yen(sub + tax)}</td></tr></tbody></table>
      ${q.valid || q.delivery || q.note ? `<p class="pn">${[q.delivery && '納期　' + q.delivery, q.valid && '有効期限　' + q.valid, q.note && '備考　' + q.note].filter(Boolean).map(esc).join('\n')}</p>` : ''}</div></div></div></div>`;
  }
  function dealRow(x) { const e = entry(x.item), cost = e ? calcFor(e, x.qty).now.total : x.costAt; return { x, e, cost, gain: x.final - cost, rate: (x.final - cost) / x.final }; }
  const latest = () => { const m = new Map(); S.work.deals.forEach(x => { const o = m.get(x.item); if (!o || x.date > o.date) m.set(x.item, x); }); return [...m.values()]; };
  function guess(e, cost) {
    const all = latest(), own = all.find(x => x.item === e.id); if (own) return { price: own.final, from: `前回 ${jdate(own.date)}${own.qty ? `・${own.qty.toLocaleString()}本` : ''}` };
    const g = C.expect(all.map(dealRow).filter(r => r.e).map(r => ({ name: r.e.name, od: r.e.pipe.od, len: r.e.pipe.len, mat: r.e.pipe.mat, bends: r.e.spec.bends, ratio: r.x.final / r.cost })), { ...e.pipe, bends: e.spec.bends }, cost);
    return g && { price: g.price, from: `似た ${g.used[0]}${g.used.length > 1 ? `ほか${g.used.length - 1}件` : ''} から` };
  }
  function hintPrice(e, cost, i, unit) { const g = e && guess(e, cost); return !g ? '' : `<small class="guess">${esc(g.from)}<br>${g.price === Math.round(unit) ? `${yen(g.price)}と同じ` : `<button class="txt" id="lg-${i}" data-act="useguess" data-i="${i}" data-v="${g.price}">${yen(g.price)}にする</button>`}</small>`; }
  function vDeal() {
    const n = U.deal ||= { item: entry(U.id) ? U.id : D0.items[0].code, date: today() }, e = entry(n.item), all = S.work.deals.map(dealRow), rs = (U.old ? all : latest().map(dealRow)).sort((a, b) => a.rate - b.rate), avg = rs.length ? rs.reduce((s, r) => s + r.rate, 0) / rs.length : 0, top = Math.max(0.01, ...rs.map(r => Math.abs(r.rate))), older = all.length - latest().length;
    const df = (name, k, o) => field(name, 'd-' + k, n[k], { set: 'deal', k, min: 1, max: 99999999, ...o });
    main.innerHTML = `<div class="page">${steps(5)}<div class="phead" style="margin-top:22px"><div><h2>決まった値段</h2><p class="sub">記録すると、高い品・安い品が分かり、次の見積書に単価の目安が出ます。</p></div><span class="sp"></span><button class="btn" id="dcsv" data-act="dealcsv" ${rs.length ? '' : 'disabled'}>CSVに書き出す</button></div>
      <div class="dform">${pickItem('品番', 'd-item', n.item, { set: 'deal', k: 'item', wide: 'w2' })}<label class="f">日付<input type="date" id="d-date" value="${esc(n.date)}" data-set="deal" data-k="date"></label>${df('本数', 'qty', { int: 1 })}${df('当社が出した単価', 'ours')}${df('相手の値段', 'their')}${df('決まった単価', 'final')}<button class="btn main" id="dadd" data-act="adddeal">記録する</button></div>
      ${e ? `<p class="sub" style="margin-top:8px">${esc(e.name)} の今の原価 ${yen(calcFor(e, n.qty).now.total)}</p>` : ''}
      <div class="sec"><div class="phead" style="margin-bottom:8px"><h3 style="margin:0">利益率の低い順${rs.length > 1 ? `　<span class="sub" style="font-weight:400">平均 ${pct(avg)}</span>` : ''}</h3><span class="sp"></span>${older ? `<label class="ck"><input type="checkbox" id="dold" data-set="old" ${U.old ? 'checked' : ''}>前の記録も出す（${older}件）</label>` : ''}</div>
      ${rs.length ? `<div class="scroll"><table class="dt"><thead><tr><th>品番</th><th>日付</th><th class="n">本数</th><th class="n">当社</th><th class="n">相手</th><th class="n">決まった単価</th><th class="n">原価</th><th class="n">1本の利益</th><th>利益率</th><th></th></tr></thead><tbody>${rs.map(({ x, e, cost, gain, rate }) => `<tr><td>${e ? `<button class="code" id="dg-${x.id}" data-act="open" data-v="${esc(x.item)}">${esc(e.name)}</button>` : `<b>${esc(x.name)}</b><br><small>品番は削除済み</small>`}</td><td><small>${esc(jdate(x.date))}</small></td><td class="n">${x.qty ? x.qty.toLocaleString() : ''}</td><td class="n">${x.ours ? yen(x.ours) : ''}</td><td class="n">${x.their ? yen(x.their) : ''}</td><td class="n fig">${yen(x.final)}</td><td class="n">${yen(cost)}${Math.abs(cost - x.costAt) >= 0.5 ? `<br><small>記録時 ${yen(x.costAt)}</small>` : ''}</td><td class="n">${sign(gain)}円</td><td class="rate"><span class="${gain < 0 ? 'dot' : ''}">${pct(rate)}</span><i class="${rate < 0 ? 'neg' : ''}" style="--w:${(Math.abs(rate) / top * 100).toFixed(1)}%"></i></td><td><button class="x" id="dx-${x.id}" data-act="deldeal" data-v="${x.id}">削除</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">まだ記録がありません。</p>'}</div></div>`;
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
    $('#pbody').innerHTML = hit.slice(0, MAX).map(r => `<tr><td><b class="fig">${esc(r.name)}</b>${r.hint ? `<br><small class="${r.ask ? 'dot' : ''}">${esc(r.hint)}</small>` : ''}</td>${rates ? '' : `<td>${esc(r.spec)}${r.spec && r.sup ? '<br>' : ''}<small>${esc(r.sup)}</small></td>`}<td class="n">${r.first == null ? '<small>追加</small>' : r.first.toLocaleString()}</td>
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
  const KN = k => KINDS.find(x => x[0] === k)[1];
  function vPrice() {
    const rates = U.kind === 'rates', rules = !!OWN[U.kind], a = U.padd, P = S.work.prices, n = Object.keys(P.pipes).length + Object.keys(P.parts).length + Object.keys(P.rates).length;
    main.innerHTML = `<div class="page" data-drop="price"><div class="phead"><div><h2>単価</h2><p class="sub">変えた単価は「図面・表から」と新しい品番の原価に使います。6品番の計算書の値は変わりません。</p></div><span class="sp"></span>${rules && U.kind !== 'similar' ? '' : '<button class="btn main" id="pimp" data-act="pickprice">Excelを取り込む</button>'}</div>
      <div class="tools"><div class="seg">${KINDS.map(([k, t]) => `<button id="k-${k}" data-act="kind" data-v="${k}" aria-pressed="${k === U.kind}">${t}</button>`).join('')}</div>${rates || rules ? '' : `<input id="pfind" type="search" style="width:250px" placeholder="品番・材質・仕入先で探す" aria-label="品番・材質・仕入先で探す" autocomplete="off" value="${esc(U.pf)}">`}
      ${rules ? '' : `<label class="ck" style="width:auto"><input type="checkbox" id="ponly" data-set="only" ${U.only ? 'checked' : ''}>変更したものだけ（全体で${n}件）</label><span class="sub" id="pcount"></span>`}</div>
      ${rules ? OWN[U.kind]() : `<div class="scroll"><table class="pt"><thead><tr><th>${rates ? '項目' : '品番'}</th>${rates ? '' : `<th>${U.kind === 'pipes' ? '材質・寸法' : '仕入先'}</th>`}<th class="n">はじめの単価</th><th class="n">今の単価</th>${rates ? '' : '<th>使っている品番</th>'}<th></th></tr></thead><tbody id="pbody"></tbody></table></div>
      ${rates ? '' : `<div class="sec"><h3>${KN(U.kind)}を1件足す</h3><div class="padd">${field('品番', 'pa-code', a.code, { set: 'padd', k: 'code', text: 1, wide: 'w2' })}${U.kind === 'pipes' ? field('材質', 'pa-mat', a.mat, { set: 'padd', k: 'mat', text: 1 }) + field('外径 mm', 'pa-od', a.od, { set: 'padd', k: 'od', min: 3, max: 200 }) + field('肉厚 mm', 'pa-t', a.t, { set: 'padd', k: 't', min: 0.3, max: 20 }) : ''}${field(U.kind === 'pipes' ? '単価 円/kg' : '単価 円', 'pa-price', a.price, { set: 'padd', k: 'price', min: 0.01, max: 9999999 })}<button class="btn" id="padd" data-act="addprice">足す</button></div></div>`}
      <div class="sec"><h3>更新の記録</h3>${S.work.log.length ? `<ul class="log">${S.work.log.slice(0, 20).map(l => { const t = new Date(l.t), one = l.items.length === 1; const line = i => `${esc(l.kind === 'rates' ? RATES.find(r => r[0] === i[0])[1] : i[0])}　${i[1] == null ? '新規' : i[1].toLocaleString()} → ${i[2] == null ? '削除' : i[2].toLocaleString()}`; return `<li><span class="sub">${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}</span><div>${one ? line(l.items[0]) : `<details><summary>${KN(l.kind)} ${l.items.length}件</summary>${l.items.slice(0, 300).map(line).join('<br>')}</details>`}<small>　${esc(l.by)}</small></div></li>`; }).join('')}</ul>` : '<p class="sub">まだ更新はありません。</p>'}</div>`}</div>`;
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
    const row = r => { const p = r.from == null ? null : (r.price / r.from - 1) * 100; return `<tr><td><label class="ck"><input type="checkbox" id="im-${esc(r.code)}" data-set="impoff" data-k="${esc(r.code)}" ${m.off.has(r.code) ? '' : 'checked'}><span>${esc(r.code)}</span></label></td><td><small>${r.mat ? esc(r.mat) + '　φ' + r.od + '×' + r.t : esc(r.sup || '')}</small></td><td class="n">${r.from == null ? '新規' : r.from.toLocaleString()}</td><td class="n">${r.price.toLocaleString()}</td><td class="n">${p == null ? '' : `<span class="${Math.abs(p) >= 30 ? 'dot' : ''}">${p > 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%</span>`}</td></tr>`; };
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
      S.change(w => { w.drawings[to] = d; }); refresh(draw); toast('図面を登録しました', true);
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
      ${q.od || q.len ? '<h3 style="margin-top:20px">似ている順の品番</h3>' : '<p class="sub" style="margin-top:20px">図面がない時は、寸法を入れてください。似ている品番が近い順に並びます。</p>'}<ul>${(q.od || q.len ? list.slice(0, 8) : []).map(({ it }, i) => `<li><div><b class="fig">${esc(it.name)}</b><br><small>${esc(it.pipe.mat)}　${dims(it.pipe)}　曲げ${it.spec.bends}回　${finish(it.spec)}</small></div><span class="sp"></span><button type="button" class="btn ${i ? '' : 'main'}" id="n-go${i}" data-act="make" data-v="${esc(it.code)}">これをもとに作る</button></li>`).join('')}</ul>
      <p class="n" style="margin-top:16px"><button type="button" class="btn" data-act="closenew">やめる</button></p>`;
  }
  function make(e, q = {}) { let id; S.change(w => { id = addItem(w, e, q); }); go('cost', id); }
  function addItem(w, e, q = {}) {
      const id = S.nextId('n'), x = e.custom, pick = (k, v) => q[k] ?? v;
      const item = x ? structuredClone(x) : { base: e.it.code, pipe: { mat: e.it.pipe.mat, od: e.it.pipe.od, t: e.it.pipe.t, len: e.it.pipe.len }, spec: structuredClone({ bends: e.spec.bends, R: e.spec.R, painted: e.spec.painted, tack: tackOf(e), welds: e.spec.welds, parts: e.spec.parts }), qty: e.qty, price: null };
      const od0 = item.pipe.od; Object.assign(item, { id, name: q.name || e.name + ' の変更案' }); if (q.no) item.no = q.no; else delete item.no; if ('qty' in q) item.qty = q.qty;
      item.pipe = { mat: pick('mat', item.pipe.mat) || item.pipe.mat, od: pick('od', od0), t: pick('t', item.pipe.t), len: pick('len', item.pipe.len) };
      item.spec.bends = pick('bends', item.spec.bends); item.spec.welds.forEach(k => { if (Math.abs(k.od - od0) < 0.05) k.od = item.pipe.od; });
      if (item.pipe.t * 2 >= item.pipe.od) item.pipe.t = Math.round(item.pipe.od * 10 / 4) / 10;
      if (q.parts) item.spec.parts = structuredClone(q.parts); if (q.painted != null) item.spec.painted = q.painted; if (q.R) item.spec.R = q.R;
      w.items.push(item); if (q.drawing) w.drawings[id] = q.drawing; if (x && w.picks[e.id]) w.picks[id] = structuredClone(w.picks[e.id]);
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
    nav: t => go(t.dataset.v), open: t => go('cost', t.dataset.v), openq: t => go('quote', t.dataset.v),
    new: () => { U.newq = { name: '', mat: '', bends: null }; drawNew(); $('#new').showModal(); $('#n-name').focus(); }, closenew: () => $('#new').close(),
    make: t => { $('#new').close(); make(entry(t.dataset.v), U.newq); }, copy: () => { make(entry(U.id)); const n = $('#f-name'); n.focus(); n.select(); },
    pick: t => S.change(w => { const p = w.picks[U.id] ||= {}; if (t.dataset.v === 'a') delete p[t.dataset.k]; else p[t.dataset.k] = 'b'; if (!Object.keys(p).length) delete w.picks[U.id]; }),
    allb: () => { S.change(w => { const p = w.picks[U.id] ||= {}; calc(entry(U.id)).rows.forEach(r => { if (Math.abs(diff(r)) >= 0.5) p[r.key] = 'b'; }); }); toast('図面・表の値にしました', true); },
    clear: () => { S.change(w => { delete w.picks[U.id]; }); toast('戻しました', true); },
    unover: () => S.change(w => { delete w.spec[U.id]; }),
    jump: t => { const r = $('#r-' + t.dataset.v); r.scrollIntoView({ block: 'center' }); const b = r.querySelector('button,input'); if (b) b.focus({ preventScroll: true }); return STAY; },
    addpart: () => { S.change(w => { custom(w).spec.parts.push(['', 1]); }); U.focus = 'p-c' + (custom().spec.parts.length - 1); }, delpart: t => S.change(w => { custom(w).spec.parts.splice(+t.dataset.i, 1); dropPick(w, 'part', +t.dataset.i); }),
    addweld: () => { S.change(w => { const x = custom(w); x.spec.welds.push({ od: x.pipe.od, n: 1 }); }); U.focus = 'w-h' + (custom().spec.welds.length - 1); }, delweld: t => S.change(w => { custom(w).spec.welds.splice(+t.dataset.i, 1); ['weld', 'wtack'].forEach(n => dropPick(w, n, +t.dataset.i)); }),
    delitem: () => { const n = custom().name; S.change(w => { w.items = w.items.filter(x => x.id !== U.id); delete w.picks[U.id]; delete w.drawings[U.id]; delete w.lots[U.id]; delete w.inspect[U.id]; }); go('list'); toast(`${n} を削除しました`, true); },
    toquote: () => { S.change(w => { let q = w.quotes.find(x => x.id === U.quote) || w.quotes[0] || newQuote(w); U.quote = q.id; addLine(q, U.id); }); go('quote', U.quote); toast('見積書に入れました', true); },
    newq: () => { S.change(w => { U.quote = newQuote(w).id; }); go('quote', U.quote); $('#qf-to').focus(); },
    delquote: () => { S.change(w => { w.quotes = w.quotes.filter(x => x.id !== U.quote); }); U.quote = null; toast('見積書を削除しました', true); },
    delline: t => { S.change(w => { quote(w).lines.splice(+t.dataset.i, 1); }); toast('外しました', true); },
    recalc: t => S.change(w => { const l = quote(w).lines[+t.dataset.i], cost = calcFor(entry(l.item), l.qty).now.total; l.unit = Math.round(cost * l.unit / l.costAt); l.costAt = cost; }),
    torule: () => { U.kind = 'rules'; go('price'); $('#ru-cut-setup').focus(); },
    qsent: () => { const on = !quote().sent; S.change(w => { const q = quote(w); if (on) q.sent = today(); else delete q.sent; }); toast(on ? '出した日を記録しました。返事が来たら「決まった単価」を入れてください' : '戻しました', true); },
    qreply: () => { navigator.clipboard.writeText(replyText(quote())).then(() => toast('返信文をコピーしました。メールに貼り付けて、見積書のPDFを付けてください', false, 6000), () => toast('コピーできませんでした')); return STAY; },
    useguess: t => S.change(w => { const l = quote(w).lines[+t.dataset.i], e = entry(l.item); l.unit = +t.dataset.v; delete l.by; if (e) l.costAt = calcFor(e, l.qty).now.total; }),
    adddeal: () => {
      const n = U.deal, e = entry(n.item); if (!n.final) { U.focus = 'd-final'; return void toast('決まった単価を入れてください'); } if (!n.date) return void toast('日付を入れてください');
      S.change(w => { w.deals.unshift({ id: S.nextId('d'), item: n.item, name: e.name, date: n.date, qty: n.qty || null, ours: n.ours || null, their: n.their || null, final: n.final, costAt: calcFor(e, n.qty).now.total }); });
      U.deal = { item: n.item, date: n.date }; toast('記録しました', true);
    },
    deldeal: t => { S.change(w => { w.deals = w.deals.filter(x => x.id !== t.dataset.v); }); toast('記録を削除しました', true); },
    dealcsv: () => { csv('決まった値段', [['品番', '日付', '本数', '当社が出した単価 円', '相手の値段 円', '決まった単価 円', '今の原価 円', '記録した時の原価 円', '1本の利益 円', '利益率 %'], ...S.work.deals.map(dealRow).map(({ x, e, cost, gain, rate }) => [e ? e.name : x.name, x.date, x.qty ?? '', x.ours ?? '', x.their ?? '', x.final, cost.toFixed(2), x.costAt.toFixed(2), gain.toFixed(2), (rate * 100).toFixed(1)])]); return STAY; },
    print: () => { const q = quote(), o = document.title; document.title = ['見積書', q.to, q.date].filter(Boolean).join('_'); window.print(); document.title = o; return STAY; },
    pickdraw: t => { pickFile(t.dataset.v, '.pdf,.png,.jpg,.jpeg,.heic,.tif,.tiff,application/pdf,image/*', t.dataset.v === 'new'); return STAY; }, dropdraw: t => { S.change(w => { delete w.drawings[t.dataset.v]; }); toast('図面を外しました', true); },
    viewown: t => { const d = ownDraw(t.dataset.v); openView(d.name, urls(d)); return STAY; }, page: t => { showPage(U.pages.i + +t.dataset.v); return STAY; },
    pickprice: () => { pickFile('price', '.xlsx,.xlsm'); return STAY; }, kind: t => { U.kind = t.dataset.v; U.only = false; U.pf = ''; U.padd = {}; }, priceback: t => changePrice(U.kind, [{ code: t.dataset.v, price: null }], '手入力'),
    addprice: () => { const a = U.padd, pipe = U.kind === 'pipes', code = String(a.code || '').normalize('NFKC').trim(); if (!code || !a.price || (pipe && (!a.mat || !a.od || !a.t))) return void toast('すべての欄を入れてください'); if (nowOf(U.kind, code) != null) return void toast('同じ品番がすでにあります。上の表で単価を直してください'); if (pipe && a.t * 2 >= a.od) return void toast('肉厚が外径の半分以上になっています'); changePrice(U.kind, [pipe ? { code, price: a.price, mat: a.mat, od: a.od, t: a.t, sup: '' } : { code, price: a.price }], '手入力'); U.padd = {}; },
    closeimp: () => { $('#imp').close(); }, applyimp: () => { const m = U.imp, list = m.changed.concat(m.news).filter(r => !m.off.has(r.code)).map(({ from, ...r }) => r); $('#imp').close(); U.kind = m.kind; changePrice(m.kind, list, m.file); },
    undo: () => undo(), reload: () => { location.reload(); return STAY; },
    csv: () => { const e = entry(U.id), c = calc(e); csv(`原価_${e.name}`, [['区分', '工程', '計算書 円', '図面・表 円', '使う金額 円', '1本の時間 秒', '出どころ'], ...c.rows.map(r => { const p = c.picks[r.key], hand = p && typeof p === 'object'; return [GROUPS.find(g => g[0] === r.group)[1], r.label, r.a ? r.a.amount.toFixed(2) : '', r.b ? r.b.amount.toFixed(2) : '', C.used(r, p, c.def).amount.toFixed(2), r.unit === '分' && C.used(r, p, c.def).min != null ? (C.used(r, p, c.def).min * 60 * (1 + (C.used(r, p, c.def).from === 'a' ? 0 : r.up || 0))).toFixed(1) : '', hand ? '手入力' : (p || c.def) === 'a' ? '計算書' : r.b ? srcText(r.b) : '']; }), ['運賃・梱包材', '', c.a ? c.a.freight.toFixed(2) : '', c.b.freight.toFixed(2), c.now.freight.toFixed(2), '', ''], ['原価', '', c.a ? c.a.total.toFixed(2) : '', c.b.total.toFixed(2), c.now.total.toFixed(2), C.times(c.rows, c.picks, c.def).full.toFixed(1), '']]); return STAY; },
    csvall: () => { csv('品番の原価', [['品番', '材質', '外径', '肉厚', '長さ', '計算書 円', '図面・表 円', '使う原価 円', '1本の時間 秒'], ...entries().map(e => { const c = calc(e); return [e.name, e.pipe.mat, e.pipe.od, e.pipe.t, e.pipe.len, c.a ? c.a.total.toFixed(2) : '', c.b.total.toFixed(2), c.now.total.toFixed(2), C.times(c.rows, c.picks, c.def).full.toFixed(1)]; })]); return STAY; },
    view: t => { const c = t.dataset.v; openView(c + ' の図面', noDraw ? [''] : [`img/${encodeURIComponent(c)}.png`]); return STAY; },
    zoom: t => { zoom(+t.dataset.v); return STAY; }, closeview: () => { $('#view').close(); return STAY; }
  };
  const SET = {
    hand: (k, i, v) => S.change(w => { const p = w.picks[U.id] ||= {}; if (v == null) delete p[k]; else p[k] = { hand: v }; if (!Object.keys(p).length) delete w.picks[U.id]; }),
    askdone: (k, i, v) => S.change(w => { ((w.asks[k] ||= {})[i] ||= {}).done = v; }), askmemo: (k, i, v) => S.change(w => { ((w.asks[k] ||= {})[i] ||= {}).memo = v; }),
    over: (k, i, v) => S.change(w => { (w.spec[U.id] ||= {})[k] = v; const o = D0.items.find(x => x.code === U.id).spec; if (o[k] === v) delete w.spec[U.id][k]; if (!Object.keys(w.spec[U.id]).length) delete w.spec[U.id]; }),
    price: (k, i, v) => { if (v == null && firstOf(U.kind, k) == null) return '単価を入れてください'; changePrice(U.kind, [{ code: k, price: v }], '手入力'); }, only: (k, i, v) => { U.only = v; }, padd: (k, i, v) => { U.padd[k] = v; }, impoff: (k, i, v) => { v ? U.imp.off.delete(k) : U.imp.off.add(k); },
    pipe: (k, i, v) => { const p = { ...custom().pipe, [k]: v }; if (p.t * 2 >= p.od) return '肉厚が外径の半分以上になっています'; S.change(w => { const x = custom(w), old = x.pipe.od; x.pipe[k] = v; x.pipeCode = null; if (k === 'od') x.spec.welds.forEach(q => { if (Math.abs(q.od - old) < 0.05) q.od = v; }); }); },
    spec: (k, i, v) => S.change(w => { custom(w).spec[k] = v; }), x: (k, i, v) => S.change(w => { custom(w)[k] = v; }),
    part: (k, i, v) => S.change(w => { const p = custom(w).spec.parts[i]; if (+k === 0) { p[0] = String(v || '').normalize('NFKC').trim(); p.length = 2; } else if (+k === 2 && v == null) p.length = 2; else p[k] = v; }),
    weld: (k, i, v) => S.change(w => { const q = custom(w).spec.welds[i]; if (k === 'how' && v === 'co2') delete q.how; else q[k] = v; if (k === 'how') ['weld', 'wtack'].forEach(n => dropPick(w, n, +i, true)); }),
    tack: (k, i, v) => S.change(w => { custom(w).spec.tack = v; }), painted: (k, i, v) => S.change(w => { custom(w).spec.painted = v === '1'; }),
    q: (k, i, v) => S.change(w => { quote(w)[k] = v ?? ''; }), addline: (k, i, v) => { if (!v) return void (U.typed = null); const p = itemOf(v, 'addline'); if (p.err) return p.err; S.change(w => addLine(quote(w), p.id)); },
    line: (k, i, v) => S.change(w => { const l = quote(w).lines[i], e = entry(l.item), cost = e ? calcFor(e, l.qty).now.total : l.costAt; if (k === 'add') l.unit = Math.max(1, Math.round(cost * (1 + v / 100))); else l[k] = v; if (k !== 'qty') { l.costAt = cost; delete l.by; } }),
    qall: (k, i, v) => { if (v == null) return; S.change(w => { quote(w).lines.forEach(l => { const e = entry(l.item), cost = e ? calcFor(e, l.qty).now.total : l.costAt; l.unit = Math.max(1, Math.round(cost * (1 + v / 100))); l.costAt = cost; delete l.by; }); }); toast(`${quote().lines.length}行に${v}%の上乗せを付けました`, true); },
    tb: (k, i, v) => { U.table = v; U.bends = 1; U.edit = null; }, bd: (k, i, v) => { U.bends = +v; U.edit = null; },
    won: (k, i, v) => S.change(w => { const q = quote(w), l = q.lines[i], e = entry(l.item), key = q.id + ':' + l.item + ':' + i, d = w.deals.find(x => x.from === key); if (v == null) { delete l.won; w.deals = w.deals.filter(x => x.from !== key); return; } l.won = v; const o = { item: l.item, name: e.name, date: d ? d.date : today(), qty: l.qty, ours: l.unit, final: v, costAt: calcFor(e, l.qty).now.total }; if (d) Object.assign(d, o); else w.deals.unshift({ id: S.nextId('d'), their: null, from: key, ...o }); }),
    n: (k, i, v) => { U.newq[k] = v; },
    lot: (k, i, v) => S.change(w => { if (v == null) delete w.lots[k]; else w.lots[k] = v; }),
    deal: (k, i, v) => { if (k === 'item') { if (!v) return void (U.typed = null); const p = itemOf(v, 'd-item'); if (p.err) return p.err; v = p.id; } U.deal[k] = v; if (k === 'item') ['ours', 'their', 'final', 'qty'].forEach(f => { delete U.deal[f]; }); }, old: (k, i, v) => { U.old = v; },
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
  addEventListener('pointerdown', () => { down = true; }, true);
  ['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { down = false; if (waiting) setTimeout(flush, 0); }, true));
  document.addEventListener('change', e => {
    const t = e.target.closest('[data-set]'); if (!t) return;
    const r = read(t), err = r.bad || SET[t.dataset.set](t.dataset.k, t.dataset.i, r.v);
    if (typeof err === 'string') toast(err);
    later();
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t || t.disabled) return;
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
  function undo() { if (S.undo()) { if (U.view === 'cost' && !entry(U.id)) U.id = D0.items[0].code; toast('元に戻しました'); } else toast('戻せる変更はありません'); }
  function openView(name, list) { U.pages = { list, i: 0 }; $('#vname').textContent = name; $('#vpages').hidden = list.length < 2; $('#view').showModal(); showPage(0); }
  function showPage(i) { const p = U.pages; p.i = Math.min(p.list.length - 1, Math.max(0, i)); const im = $('#vimg'); if (p.list[p.i]) im.src = p.list[p.i]; else im.removeAttribute('src'); $('#vp').textContent = `${p.i + 1} / ${p.list.length}`; U.zoom = 1; zoom(0); $('#vbox').scrollTo(0, 0); }
  const box = $('#vbox');
  function zoom(d) { U.zoom = Math.min(4, Math.max(1, U.zoom + d * 0.5)); $('#vimg').style.width = U.zoom * 100 + '%'; $('#vz').textContent = Math.round(U.zoom * 100) + '%'; }
  let drag = null;
  box.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => { if (drag) { box.scrollLeft = drag.l - (e.clientX - drag.x); box.scrollTop = drag.t - (e.clientY - drag.y); } });
  ['pointerup', 'pointercancel'].forEach(n => box.addEventListener(n, () => { drag = null; }));
  function csv(name, rows) {
    const q = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !isFinite(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = name.replace(/[\\/:*?"<>|]/g, '_') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  let toastT; const untoast = () => { clearTimeout(toastT); const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); };
  function toast(msg, canUndo, ms) { untoast(); const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${canUndo ? '<button class="txt" data-act="undo">元に戻す</button>' : ''}`; t.showPopover(); toastT = setTimeout(untoast, ms || (canUndo ? 7000 : 3500)); }
  S.onStatus = () => { const s = $('#status'), m = { saved: S.at ? `${S.at.getHours()}:${String(S.at.getMinutes()).padStart(2, '0')} に保存しました` : '', saving: '保存しています', error: '保存できていません。自動でやり直します', conflict: '別の画面で変更されています <button class="btn" data-act="reload">読み込み直す</button>' }; s.innerHTML = m[S.status]; s.classList.toggle('bad', S.status === 'error' || S.status === 'conflict'); };
  Object.assign(VIEW, { list: vList, cost: vCost, quote: vQuote, deal: vDeal, price: vPrice }); OWN.rules = vRules;
  const draw = () => { if (LEAVE.now && LEAVE.now !== U.view) { LEAVE[LEAVE.now] && LEAVE[LEAVE.now](); } LEAVE.now = U.view; VIEW[U.view](); nav(); };
  function refresh(f) {
    const id = U.focus || (document.activeElement && document.activeElement.id), pos = ['.side', '#grid'].map(s => $(s) && [$(s).scrollTop, $(s).scrollLeft]), y = scrollY; f();
    ['.side', '#grid'].forEach((s, i) => { if ($(s) && pos[i]) [$(s).scrollTop, $(s).scrollLeft] = pos[i]; }); if (f === draw) scrollTo(0, y);
    const n = id && document.getElementById(id); if (n) { n.focus({ preventScroll: !U.focus }); if (n.tagName === 'INPUT' && n.select && n.type !== 'checkbox' && n.type !== 'search') n.select(); } U.focus = null;
  }
  function nav() { const n = HOOK.count ? HOOK.count() : 0; $('#nav').innerHTML = VIEWS.map(([k, t]) => `<button id="nav-${k}" ${LATER.includes(k) ? 'class="later"' : ''} data-act="nav" data-v="${k}" ${k === U.view ? 'aria-current="page"' : ''}>${t}${k === 'arrive' && n ? `<em>${n}</em>` : ''}</button>`).join(''); document.title = (n ? `(${n}) ` : '') + '原価・見積｜見本'; }
  function render() { nav(); const cur = $('#nav [aria-current]'); if (cur) $('#nav').scrollLeft = cur.offsetLeft - $('#nav').offsetLeft - 60; refresh(draw); }
  function go(view, id) {
    U.view = view; U.edit = U.mrow = null; U.mm = {}; if (id) { if (view === 'quote') U.quote = id; else U.id = id; }
    const h = '#' + view + (view === 'cost' ? '/' + U.id : view === 'quote' && U.quote ? '/' + U.quote : '');
    if (decodeURIComponent(location.hash) !== h) history.pushState(null, '', h); render(); scrollTo(0, 0);
  }
  function fromHash() { const [v, i] = decodeURIComponent(location.hash.slice(1)).split('/'); U.view = VIEW[v] ? v : 'list'; if (v === 'cost' && i && entry(i)) U.id = i; if (v === 'quote' && i) U.quote = i; U.edit = null; render(); }
  const ctx = { $, main, C, S, U, D0, D, esc, jp, yen, sign, pct, dims, steps, entries, entry, calc, calcFor, inp, field, pickItem, itemOf, drawNew, tackOf, finish, thumb, urls, openView, addItem, go, refresh, draw, render, csv, pickFile, post, toast, untoast, today, jdate, VIEW, ACT, SET, KINDS, OWN, PICK, LEAVE, HOOK, STAY, noDraw, GROUPS, latest, addLine, newQuote, moved, kin, nav };
  (window.Mods || []).forEach(f => f(ctx));
  addEventListener('popstate', fromHash); fromHash();
})();
