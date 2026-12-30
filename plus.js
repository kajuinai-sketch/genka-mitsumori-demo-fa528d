(function (root) {
  'use strict';
  function snapshot(C, c, lot, keyOf) {
    const lines = c.rows.map(r => {
      const u = C.used(r, c.picks[r.key], c.def), s = u.from === 'a' ? r.a : r.b, l = { key: r.key, group: r.group, label: r.label, amount: u.amount }; if (!s || (s.src === 'none' && u.from !== 'hand')) return { ...l, kind: 'yen', none: true };
      if (r.key === 'material' && s.kg) return { ...l, kind: 'kg', q: s.kg, p: u.amount / s.kg };
      if (r.key === 'setup') return { ...l, kind: 'min', q: r.b.setup / lot, p: u.amount / (r.b.setup / lot) };
      if (r.unit === '分' && u.min > 0) return { ...l, kind: 'min', q: u.min, p: u.amount / u.min, cell: keyOf ? keyOf(r) : null, per: (r.b && r.b.per) || 1 };
      return { ...l, kind: 'yen' };
    });
    return { lines, freight: c.now.freight, total: c.now.total };
  }
  function result(rec) {
    const made = rec.made, bad = Math.min(rec.bad || 0, made - 1), good = made - bad, why = [], put = (key, kind, d, l) => { if (Math.abs(d) >= 0.005) why.push({ key, kind, d, label: l ? l.label : '' }); }; let filled = 0;
    const lines = rec.est.lines.map(l => {
      const a = (rec.act || {})[l.key] || {}, on = a.q != null || a.p != null || a.y != null; if (on) filled++;
      if (l.kind === 'yen') { const v = a.y ?? l.amount; put(l.key, 'yen', v - l.amount, l); return { ...l, a, on, now: v }; }
      const q = a.q != null ? a.q / made : l.q, p = a.p ?? l.p; put(l.key, l.kind === 'kg' ? 'price' : 'rate', (p - l.p) * l.q, l); put(l.key, l.kind === 'kg' ? 'weight' : 'time', (q - l.q) * p, l); return { ...l, a, on, now: q * p, nq: q };
    });
    const sum = lines.reduce((s, l) => s + l.now, 0), loss = sum * (made / good - 1), fa = (rec.act || {}).freight, freight = fa && fa.y != null ? fa.y : rec.est.freight; if (fa && fa.y != null) filled++;
    put('bad', 'bad', loss); put('freight', 'yen', freight - rec.est.freight, { label: '運賃・梱包材' });
    const total = sum + loss + freight; why.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    return { lines, good, bad, loss, freight, total, diff: total - rec.est.total, all: (total - rec.est.total) * good, why, filled, of: lines.length + 1 };
  }
  const plain = s => s.replace(/　.*$/, '');
  function say(w) {
    const up = w.d > 0;
    switch (w.kind) {
      case 'price': return up ? '鋼管の値段が高かった' : '鋼管の値段が安かった';
      case 'weight': return up ? '鋼管を多く使った' : '鋼管が少なくて済んだ';
      case 'time': return `${plain(w.label)}の時間が${up ? '長かった' : '短かった'}`;
      case 'bad': return '不良の分';
      case 'yen': if (w.key === 'out') return `外に頼んだ分が${up ? '高かった' : '安かった'}`;
      default: return `${w.label.replace(/^部品　/, '')}が${up ? '高かった' : '安かった'}`;
    }
  }
  const howOf = s => { const k = [...new Set(s.welds.filter(w => w.n).map(w => w.how === 'tig2' ? 'tig' : w.how || 'co2'))]; return k.length ? k.sort().join('+') : 'none'; };
  function distance(C, q, e) {
    const p = e.pipe, same = (a, b) => a == null || a === '' ? b : a;
    return C.gap({ od: same(q.od, p.od), len: same(q.len, p.len), bends: same(q.bends, e.spec.bends), mat: q.mat || p.mat }, { ...p, bends: e.spec.bends }) + (q.how && q.how !== howOf(e.spec) ? 0.5 : 0) + (q.painted != null && q.painted !== !!e.spec.painted ? 0.5 : 0) + (q.t != null ? Math.abs(q.t - p.t) * 0.1 : 0);
  }
  root.Plus = { snapshot, result, say, howOf, distance };
  if (typeof module !== 'undefined') module.exports = root.Plus;
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof window !== 'undefined') (window.Mods ||= []).push(x => {
  'use strict';
  const { $, main, C, S, U, D, esc, jp, yen, sign, pct, dims, entry, entries, calc, inp, field, pickItem, itemOf, finish, urls, openView, addItem, go, csv, toast, today, jdate, latest, moved, places, placeOf, plansOf, chosen, GROUPS, KINDS, OWN, VIEW, ACT, SET, LEAVE, HOOK, STAY, noDraw, noDrawOf, sec, hm, follow, shape } = x, P = window.Plus;
  const HOWS = { co2: 'CO2溶接', tig: 'TIG溶接', ro: 'ろう付け', none: '溶接なし' }, howName = k => k.split('+').map(q => HOWS[q]).join('・');
  const SAMPLE = '<small class="dot">見本の数字</small>';
  const NEED = ['rate', 'once'], isSample = (plan, p) => NEED.some(k => !(p.ok || {})[k] && !(k === 'rate' && plan.price != null));
  const runs = lot => [...new Set([50, 100, 300, 500, 1000, 3000, ...(lot ? [lot] : [])])].sort((a, b) => a - b);
  const title = p => `${C.WHAT[p.what].name}を${placeOf(p.place).name}`;
  function crossText(e, p) {
    const f = how => n => calc(e, D(), n, how).now.total, r = C.crossing(f(null), f(p)), t = esc(title(p)); if (r.type === 'from' && r.n > 1e5) return `${t}に頼むと、10万本でも社内より高くなります`;
    return { from: `${t}に頼むと、<b>${(r.n || 0).toLocaleString()}本から</b>社内より安くなります`, upto: `${t}に頼むと、<b>${(r.n || 0).toLocaleString()}本までは</b>社内より安くなります`, always: `${t}に頼むと、何本でも社内より安くなります`, never: `${t}に頼むと、何本でも社内より高くなります`, same: `${t}に頼んでも、原価は同じです` }[r.type];
  }
  HOOK.place = e => {
    const lot = S.work.lots[e.id], n = lot || 300, plans = plansOf(e), on = chosen(e), cols = [{ how: null, c: calc(e, D(), n, null) }, ...plans.map(p => ({ how: p, c: calc(e, D(), n, p), place: placeOf(p.place), smp: isSample(p, placeOf(p.place)) }))];
    const base = cols[0].c, out = c => c.rows.find(r => r.key === 'out'), bad = q => q.how && (!out(q.c) || C.used(out(q.c), q.c.picks.out, q.c.def).from !== 'hand' && out(q.c).b.src === 'none'), secs = c => C.times(c.rows, c.picks, c.def).full, setup = base.now.groups.setup > 0;
    const row = (name, fn, cls = '') => `<tr class="${cls}"><td>${name}</td>${cols.map((q, i) => `<td class="n ${q.how === on || (!q.how && !on) ? 'cur' : ''}">${fn(q, i)}</td>`).join('')}</tr>`, days = p => `${esc(p.days)}日`;
    const best = l => { const v = l.filter(z => z != null); return v.length > 1 ? Math.min(...v) : null; }, dead = q => bad({ how: q.how, c: calc(e, D(), 1000, q.how) });
    const live = cols.map(q => q.how ? !dead(q) : true);
    return `<div class="tools" style="margin:0 0 14px">${field('1回に作る本数', 'lot3', lot, { set: 'lot', k: e.id, min: 1, max: 9999999, int: 1, ph: '300', wide: 's' })}<span class="${lot ? 'sub' : 'dot'}">${lot ? '' : '本数が未入力なので、300本で比べています'}</span><span class="sp"></span><button class="btn" id="pl-master" data-act="toplaces">作る場所の単価を直す</button><button class="btn" id="pl-add" data-act="planadd" ${plans.length >= 3 ? 'disabled' : ''}>比べる作り方を足す</button></div>
      ${plans.length ? `<ul class="say">${cols.map((q, i) => q.how && live[i] ? `<li>${crossText(e, q.how)}${q.smp ? `　${SAMPLE}` : ''}</li>` : '').join('')}</ul>` : ''}
      <div class="scroll"><table class="pc"><thead><tr><th></th><th class="n">社内で全部</th>${plans.map((p, i) => `<th class="n">${esc(title(p))} <button class="x" id="pl-x${i}" data-act="plandel" data-i="${i}">外す</button>${cols[i + 1].smp ? `<br>${SAMPLE}` : ''}</th>`).join('')}</tr></thead><tbody>
      ${row('頼む工程', (q, i) => q.how ? `<select id="pl-w${i - 1}" data-set="plan" data-k="what" data-i="${i - 1}" aria-label="頼む工程">${Object.entries(C.WHAT).map(([k, w]) => `<option value="${k}" ${k === q.how.what ? 'selected' : ''}>${w.name}</option>`).join('')}</select>` : '')}
      ${row('頼む場所', (q, i) => q.how ? `<select id="pl-p${i - 1}" data-set="plan" data-k="place" data-i="${i - 1}" aria-label="頼む場所">${places().map(p => `<option value="${esc(p.id)}" ${p.id === q.how.place ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : '')}
      ${row('1本の値段　円', (q, i) => { if (!q.how) return ''; const v = C.outsidePrice(calc(e, D(), n, null).rows, base.picks, base.def, { ...q.how, price: null }, q.place); return `${inp(`pl-y${i - 1}`, q.how.price, { set: 'plan', k: 'price', i: i - 1, min: 0, max: 9999999, label: '1本の値段', ph: v == null ? '入れてください' : (Math.round(v * 10) / 10).toLocaleString() })}<small>${q.how.price != null ? '見積もりの値段' : v == null ? '計算できない工程です' : `時間 × ${esc(q.place.rate)}円/分 で計算`}</small>`; })}
      ${row(`1本の原価<br><small>${esc(n.toLocaleString())}本の時</small>`, q => bad(q) ? `<span class="dot">${esc(out(q.c) ? out(q.c).b.why : 'この工程はありません')}</span>` : `<b class="big">${jp(q.c.now.total)}</b>円`, 'hi')}
      ${row('社内との差', q => !q.how || bad(q) ? '' : `${sign(q.c.now.total - base.now.total)}円<br><small>${esc(n.toLocaleString())}本で ${sign((q.c.now.total - base.now.total) * n)}円</small>`)}
      ${row('社内の作業時間', q => bad(q) ? '' : hm(secs(q.c) * n))}
      ${row('納期の目安', q => q.how ? days(q.place) : '')}
      ${row('', (q, i) => bad(q) ? '' : q.how === on || (!q.how && !on) ? '<b>今の計算</b>' : `<button class="btn" id="pl-u${i}" data-act="planuse" data-v="${q.how ? esc(q.how.id) : ''}">この作り方で計算する</button>`)}</tbody></table></div>
      <h3 style="margin-top:30px">本数ごとの1本の原価</h3><div class="scroll"><table class="pm"><thead><tr><th>本数</th><th class="n">社内で全部</th>${plans.map(p => `<th class="n">${esc(title(p))}</th>`).join('')}</tr></thead><tbody>${runs(lot).map(m => { const v = cols.map((q, i) => live[i] ? calc(e, D(), m, q.how).now.total : null), b = best(v); return `<tr ${m === lot ? 'class="now"' : ''}><td>${esc(m.toLocaleString())}本</td>${v.map(z => `<td class="n ${z != null && b != null && z <= b + 0.5 ? 'low' : ''}">${z == null ? '—' : yen(z)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
      <ul class="notes"><li>色の付いた欄が、その本数で一番安い作り方です。</li>${setup ? '' : `<li>段取り時間がまだないので、社内の原価は何本でも同じです。<button class="txt" id="torule" data-act="torule">段取り時間を入れる</button></li>`}<li>頼む場所の1回の費用（運賃と段取り）は、本数で割って足しています。</li>${cols.some(q => q.smp) ? '<li>「見本の数字」は仮の値です。単価を入れるまで、見積書には使えません。</li>' : ''}</ul>`;
  };
  const editPlans = (e, fn) => S.change(w => { const l = w.plans[e.id] = structuredClone(plansOf(e, w)); fn(l, w); });
  SET.plan = (k, i, v) => {
    const e = entry(U.id); editPlans(e, (l, w) => { l[i][k] = v; if (k !== 'price') l[i].price = null; const p = l[i]; if (w.make[e.id] === p.id && isSample(p, places(w).find(q => q.id === p.place))) { delete w.make[e.id]; setTimeout(() => toast('見本の数字になったので、社内で全部作る計算に戻しました', true)); } });
  };
  ACT.planadd = () => { const e = entry(U.id); editPlans(e, (l, w) => { const used = new Set(l.map(p => p.id)), id = ['p1', 'p2', 'p3', 'p4'].find(k => !used.has(k)); l.push({ id, place: places(w)[0].id, what: e.spec.welds.length ? 'weld' : 'cut', price: null }); }); };
  ACT.plandel = t => { const e = entry(U.id); editPlans(e, (l, w) => { const [p] = l.splice(+t.dataset.i, 1); if (w.make[e.id] === p.id) delete w.make[e.id]; }); toast('外しました', true); };
  ACT.unmake = () => { S.change(w => { delete w.make[U.id]; }); toast('社内で全部作る計算に戻しました', true); };
  ACT.planuse = t => {
    const e = entry(U.id), id = t.dataset.v; if (!id) return ACT.unmake(); const p = plansOf(e).find(q => q.id === id), pl = placeOf(p.place);
    if (isSample(p, pl)) return void toast(`${pl.name}は見本の数字です。「作る場所の単価を直す」で、実際の数字を入れてください`, false, 7000);
    if (pl.once && !S.work.lots[e.id]) { U.focus = 'lot3'; return void toast('先に、1回に作る本数を入れてください'); }
    editPlans(e, (l, w) => { w.make[e.id] = id; }); toast(`${title(p)}に頼む計算にしました`, true);
  };
  ACT.toplaces = () => { U.kind = 'places'; go('price'); };
  KINDS.push(['places', '作る場所']);
  OWN.places = () => {
    const use = id => entries().filter(e => { const p = chosen(e); return p && p.place === id; }).length, F = (p, k, o) => `<td class="n">${inp(`pp-${p.id}-${k}`, p[k], { set: 'place', k: p.id, i: k, label: p.name, cls: (p.ok || {})[k] ? 'up' : '', ...o })}</td>`, smp = p => ['rate', 'once', 'days'].some(k => !(p.ok || {})[k]);
    return `<p class="sub" style="margin:14px 0 12px">工程を頼む先の値段です。「原価」の「本数と作る場所」で、社内と比べる時に使います。</p>
      <div class="scroll"><table class="pp"><thead><tr><th>作る場所</th><th class="n">1分の単価　円</th><th class="n">1回の費用　円</th><th class="n">納期　日</th><th class="n">使っている品番</th><th></th></tr></thead><tbody>${places().map(p => `<tr><td>${inp(`pp-${p.id}-name`, p.name, { set: 'place', k: p.id, i: 'name', text: 1, must: 1, label: '作る場所', name: '作る場所' })}${smp(p) ? `<small class="dot">見本の数字があります</small>` : ''}</td>${F(p, 'rate', { min: 1, max: 99999, must: 1 })}${F(p, 'once', { min: 0, max: 99999999, must: 1 })}${F(p, 'days', { min: 0, max: 999, int: 1, must: 1 })}<td class="n">${use(p.id)}件</td><td class="n">${smp(p) ? `<button class="btn" id="pp-ok-${esc(p.id)}" data-act="placeok" data-v="${esc(p.id)}">この数字でよい</button> ` : ''}<button class="x" id="pp-x-${esc(p.id)}" data-act="placedel" data-v="${esc(p.id)}">削除</button></td></tr>`).join('')}</tbody></table></div>
      <button class="btn" id="pp-add" data-act="placeadd" style="margin-top:14px">作る場所を足す</button>
      <ul class="notes"><li>1分の単価は、社内と同じ時間で作るとして計算します。見積もりをもらった品番は、「本数と作る場所」で1本の値段を直接入れられます。</li><li>1回の費用は、頼むたびにかかる運賃と段取りです。</li><li>直した欄に色が付きます。色のない欄は、仮の「見本の数字」です。</li></ul>`;
  };
  const editPlaces = fn => S.change(w => { fn(w.places = structuredClone(places(w)), w); });
  SET.place = (id, k, v) => { const b = D(), was = placeOf(id); editPlaces(l => { const p = l.find(q => q.id === id); p[k] = v; if (k !== 'name') (p.ok ||= {})[k] = true; }); if (k !== 'name' && was[k] !== v) toast(`${was.name}の数字を直しました`, true); };
  ACT.placeok = t => { editPlaces(l => { l.find(q => q.id === t.dataset.v).ok = { rate: true, once: true, days: true }; }); toast('この数字を使います', true); };
  ACT.placeadd = () => { let id; editPlaces((l, w) => { id = S.nextId('w'); l.push({ id, name: '新しい場所', rate: 60, once: 5000, days: 14, ok: {} }); }); U.focus = `pp-${id}-name`; };
  ACT.placedel = t => {
    const id = t.dataset.v, p = placeOf(id); if (places().length < 2) return void toast('作る場所は1つ以上必要です'); if (entries().some(e => { const q = chosen(e); return q && q.place === id; })) return void toast(`${p.name}で計算している品番があるので、削除できません`);
    editPlaces((l, w) => { l.splice(l.findIndex(q => q.id === id), 1); Object.keys(w.plans).forEach(k => { w.plans[k] = w.plans[k].filter(q => q.place !== id); }); }); toast(`${p.name}を削除しました`, true);
  };
  const keyOf = r => { const n = r.b && r.b.table && r.b.at && Object.keys(D().tables).find(k => D().tables[k].name === r.b.table), q = n && C.cellFor(D().tables[n], r.b.at.od, r.b.at.len, r.b.at.bends); return q ? [n, q.bends, q.od, q.len].join('|') : null; };
  const shot = (e, n) => P.snapshot(C, calc(e, D(), n), n, keyOf), rec = (w = S.work) => w.actuals.find(r => r.id === U.act), fig1 = v => (Math.round(v * 10) / 10).toLocaleString('ja-JP');
  const sold = r => { const d = latest().find(k => k.item === r.item); return d ? d.final : null; };
  const nameOf = r => { const e = entry(r.item); return e ? e.name : r.name; };
  const whyList = R => { const top = Math.max(0.01, ...R.why.map(w => Math.abs(w.d))); return R.why.length ? `<ul class="vs">${R.why.slice(0, 8).map(w => `<li><span>${esc(P.say(w))}</span><i class="${w.d > 0 ? 'up' : ''}" style="--w:${(Math.abs(w.d) / top * 50).toFixed(1)}%"></i><b>${w.d > 0 ? '+' : '−'}${fig1(Math.abs(w.d))}円</b></li>`).join('')}</ul>` : '<p class="sub">まだ差はありません。左の表に、実際の数字を入れてください。</p>'; };
  function vOne(r) {
    const R = P.result(r), price = sold(r), e = entry(r.item), L = Object.fromEntries(R.lines.map(l => [l.key, l]));
    const now = (v, on) => `<td class="n ${on ? 'fig' : 'sub'}">${yen(v)}</td>`, gap = d => `<td class="n">${Math.abs(d) < 0.05 ? '' : `<span class="${d > 0 ? 'dot' : ''}">${d > 0 ? '+' : '−'}${fig1(Math.abs(d))}円</span>`}</td>`, box = (l, k, ph, u, o = {}) => `<span class="ub">${inp(`ac-${l.key}-${k}`, l.a[k], { set: 'act', k: l.key, i: k, min: 0, max: 99999999, ph, label: `${l.label}の実際`, cls: l.a[k] != null ? 'up' : '', ...o })}<em>${u}</em></span>`;
    const line = l => {
      const cell = l.kind === 'min' && l.key !== 'setup' && l.cell && l.a.q != null && !r.sample, on = cell && (S.work.meas[l.cell] || []).some(m => m.from === r.id + ':' + l.key);
      return `<tr><td><span class="lab ${l.none ? 'dot' : ''}">${esc(l.label)}</span>${l.none ? '<small>見積もりに入っていません</small>' : ''}</td><td class="n">${l.kind === 'kg' ? `${fig1(l.q * r.made)}kg<small>${fig1(l.p)}円/kg</small>` : l.kind === 'min' ? `${fig1(l.q * r.made)}分${l.key === 'setup' ? '' : `<small>1本 ${sec(l.q * 60)}</small>`}` : `${fig1(l.amount)}円/本`}</td>
        <td class="in">${l.kind === 'kg' ? box(l, 'q', fig1(l.q * r.made), 'kg') + box(l, 'p', fig1(l.p), '円/kg') : l.kind === 'min' ? box(l, 'q', fig1(l.q * r.made), '分') + (l.a.q != null && l.key !== 'setup' ? `<small>1本 ${sec(l.nq * 60)}</small>` : '') : box(l, 'y', fig1(l.amount), '円/本')}${cell ? `<button class="txt" id="au-${l.key}" data-act="actuse" data-k="${l.key}">${on ? '次の見積もりに使うのをやめる' : 'この時間を次の見積もりに使う'}</button>` : ''}</td><td class="n">${yen(l.amount)}</td>${now(l.now, l.on)}${gap(l.now - l.amount)}</tr>`;
    };
    const fr = { key: 'freight', label: '運賃・梱包材', a: (r.act || {}).freight || {} };
    main.innerHTML = `<div class="page"><div class="bar one"><div class="t"><button class="txt" id="ac-back" data-act="actback">一覧に戻る</button><h2>${esc(nameOf(r))}${r.sample ? `　${SAMPLE}` : ''}</h2><p class="sub">見積もりは、${jdate(r.t)}に記録した時の数字です。</p></div>
      <dl class="sums"><div><dt>見積もり</dt><dd>${jp(r.est.total)}<i>円</i></dd></div><div><dt>実際</dt><dd id="ac-now">${jp(R.total)}<i>円</i></dd></div>${price ? `<div><dt>決まった単価</dt><dd>${jp(price)}<i>円</i></dd></div><div><dt>1本の実際の利益</dt><dd id="ac-gain" class="${price < R.total ? 'low' : ''}">${sign(price - R.total)}<i>円</i></dd></div>` : ''}<div class="now"><dt>1本の差</dt><dd id="ac-diff">${sign(R.diff)}<i>円</i></dd></div></dl></div>
      <div class="dform" style="margin-top:18px"><label class="f">作った日<input type="date" id="ac-date" value="${esc(r.date)}" data-set="acth" data-k="date"></label>${field('作った本数', 'ac-made', r.made, { set: 'acth', k: 'made', min: 1, max: 9999999, int: 1, must: 1 })}${field('うち不良', 'ac-bad', r.bad, { set: 'acth', k: 'bad', min: 0, max: 9999999, int: 1, ph: '0' })}<p class="sub" style="padding-bottom:8px">入力 ${R.filled}／${R.of}。空欄は、見積もりと同じとして計算します。</p></div>
      <div class="cols acts2"><div class="scroll"><table class="av"><thead><tr><th>工程</th><th class="n">見積もり<br><small>${esc(r.made.toLocaleString())}本の分</small></th><th>実際<br><small>${esc(r.made.toLocaleString())}本の分</small></th><th class="n">1本<br><small>見積もり</small></th><th class="n">1本<br><small>実際</small></th><th class="n">差</th></tr></thead><tbody>
      ${GROUPS.map(([g, n]) => { const ls = R.lines.filter(l => l.group === g); return ls.length ? `<tr class="g"><td colspan="6">${n}</td></tr>${ls.map(line).join('')}` : ''; }).join('')}
      <tr class="g"><td colspan="6">そのほか</td></tr><tr><td><span class="lab">運賃・梱包材</span></td><td class="n">${fig1(r.est.freight)}円/本</td><td class="in">${box(fr, 'y', fig1(r.est.freight), '円/本')}</td><td class="n">${yen(r.est.freight)}</td>${now(R.freight, fr.a.y != null)}${gap(R.freight - r.est.freight)}</tr>
      ${R.bad ? `<tr><td><span class="lab">不良の分</span><small>${esc(R.bad.toLocaleString())}本にかかったお金を、良品${esc(R.good.toLocaleString())}本で割る</small></td><td></td><td></td><td></td>${now(R.loss, true)}${gap(R.loss)}</tr>` : ''}
      <tr class="s t"><td colspan="3">1本の原価</td><td class="n">${yen(r.est.total)}</td><td class="n">${yen(R.total)}</td><td class="n">${sign(R.diff)}円</td></tr></tbody></table></div>
      <div class="rail"><section><h3>差の理由（1本あたり）</h3>${whyList(R)}<p style="margin-top:12px"><b class="fig">良品${esc(R.good.toLocaleString())}本で ${sign(R.all)}円</b></p></section><section><button class="btn" id="ac-csv" data-act="actcsv1">CSVに書き出す</button> <button class="x" id="ac-del" data-act="actdel">この記録を削除</button></section></div></div></div>`;
  }
  VIEW.actual = () => {
    const r = rec(); if (r) return vOne(r); U.act = null;
    const red = q => { const p = sold(q.r); return p && Math.round(p - q.R.total) < 0 ? 1 : 0; }, n = follow(U.na ||= { date: today() }, ['made', 'bad']), l = S.work.actuals.map(r => ({ r, R: P.result(r) })).sort((a, b) => red(b) - red(a) || b.R.all - a.R.all), real = l.filter(q => !q.r.sample), miss = real.length ? real.reduce((s, q) => s + Math.abs(q.R.diff) / q.r.est.total, 0) / real.length : 0, dl = latest().find(d => d.item === n.item);
    main.innerHTML = `<div class="page"><div class="phead" style="margin-top:22px"><div><h2>実際との差</h2><p class="sub">作った後にかかった時間や材料を入れると、見積もりとの差と、その理由が出ます。</p></div><span class="sp"></span><button class="btn" id="ac-csvall" data-act="actcsv" ${l.length ? '' : 'disabled'}>CSVに書き出す</button></div>
      <div class="dform">${pickItem('品番', 'an-item', n.item, { set: 'an', k: 'item', wide: 'w2' })}<label class="f">作った日<input type="date" id="an-date" value="${esc(n.date)}" data-set="an" data-k="date"></label>${field('作った本数', 'an-made', n.made, { set: 'an', k: 'made', min: 1, max: 9999999, int: 1, ph: String((dl && dl.qty) || S.work.lots[n.item] || '') })}${field('うち不良', 'an-bad', n.bad, { set: 'an', k: 'bad', min: 0, max: 9999999, int: 1, ph: '0' })}<button class="btn main" id="an-go" data-act="actnew">実際の数字を入れる</button></div>
      <div class="sec">${l.length ? `<div class="phead" style="margin-bottom:8px"><h3 style="margin:0">作ってみて赤字の品番が先。あとは、見積もりより高くかかった順${real.length ? `　<span class="sub" style="font-weight:400">見積もりとのずれ 平均${pct(miss)}</span>` : ''}</h3></div>
      <div class="scroll"><table class="dt"><thead><tr><th>品番</th><th>作った日</th><th class="n">本数</th><th class="n">見積もり</th><th class="n">実際</th><th class="n">1本の差</th><th class="n">全部の差</th><th>一番大きい理由</th><th class="n">1本の<br>実際の利益</th></tr></thead><tbody>${l.map(({ r, R }) => { const p = sold(r), w = R.why[0]; return `<tr class="go" data-act="actopen" data-v="${esc(r.id)}"><td><button class="code" id="ao-${esc(r.id)}">${esc(nameOf(r))}</button>${r.sample ? `<br>${SAMPLE}` : ''}</td><td><small>${esc(jdate(r.date))}</small></td><td class="n">${esc(r.made.toLocaleString())}${R.bad ? `<br><small>不良 ${R.bad}</small>` : ''}</td><td class="n">${yen(r.est.total)}</td><td class="n fig">${yen(R.total)}</td><td class="n"><span class="${R.diff >= 0.5 ? 'dot' : ''}">${sign(R.diff)}円</span></td><td class="n">${sign(R.all)}円</td><td>${w ? `${esc(P.say(w))}<br><small>${w.d > 0 ? '+' : '−'}${fig1(Math.abs(w.d))}円</small>` : '<small>差なし</small>'}</td><td class="n">${p ? `<span class="${Math.round(p - R.total) < 0 ? 'dot' : ''}">${sign(p - R.total)}円</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`
        : `<p class="sub">まだ記録がありません。</p><button class="btn" id="an-sample" data-act="actsample" style="margin-top:12px">見本の記録を入れて見てみる</button>`}</div></div>`;
  };
  LEAVE.actual = () => { U.act = null; };
  const newRec = (w, e, o) => { const id = S.nextId('r'); w.actuals.unshift({ id, item: e.id, name: e.name, t: today(), act: {}, bad: null, ...o, est: shot(e, o.made) }); U.act = id; };
  SET.an = (k, i, v) => { if (k === 'item') { if (!v) return void (U.typed = null); const p = itemOf(v, 'an-item'); if (p.err) return p.err; v = p.id; } U.na[k] = v; };
  ACT.actnew = () => {
    const n = U.na, e = entry(n.item); if (!e) { U.focus = 'an-item'; return void toast('品番を選んでください'); }
    const d = latest().find(k => k.item === n.item), made = n.made || (d && d.qty) || S.work.lots[n.item]; if (!made) { U.focus = 'an-made'; return void toast('作った本数を入れてください'); } if (!n.date) return void toast('作った日を入れてください'); if ((n.bad || 0) >= made) { U.focus = 'an-bad'; return void toast('不良の本数が、作った本数以上になっています'); }
    S.change(w => newRec(w, e, { date: n.date, made, bad: n.bad || null })); U.na = null; U.focus = 'ac-material-q'; scrollTo(0, 0);
  };
  ACT.actsample = () => {
    const e = entry(U.id) && entry(U.id).spec.bends ? entry(U.id) : entries().find(q => q.spec.bends), made = 300;
    S.change(w => { newRec(w, e, { date: today(), made, bad: 4, sample: true }); const r = w.actuals[0], g = k => r.est.lines.find(l => l.key === k), m = g('material'), b = g('bend'), c = g('cut'); if (m.q) r.act.material = { q: Math.round(m.q * made * 1.04 * 10) / 10, p: Math.round(m.p * 1.05) }; if (b && b.q) r.act.bend = { q: Math.round(b.q * made * 1.25) }; if (c && c.q) r.act.cut = { q: Math.round(c.q * made * 0.9) }; });
    scrollTo(0, 0); toast('見本の数字を入れました。見終わったら「この記録を削除」で消せます', false, 7000);
  };
  ACT.actopen = t => { U.act = t.dataset.v; scrollTo(0, 0); }; ACT.actback = () => { U.act = null; scrollTo(0, 0); };
  const dropMeas = (w, r, key) => { const l = r.est.lines.find(q => q.key === key), m = l && l.cell && w.meas[l.cell]; if (!m) return; const k = m.filter(q => q.from !== r.id + ':' + key); if (k.length === m.length) return; if (k.length) { w.meas[l.cell] = k; w.table[l.cell] = C.measured(k); } else { delete w.meas[l.cell]; delete w.table[l.cell]; } };
  const addMeas = (w, r, key) => { const l = r.est.lines.find(q => q.key === key), a = r.act[key]; dropMeas(w, r, key); if (!l || !l.cell || !a || !a.q) return; const m = w.meas[l.cell] ||= []; m.push({ d: r.date, n: r.made, min: a.q, per: l.per, from: r.id + ':' + key }); w.table[l.cell] = C.measured(m); };
  const usedMeas = (w, r, key) => { const l = r.est.lines.find(q => q.key === key); return !!(l && l.cell && (w.meas[l.cell] || []).some(q => q.from === r.id + ':' + key)); };
  ACT.actdel = () => { S.change(w => { const r = rec(w); Object.keys(r.act).forEach(k => { dropMeas(w, r, k); x.unpick(w, r, k); }); w.actuals = w.actuals.filter(q => q !== r); }); U.act = null; toast('記録を削除しました', true); };
  SET.act = (k, f, v) => S.change(w => { const r = rec(w), was = usedMeas(w, r, k), a = r.act[k] ||= {}; if (v == null) delete a[f]; else a[f] = v; if (was) { addMeas(w, r, k); if (!usedMeas(w, r, k)) x.unpick(w, r, k); } if (!Object.keys(a).length) delete r.act[k]; });
  SET.acth = (k, i, v) => {
    const r = rec(); if (k === 'date' && !v) return '作った日を入れてください'; if ((k === 'bad' ? v || 0 : r.bad || 0) >= (k === 'made' ? v : r.made)) return '不良の本数が、作った本数以上になっています';
    S.change(w => { const q = rec(w); q[k] = v; Object.keys(q.act).forEach(a => { if (usedMeas(w, q, a)) addMeas(w, q, a); }); });
  };
  ACT.actuse = t => {
    const k = t.dataset.k, before = D(), r0 = rec(), on = usedMeas(S.work, r0, k), e = entry(r0.item);
    S.change(w => { const r = rec(w); const p = w.picks[r.item]; if (on) { dropMeas(w, r, k); x.unpick(w, r, k); return; } addMeas(w, r, k); if (e && !e.custom && !(p && p[k] != null)) { (w.picks[e.id] ||= {})[k] = 'b'; (r.pick ||= {})[k] = true; } });
    const m = moved(before, D()); toast(`${on ? '作業時間の表から外しました' : '作業時間の表に入れました'}${m.length ? `。原価が動く品番は${m.length}件です` : ''}`, true);
  };
  ACT.actcsv = () => { csv('実際との差', [['品番', '作った日', '作った本数', '不良', '見積もり 円', '実際 円', '1本の差 円', '全部の差 円', '一番大きい理由', '決まった単価 円', '実際の利益 円', '備考'], ...S.work.actuals.map(r => { const R = P.result(r), p = sold(r); return [nameOf(r), r.date, r.made, R.bad, r.est.total.toFixed(2), R.total.toFixed(2), R.diff.toFixed(2), Math.round(R.all), R.why[0] ? P.say(R.why[0]) : '', p ?? '', p ? (p - R.total).toFixed(2) : '', r.sample ? '見本' : '']; })]); return STAY; };
  ACT.actcsv1 = () => { const r = rec(), R = P.result(r); csv(`実際との差_${nameOf(r)}_${r.date}`, [['工程', '1本 見積もり 円', '1本 実際 円', '差 円'], ...R.lines.map(l => [l.label, l.amount.toFixed(2), l.now.toFixed(2), (l.now - l.amount).toFixed(2)]), ['運賃・梱包材', r.est.freight.toFixed(2), R.freight.toFixed(2), (R.freight - r.est.freight).toFixed(2)], ['不良の分', '0.00', R.loss.toFixed(2), R.loss.toFixed(2)], ['1本の原価', r.est.total.toFixed(2), R.total.toFixed(2), R.diff.toFixed(2)]]); return STAY; };
  const pageOf = e => { const own = S.work.drawings[e.id]; return own ? urls(own) : e.custom ? null : noDraw ? [''] : [noDrawOf(e.id)]; };
  const pic = (e, id) => { const u = pageOf(e); return u ? `<button class="draw" id="${esc(id)}" data-act="findview" data-v="${esc(e.id)}" aria-label="${esc(e.name)}の図面を大きく開く">${u[0] ? `<img src="${esc(u[0])}" alt="" loading="lazy">` : '<span>図面</span>'}</button>` : '<span class="nod">図面なし</span>'; };
  ACT.findview = t => { const e = entry(t.dataset.v); openView(e.name + ' の図面', pageOf(e)); return STAY; };
  const asQ = e => ({ base: e.id, mat: e.pipe.mat, od: e.pipe.od, t: e.pipe.t, len: e.pipe.len, bends: e.spec.bends, how: P.howOf(e.spec), painted: !!e.spec.painted });
  const pm = v => `${v > 0 ? '+' : '−'}${fig1(Math.abs(v))}`;
  function unlike(q, e) {
    const p = e.pipe, o = [], d = (k, v, name, u) => { if (q[k] != null && q[k] !== '' && Math.abs(v - q[k]) > 0.01) o.push(`${name} ${pm(v - q[k])}${u}`); };
    if (q.mat && q.mat !== p.mat) o.push('材質'); d('od', p.od, '外径', 'mm'); d('t', p.t, '肉厚', 'mm'); d('len', p.len, '長さ', 'mm'); d('bends', e.spec.bends, '曲げ', '回'); if (q.how && q.how !== P.howOf(e.spec)) o.push(howName(P.howOf(e.spec))); if (q.painted != null && q.painted !== !!e.spec.painted) o.push(e.spec.painted ? '塗装あり' : '塗装なし'); return o;
  }
  const near = (q, n) => entries().filter(e => e.id !== q.base).map(e => ({ e, d: P.distance(C, q, e) })).sort((a, b) => a.d - b.d).slice(0, n);
  const real = e => { const r = S.work.actuals.filter(k => k.item === e.id && !k.sample).sort((a, b) => b.date.localeCompare(a.date))[0]; return r ? P.result(r).total : null; };
  HOOK.kin = e => {
    const l = near(asQ(e), 3); return l.length ? `<section><h3>似た図面</h3><ul class="kin">${l.map(({ e: k }, i) => `<li><button class="txt" id="kin${i}" data-act="kinopen" data-v="${esc(k.id)}">${esc(k.name)}</button><span>${yen(calc(k).now.total)}</span><small>${esc(unlike(asQ(e), k).join('、') || '寸法は同じ')}</small></li>`).join('')}</ul><button class="txt" id="kinall" data-act="kinall" style="margin-top:8px">ほかも探す</button></section>` : '';
  };
  ACT.kinopen = t => { U.fq = asQ(entry(U.id)); U.fs = t.dataset.v; go('find'); }; ACT.kinall = () => { U.fq = asQ(entry(U.id)); U.fs = null; go('find'); };
  function pair(a, b) {
    const A = calc(a), B = calc(b), da = latest().find(d => d.item === a.id), db = latest().find(d => d.item === b.id), welds = e => e.spec.welds.filter(w => w.n).map(w => `${(C.HOW[w.how] || C.HOW.co2).name} φ${w.od}×${w.n}`).join('、') || 'なし', parts = e => e.spec.parts.map(p => `${p[0]}×${p[1]}`).join('、') || 'なし', secs = c => Math.round(C.times(c.rows, c.picks, c.def).full), ra = real(a), rb = real(b);
    const tr = (n, u, v, d = '', same = u === v) => `<tr class="${same ? '' : 'df'}"><td>${n}</td><td>${u}</td><td>${v}</td><td class="n">${same ? '' : d}</td></tr>`, nu = (n, u, v, un) => tr(n, `${esc(u.toLocaleString())}${un}`, `${esc(v.toLocaleString())}${un}`, `${pm(v - u)}${un}`), mo = (n, u, v) => u == null && v == null ? '' : tr(n, u == null ? '—' : yen(u), v == null ? '—' : yen(v), u != null && v != null ? `${sign(v - u)}円` : '', u != null && v != null && Math.abs(u - v) < 0.5);
    const g = [...GROUPS, ['freight', '運賃・梱包材']].map(([k, n]) => ({ n, d: B.now.groups[k] - A.now.groups[k] })).filter(q => Math.abs(q.d) >= 0.5).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)), top = Math.max(0.01, ...g.map(q => Math.abs(q.d)));
    return `<section class="pair" id="pair"><div class="phead" style="margin-bottom:12px"><h3 style="margin:0">2つを並べる</h3><span class="sp"></span><button class="btn" id="pair-x" data-act="pairx">閉じる</button></div>
      <div class="ph"><div><button class="code" id="pa-a" data-act="open" data-v="${esc(a.id)}">${esc(a.name)}</button>${pic(a, 'pd-a')}</div><div><button class="code" id="pa-b" data-act="open" data-v="${esc(b.id)}">${esc(b.name)}</button>${pic(b, 'pd-b')}</div></div>
      <div class="pcols"><div class="scroll"><table class="pr"><thead><tr><th></th><th>${esc(a.name)}</th><th>${esc(b.name)}</th><th class="n">違い</th></tr></thead><tbody>${tr('材質', esc(a.pipe.mat), esc(b.pipe.mat), '違う')}${nu('外径', a.pipe.od, b.pipe.od, 'mm')}${nu('肉厚', a.pipe.t, b.pipe.t, 'mm')}${nu('長さ', a.pipe.len, b.pipe.len, 'mm')}${nu('曲げ', a.spec.bends, b.spec.bends, '回')}${tr('溶接', esc(welds(a)), esc(welds(b)), '違う')}${tr('購入部品', esc(parts(a)), esc(parts(b)), '違う')}${tr('仕上げ', finish(a.spec), finish(b.spec), '違う')}${nu('1本の時間', secs(A), secs(B), '秒')}${mo('使う原価', A.now.total, B.now.total)}${mo('決まった単価', da && da.final, db && db.final)}${mo('実際の原価', ra, rb)}</tbody></table></div>
      <div><h3>原価の差　${sign(B.now.total - A.now.total)}円</h3>${g.length ? `<ul class="vs">${g.map(q => `<li><span>${q.n}</span><i class="${q.d > 0 ? 'up' : ''}" style="--w:${(Math.abs(q.d) / top * 50).toFixed(1)}%"></i><b>${sign(q.d)}円</b></li>`).join('')}</ul>` : '<p class="sub">差はありません。</p>'}</div></div></section>`;
  }
  VIEW.find = () => {
    const q = U.fq ||= asQ(entry(U.id) || entries()[0]), b = q.base && entry(q.base), l = near(q, U.fall ? 60 : 12), all = entries().length - (b ? 1 : 0), s = b && U.fs && U.fs !== q.base && entry(U.fs), F = (n, k, o) => field(n, 'fq-' + k, q[k], { set: 'fq', k, ph: '指定なし', ...o });
    main.innerHTML = `<div class="page"><div class="phead"><div><h2>似た図面</h2><p class="sub">前に作った品番から、近い順に出します。違う所と原価を見比べられます。</p></div></div>
      <div class="dform fq">${pickItem('この品番に似た物', 'fq-base', q.base || '', { set: 'fq', k: 'base', wide: 'w2' })}${F('材質', 'mat', { text: 1, list: 'fmats' })}${F('外径 mm', 'od', { min: 3, max: 200 })}${F('長さ mm', 'len', { min: 1, max: 9999 })}${F('曲げ回数', 'bends', { min: 0, max: 14, int: 1 })}<label class="f">溶接<select id="fq-how" data-set="fq" data-k="how"><option value="">指定なし</option>${[...new Set([...Object.keys(HOWS), ...(q.how ? [q.how] : [])])].map(k => `<option value="${k}" ${k === q.how ? 'selected' : ''}>${howName(k)}</option>`).join('')}</select></label><label class="f">塗装<select id="fq-painted" data-set="fq" data-k="painted"><option value="">指定なし</option><option value="1" ${q.painted === true ? 'selected' : ''}>あり</option><option value="0" ${q.painted === false ? 'selected' : ''}>なし</option></select></label><button class="btn" id="fq-x" data-act="fqclear">条件を消す</button></div>
      <datalist id="fmats">${[...new Set(entries().map(e => e.pipe.mat))].map(m => `<option value="${esc(m)}">`).join('')}</datalist>
      ${s ? pair(b, s) : ''}
      <div class="sec" style="margin-top:28px"><h3>近い順　<span class="sub" style="font-weight:400">${all.toLocaleString()}件のうち${l.length}件</span></h3>${l.length ? `<div class="scroll"><table class="ft"><thead><tr><th>図面</th><th>品番</th><th>違う所</th><th class="n">使う原価</th><th class="n">決まった単価</th><th class="n">実際の原価</th><th></th></tr></thead><tbody>${l.map(({ e }, i) => { const u = unlike(q, e), d = latest().find(k => k.item === e.id), r = real(e); return `<tr class="${s === e || (s && s.id === e.id) ? 'cur' : ''}"><td class="th">${pic(e, 'fd' + i)}</td><td><button class="code" id="fo${i}" data-act="open" data-v="${esc(e.id)}">${esc(e.name)}</button><br><small>${esc(e.pipe.mat)}　${dims(e.pipe)}　曲げ${esc(e.spec.bends)}回</small></td><td>${u.length ? esc(u.join('、')) : '<b>条件と同じ</b>'}</td><td class="n fig">${yen(calc(e).now.total)}</td><td class="n">${d ? yen(d.final) : ''}</td><td class="n">${r != null ? yen(r) : ''}</td><td><span class="btns">${b ? `<button class="btn" id="fp${i}" data-act="pairup" data-v="${esc(e.id)}">並べて見る</button>` : ''}<button class="btn" id="fm${i}" data-act="findmake" data-v="${esc(e.id)}">もとにして作る</button></span></td></tr>`; }).join('')}</tbody></table></div>${all > l.length && !U.fall ? '<button class="btn" id="fall" data-act="findall" style="margin-top:12px">もっと出す</button>' : ''}` : '<p class="sub">ほかの品番がまだありません。</p>'}</div></div>`;
  };
  SET.fq = (k, i, v) => {
    if (k === 'base') { if (!v) { U.typed = null; U.fq = { ...U.fq, base: null }; return; } const p = itemOf(v, 'fq-base'); if (p.err) return p.err; U.fq = asQ(entry(p.id)); U.fs = null; return; }
    U.fq = { ...U.fq, [k]: k === 'painted' ? (v === '' ? null : v === '1') : v === '' ? null : v };
  };
  ACT.fqclear = () => { U.fq = { base: null }; U.fs = null; U.typed = null; U.focus = 'fq-od'; }; ACT.findall = () => { U.fall = true; };
  ACT.pairup = t => { U.fs = t.dataset.v; setTimeout(() => { const p = $('#pair'); if (p) p.scrollIntoView({ block: 'start' }); }); }; ACT.pairx = () => { U.fs = null; };
  ACT.findmake = t => { const q = U.fq, b = q.base && entry(q.base), o = {}; const org = b && asQ(b); ['mat', 'od', 't', 'len', 'bends', 'painted'].forEach(k => { if (q[k] != null && q[k] !== '' && !(org && org[k] === q[k])) o[k] = q[k]; }); let id; S.change(w => { id = addItem(w, entry(t.dataset.v), { ...o, qty: null, blank: ['mat', 'od', 't', 'len', 'bends'].filter(k => o[k] == null) }); }); go('cost', id); toast(`新しい品番を作りました${Object.keys(o).length ? '。条件の寸法を入れてあります' : ''}`, true); };
  x.toFind = q => { U.fq = { base: null, ...q }; U.fs = null; go('find'); };
});
