(window.Mods ||= []).push(x => {
  'use strict';
  const { main, C, S, U, D, esc, yen, pct, entry, entries, calc, inp, field, refresh, toast, moved, GROUPS, VIEW, ACT, SET, HOOK } = x;
  const sec = v => v == null ? '—' : (v < 100 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('ja-JP') + '秒';
  const hm = v => { const s = Math.round(v), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}時間${m ? m + '分' : ''}` : m ? `${m}分${s % 60 ? s % 60 + '秒' : ''}` : `${s}秒`; };
  const md = d => { const m = /^\d{4}-(\d\d)-(\d\d)/.exec(d || ''); return m ? `${+m[1]}/${+m[2]}` : ''; };
  const tableOf = name => Object.keys(D().tables).find(k => D().tables[k].name === name);
  const timesOf = (e, c = calc(e), lot = S.work.lots[e.id]) => C.times(c.rows, c.picks, c.def, lot);
  x.sec = sec; x.hm = hm; x.timesOf = timesOf;
  const cellKey = k => { const [t, b, od, len] = k.split('|'); return { t, b: +b, od: +od, len: +len }; };
  function cellNow(k) { const q = cellKey(k), t = D().tables[q.t]; return (C.cellFor(t, q.od, q.len, q.b) || {}).cell; }
  function measPanel(k, per) {
    const q = cellKey(k), t = D().tables[q.t], c = cellNow(k), f = U.mm ||= {}, list = S.work.meas[k] || [], first = c && (c.added ? c.first : c.v), one = f.n && f.min ? f.min * 60 / f.n : null, spot = /か所|箇所/.test(t.unit), e = c ? null : t.groups ? C.estimate(t, q.od, q.len, q.b) : null;
    return `<div class="meas"><p><b>${esc(t.name)}　φ${q.od}${q.len ? `・～${q.len}mm` : ''}${q.b ? `・${q.b}回曲げ` : ''}</b>　<span class="sub">${c ? `今 ${sec(c.v * 60)}（${c.added ? '測った値' : 'はじめの表'}）` : e ? `今 ${sec(e.v * 60)}（推定）` : '今は空白'}${c && c.added && first != null ? `　はじめの表は ${sec(first * 60)}` : ''}</span></p>
      <div class="mrow">${field('測った本数', 'mm-n', f.n, { set: 'mm', k: 'n', min: 1, max: 999999, int: 1, ph: '100' })}${field('かかった時間 分', 'mm-min', f.min, { set: 'mm', k: 'min', min: 0.01, max: 99999, ph: '42' })}${spot && !per ? field('1本のか所数', 'mm-per', f.per ?? 1, { set: 'mm', k: 'per', min: 1, max: 40, int: 1 }) : ''}
      <p class="mone">${one ? `1本 <b>${sec(one)}</b>${(per || f.per || 1) > 1 ? `　1か所 ${sec(one / (per || f.per))}` : ''}` : '<span class="sub">本数と時間を入れると、1本の秒数が出ます</span>'}</p><button class="btn main" id="mm-go" data-act="measadd" data-k="${esc(k)}" data-v="${per || ''}" ${one ? '' : 'disabled'}>記録する</button><button class="btn" id="mm-x" data-act="measclose">閉じる</button></div>
      ${list.length ? `<ul class="mlist">${list.map((m, i) => `<li>${md(m.d)}　${esc(m.n.toLocaleString())}本 ${esc(m.min.toLocaleString())}分　1本 ${sec(m.min * 60 / m.n)} <button class="x" id="mm-d${i}" data-act="measdel" data-k="${esc(k)}" data-i="${i}">削除</button></li>`).join('')}${list.length > 1 ? `<li class="sub">${list.length}回の合計で割った値を使っています</li>` : ''}</ul>` : ''}
      <p class="sub">段取りの時間は入れません（段取りは別に計算します）。${c && c.added ? `<button class="txt" id="mm-back" data-act="measback" data-k="${esc(k)}">${first == null ? '空白に戻す' : 'はじめの表の値に戻す'}</button>` : ''}</p></div>`;
  }
  const effect = (before, ok) => { const m = moved(before, D()); toast(`${ok}${m.length ? `。原価が動く品番は${m.length}件です` : ''}`, true); };
  SET.mm = (k, i, v) => { U.mm[k] = v; };
  ACT.measadd = t => {
    const k = t.dataset.k, f = U.mm, per = +t.dataset.v || f.per || 1, before = D(), row = U.mrow, e = U.view === 'cost' && entry(U.id);
    S.change(w => {
      const l = w.meas[k] ||= [], m = { d: x.today(), n: f.n, min: f.min, per }; l.push(m); w.table[k] = C.measured(l);
      if (!e || !row) return; const was = (w.picks[e.id] || {})[row], use = e.custom ? undefined : 'b';
      if (was === use) return; m.pick = [e.id, row, was ?? null]; setPick(w, e.id, row, use);
    });
    U.mm = {}; U.focus = 'mm-n'; effect(before, `1本 ${sec(f.min * 60 / f.n)}で記録しました`);
  };
  const setPick = (w, id, row, v) => { const p = w.picks[id] ||= {}; if (v == null) delete p[row]; else p[row] = v; if (!Object.keys(p).length) delete w.picks[id]; };
  const back = (w, l, gone) => gone.forEach(m => {
    if (m.pick) { const [id, row, was] = m.pick, e = entry(id), next = l.find(q => !q.pick && !q.from); if (next) next.pick = m.pick; else if (e && ((w.picks[id] || {})[row] ?? null) === (e.custom ? null : 'b')) setPick(w, id, row, was); }
    if (m.from) { const [rid, key] = m.from.split(':'), r = w.actuals.find(q => q.id === rid); if (r) x.unpick(w, r, key); }
  });
  x.unpick = (w, r, key) => { if (!(r.pick || {})[key]) return; delete r.pick[key]; if ((w.picks[r.item] || {})[key] === 'b') setPick(w, r.item, key, null); };
  ACT.measdel = t => { const k = t.dataset.k, before = D(); S.change(w => { const l = w.meas[k]; back(w, l, l.splice(+t.dataset.i, 1)); if (l.length) w.table[k] = C.measured(l); else { delete w.meas[k]; delete w.table[k]; } }); effect(before, '記録を削除しました'); };
  ACT.measback = t => { const k = t.dataset.k, before = D(); S.change(w => { const l = w.meas[k] || []; delete w.meas[k]; delete w.table[k]; back(w, [], l); }); effect(before, '戻しました'); };
  ACT.measclose = () => { U.mrow = U.edit = null; U.mm = {}; };
  ACT.meas = t => { U.mrow = U.mrow === t.dataset.k ? null : t.dataset.k; U.mm = {}; U.focus = U.mrow ? 'mm-n' : t.id; };
  ACT.tab = t => { U.tab = t.dataset.v; U.mrow = null; };
  HOOK.sum = (e, c) => { const t = timesOf(e, c); return `<div><dt>1本の時間</dt><dd id="sec">${Math.round(t.full).toLocaleString()}<i>秒</i></dd></div>`; };
  HOOK.time = (e, c) => {
    const lot = S.work.lots[e.id], t = timesOf(e, c), up = t.full - t.net > .05, top = Math.max(1, ...t.list.map(r => (r.sec || 0) * (1 + r.up))), row = k => c.rows.find(r => r.key === k), set = Object.values(D().rule.proc).some(p => p.setup);
    const why = r => { const q = row(r.key), b = q.b, o = [];
      if (r.src === 'sheet' && !q.a) o.push('計算書にはない工程');
      else o.push(r.src === 'hand' ? '手で直した時間' : r.src === 'sheet' ? '計算書' : r.src === 'none' ? '時間が分かりません' : r.src === 'estimate' ? (b.far ? '推定　近い実測なし' : '近い欄から推定') : r.src === 'base' ? '元の品番と同じ' : /測った値/.test(b.ref) ? '測った値' : '作業時間の表');
      if (r.src === 'sheet' && b && b.min != null && (!q.a || Math.abs(b.min - q.a.min) > .004)) o.push(`${/測った値/.test(b.ref) ? '測った値' : b.src === 'estimate' ? '推定' : '表'}では ${sec(b.min * 60)}`); return o.join('。'); };
    const keyOf = r => { const n = r.table && r.at && tableOf(r.table), q = n && C.cellFor(D().tables[n], r.at.od, r.at.len, r.at.bends); return q ? [n, q.bends, q.od, q.len].join('|') : null; };
    const n = up ? 5 : 3;
    return `<div class="scroll"><table class="tm"><thead><tr><th>工程</th><th class="n">1本の秒数</th>${up ? '<th class="n">上乗せ</th><th class="n">上乗せした秒数</th>' : ''}<th></th></tr></thead><tbody>
      ${GROUPS.map(([g, name]) => { const rs = t.list.filter(r => r.group === g); return rs.length ? `<tr class="g"><td>${name}</td><td class="n" colspan="${up ? 3 : 1}">${sec(rs.reduce((s, r) => s + (r.sec || 0) * (1 + r.up), 0))}</td><td></td></tr>${rs.map(r => { const k = keyOf(r), open = U.mrow === r.key && k; return `<tr class="${open ? 'open' : ''}"><td><span class="lab ${r.sec == null ? 'dot' : ''}">${esc(r.label)}</span><small>${esc(why(r))}</small></td><td class="n fig">${sec(r.sec)}</td>${up ? `<td class="n">${r.up ? '+' + pct(r.up) : ''}</td><td class="n fig">${r.sec == null ? '—' : sec(r.sec * (1 + r.up))}</td>` : ''}<td class="tb"><i style="--w:${((r.sec || 0) * (1 + r.up) / top * 100).toFixed(1)}%"></i>${k ? `<button class="txt" id="ms-${esc(r.key)}" data-act="meas" data-k="${esc(r.key)}">${open ? '閉じる' : '測った時間を入れる'}</button>` : ''}</td></tr>${open ? `<tr class="open"><td colspan="${n}">${measPanel(k, r.per)}</td></tr>` : ''}`; }).join('')}` : ''; }).join('')}
      <tr class="s t"><td>1本の合計</td><td class="n">${sec(t.net)}</td>${up ? `<td></td><td class="n">${sec(t.full)}</td>` : ''}<td class="sub" style="font-weight:400;font-size:13px">${hm(t.full)}${t.guess ? `　推定 ${t.guess}工程を含む` : ''}</td></tr></tbody></table></div>
      ${t.missing.length ? `<p class="warn" style="margin-top:14px">時間が分からず、合計に入っていない工程があります: ${esc(t.missing.join('、'))}</p>` : ''}
      <div class="lotrow">${field('1回に作る本数', 'lot2', lot, { set: 'lot', k: e.id, min: 1, max: 9999999, int: 1, ph: '例 300' })}${lot ? `<p><b class="fig">${esc(lot.toLocaleString())}本で ${hm(t.lot)}</b><br><small>${t.setup ? `段取り ${hm(t.setup)} ＋ ` : ''}1本 ${sec(t.full)} × ${esc(lot.toLocaleString())}本${t.setup ? '' : '　段取りは未入力'}</small></p>` : '<p class="sub">本数を入れると、全部でかかる時間が出ます。</p>'}${set ? '' : `<button class="txt" id="torule2" data-act="torule">段取り時間を入れる</button>`}</div>
      <ul class="notes"><li>パーカーと塗装は1釜・1ハンガーの単価で計算するので、秒数に入りません。</li><li>${up ? `上乗せは「単価」の「工程ごとの決まり」で変えられます。` : `取り回しなどの上乗せは、今は付けていません。「単価」の「工程ごとの決まり」で付けられます。`}</li></ul>`;
  };
  const fig = (v, d) => typeof v !== 'number' ? esc(v) : d != null ? v.toLocaleString('ja-JP', { maximumFractionDigits: d }) : Number.isInteger(v) || v >= 1000 ? Math.round(v).toLocaleString('ja-JP') : v.toFixed(1);
  function basisHtml(k, b, opts) {
    const rate = { kiln: ['1釜', 'kiln', C.KILN], paint: ['ハンガー1本', 'hanger', C.HANGER] }[k], one = rate && rate[0], now = rate && (S.work.prices.rates[rate[1]] ?? rate[2]);
    return `<div class="page"><h2>作業時間の表</h2><p class="sub">見本の値です。${rate ? `時間ではなく、${one}の費用の元になる数字なので、読むだけです。今の原価の計算は、${one} ${yen(now)}を使っています（「単価」で変えられます）。` : '読むだけです。' + esc(b.intro || '')}</p>
      <div class="tools"><label class="f">工程<select id="tb" data-set="tb">${opts}</select></label><span class="sub">${esc(b.sheet)}${b.src ? '　' + esc(b.src) : ''}</span></div>
      <div class="bss">${b.blocks.map(q => `<section><h3>${esc(q.title)}</h3><table class="bs"><tbody>${q.rows.map(r => `<tr${r.key ? ' class="k"' : ''}><td>${esc(r.label)}</td><td class="n">${fig(r.v, r.d)}${r.unit ? `<small>${esc(r.unit)}</small>` : ''}</td><td class="c">${esc(r.ref)}</td></tr>`).join('')}</tbody></table>${q.note ? `<p class="sub">${esc(q.note)}</p>` : ''}</section>`).join('')}</div></div>`;
  }
  VIEW.table = () => {
    const B = D().basis || {}, bk = /^basis:/.test(U.table) ? U.table.slice(6) : '';
    const T = D().tables; if (!B[bk] && !T[U.table]) U.table = 'bendS';
    const opts = Object.entries(T).map(([k, q]) => `<option value="${k}" ${k === U.table ? 'selected' : ''}>${esc(q.name)}</option>`).join('') + Object.entries(B).map(([k, q]) => `<option value="basis:${k}" ${'basis:' + k === U.table ? 'selected' : ''}>${esc(q.name)}</option>`).join('');
    if (B[bk]) { main.innerHTML = basisHtml(bk, B[bk], opts); return; }
    const t = T[U.table], g = t.groups && (t.groups.find(q => q.bends === U.bends) || t.groups[0]);
    const count = f => t.groups ? t.groups.reduce((s, q) => s + q.rows.reduce((a, r) => a + r.cells.filter(f).length, 0), 0) : t.list.length;
    const wish = [...new Map(D().items.flatMap(it => C.rows(D(), it).filter(r => r.b && r.b.src === 'estimate').map(r => [it.code + r.key, { it, r }]))).values()], added = Object.keys(S.work.table).length;
    const cell = (c, key, id, label, e) => `<button class="cell ${c ? (c.added ? 'add' : 'on') : ''}" id="${esc(id)}" data-act="cell" data-k="${esc(key)}" aria-pressed="${U.edit === key}" aria-label="${esc(label)}">${c ? c.v.toFixed(2) : e && !e.far ? e.v.toFixed(2) : ''}</button>`;
    main.innerHTML = `<div class="page"><h2>作業時間の表</h2><p class="sub">欄を押して、測った本数と時間を入れます。例：100本で42分 → 1本25.2秒。入れた時間は、すぐ原価と秒数に使われます。</p>
      <div class="tools"><label class="f">工程<select id="tb" data-set="tb">${opts}</select></label>${t.groups && t.groups[0].bends ? `<label class="f s">曲げ回数<select id="bd" data-set="bd">${t.groups.map(q => `<option value="${q.bends}" ${q === g ? 'selected' : ''}>${q.bends}回</option>`).join('')}</select></label>` : ''}
      <span class="sub">${esc(t.unit)}　入力済み ${count(Boolean).toLocaleString()}／${count(() => true).toLocaleString()}欄　測った欄 ${added}</span><div class="key"><span class="k1">はじめの表</span><span class="k2">測った時間</span><span>推定・空白</span></div></div>
      ${U.edit ? measPanel(U.edit) : wish.length ? `<p style="margin-bottom:14px"><b>先に測ると役に立つ欄</b>　${wish.map(({ it, r }, i) => `<button class="txt" id="wish${i}" data-act="wish" data-v="${esc(it.code)}|${r.key}">${esc(it.code)}の${esc(r.label.replace('　', ''))}</button>`).join('　')}</p>` : ''}
      <div class="grid" id="grid">${g ? `<table><thead><tr><th>長さ＼外径</th>${g.cols.map(c => `<th>φ${+c.toFixed(1)}</th>`).join('')}</tr></thead><tbody>${g.rows.map((r, ri) => `<tr><td>～${r.max}</td>${r.cells.map((c, i) => `<td>${cell(c, [U.table, g.bends || 0, g.cols[i], r.max].join('|'), `c-${ri}-${i}`, `φ${g.cols[i]}・～${r.max}に測った時間を入れる`, c ? null : C.estimate(t, g.cols[i], r.max, g.bends))}</td>`).join('')}</tr>`).join('')}</tbody></table>`
        : `<table><thead><tr><th>外径</th><th>分／か所</th></tr></thead><tbody>${t.list.map((q, i) => `<tr><td>φ${q.od}</td><td>${cell(q, [U.table, 0, q.od, 0].join('|'), `c-${i}`, `φ${q.od}に測った時間を入れる`)}</td></tr>`).join('')}</tbody></table>`}</div></div>`;
  };
  ACT.cell = t => { U.edit = U.edit === t.dataset.k ? null : t.dataset.k; U.mm = {}; U.focus = U.edit ? 'mm-n' : t.id; };
  ACT.wish = t => { const [code, key] = t.dataset.v.split('|'), r = C.rows(D(), D().items.find(i => i.code === code)).find(q => q.key === key), n = tableOf(r.b.table), q = C.cellFor(D().tables[n], r.b.at.od, r.b.at.len, r.b.at.bends); U.table = n; U.bends = q.bends || 1; U.edit = [n, q.bends, q.od, q.len].join('|'); U.mm = {}; U.focus = 'mm-n'; };
});
