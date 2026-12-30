(function (root) {
  'use strict';
  const nf = s => String(s ?? '').normalize('NFKC').trim(), canon = s => nf(s).toUpperCase().replace(/[^0-9A-Z\u3040-\u30ff\u4e00-\u9fff]/g, ''), firm = s => nf(s).replace(/株式会社|有限会社|合同会社|\(株\)|\(有\)|\s|　/g, '').toUpperCase();
  const FIELDS = [['no', '品番'], ['to', '客先'], ['mat', '材質'], ['od', '外径 mm', 6, 101.6], ['t', '肉厚 mm', .5, 12], ['len', '長さ mm', 20, 6000], ['size', '寸法・品名'], ['bends', '曲げ回数', 0, 14], ['painted', '塗装'], ['year', '年間本数', 1, 9999999], ['final', '決まった単価', 1, 9999999], ['date', '決まった日'], ['qty', 'その時の本数', 1, 9999999], ['ours', '当社の見積単価', 1, 9999999], ['their', '相手の希望単価', 1, 9999999]];
  const ATTR = ['no', 'to', 'mat', 'od', 't', 'len', 'size', 'bends', 'painted', 'year'], num = v => { if (typeof v === 'number') return v; const s = nf(v).replace(/[,¥円本\sφΦmm回]/gi, ''); return s !== '' && isFinite(s) ? +s : null; };
  const sizeOf = s => { const m = /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*[x×*]\s*(?:L\s*=?\s*)?(\d+(?:\.\d+)?))?/i.exec(' ' + nf(s).replace(/[φΦø]/g, ' ')); return m ? { od: +m[1], t: +m[2], ...(m[3] ? { len: +m[3] } : {}) } : {}; };
  const yes = v => { const s = nf(v); return !s ? null : /^(?:0|なし|無し?|不要|否|×|-|no|n)$/i.test(s) ? false : /^(?:1|あり|有り?|要|○|◯|〇|yes|y)$/i.test(s) || /塗/.test(s) ? true : null; },
    iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''; };
  const day = v => { const n = typeof v === 'number' ? v : NaN; if (n >= 32000 && n <= 73000) return new Date(Math.round((Math.floor(n) - 25569) * 864e5)).toISOString().slice(0, 10); if (n >= 19900101 && n <= 21001231) return iso(Math.floor(n / 1e4), Math.floor(n / 100) % 100, n % 100); const m = /^(?:(R|令和)\s*)?(\d{1,4})\s*[年.\/\-]\s*(\d{1,2})\s*[月.\/\-]\s*(\d{1,2})/i.exec(nf(v)); return m ? iso(+m[2] + (m[1] ? 2018 : m[2].length === 2 ? 2000 : 0), +m[3], +m[4]) : ''; };
  const newer = (a, b) => (b[0] || '').localeCompare(a[0] || '') || (a[1] || 0) - (b[1] || 0), price = m => m && m.p && m.p[0] || null;
  function plan(rows, map, now, nums) {
    const have = {}, byNo = new Map(), out = new Map(), bad = []; let odd = 0, oddAt = {}, joined = 0; Object.entries(now || {}).forEach(([k, m]) => { const c = canon(m.no); byNo.set(c, [...(byNo.get(c) || []), k]); }); Object.keys(map).forEach(f => { if (map[f] != null && map[f] !== '') have[f] = +map[f]; });
    const miss = (f, r) => { odd++; (oddAt[f] ||= []).push(line(r)); }, line = r => nums ? nums[r] : r + 1;
    rows.forEach((row, r) => {
      const at = f => have[f] == null ? '' : row[have[f]] ?? '', no = nf(at('no')); if (!no) { if (row.some(v => v !== '')) bad.push({ r: line(r), why: '品番が空です', row }); return; } if (/^(?:合計|小計|総計|計)$/.test(no)) return; const c = canon(no); if (!c || no.length > 60) { bad.push({ r: line(r), why: '品番として読めません', row }); return; }
      const v = { no }, to = nf(at('to')); if (to) v.to = to.slice(0, 60); const mat = nf(at('mat')); if (mat) v.mat = mat.slice(0, 30); const size = nf(at('size')); if (size) v.size = size.slice(0, 80);
      const S = size ? sizeOf(size) : {}, R = Object.fromEntries(FIELDS.filter(f => f.length > 2).map(([k, , lo, hi]) => { const raw = at(k); if (raw === '' || raw == null) { const g = S[k]; return [k, g != null && g >= lo && g <= hi ? g : null]; } const n = num(raw); if (n == null || n < lo || n > hi) { if (n !== 0) miss(k, r); return [k, null]; } return [k, n]; }));
      if (R.od != null && R.t != null && R.t * 2 >= R.od) { if (have.od != null || have.t != null) miss('t', r); R.od = R.t = null; if (S.len != null && have.len == null) R.len = null; }
      ['od', 't', 'len', 'bends', 'year'].forEach(k => { if (R[k] != null) v[k] = k === 'bends' || k === 'year' ? Math.round(R[k]) : R[k]; }); const pt = yes(at('painted')); if (pt != null) v.painted = pt;
      const d0 = at('date'), d = d0 === '' ? '' : day(d0); if (d0 !== '' && !d) miss('date', r); const p = R.final != null ? [d, R.qty != null ? Math.round(R.qty) : null, R.final, R.ours, R.their] : null;
      const f = firm(to), l = byNo.get(c) || [], q = o => firm((now[o] || {}).to); let key = l.find(k => q(k) === f) || (!f && l.length === 1 ? l[0] : f && l.find(k => !q(k))) || c + '|' + f; const o = out.get(key); if (o) joined++;
      const g = o || { key, v: {}, p: [], r }; Object.assign(g.v, v); if (p) { g.p = g.p.filter(x => !(x[0] === p[0] && x[1] === p[1])); g.p.push(p); } out.set(key, g);
    });
    const news = [], changed = []; let same = 0;
    out.forEach(({ key, v, p }) => { const a = now[key], b = { ...(a || {}), ...v }, ps = [...p, ...((a && a.p) || []).filter(x => !p.some(y => y[0] === x[0] && y[1] === x[1]))].sort(newer).slice(0, 6); if (ps.length) b.p = ps; if (a) b.no = a.no; const x = { key, a, b }; if (!a) news.push(x); else if (JSON.stringify(ATTR.map(k => a[k] ?? null)) !== JSON.stringify(ATTR.map(k => b[k] ?? null)) || JSON.stringify(a.p || []) !== JSON.stringify(b.p || [])) changed.push(x); else same++; });
    return { news, changed, same, bad, odd, oddAt, joined };
  }
  root.Bulk = { FIELDS, ATTR, canon, firm, sizeOf, day, plan, price };
  if (typeof module !== 'undefined') module.exports = root.Bulk;
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof window !== 'undefined') (window.Mods ||= []).push(x => {
  'use strict';
  const { $, main, S, U, D, esc, yen, jdate, go, refresh, draw, post, toast, untoast, csv, pickFile, VIEW, ACT, SET, PICK, HOOK, STAY } = x, B = window.Bulk, NAME = Object.fromEntries(B.FIELDS.map(f => [f[0], f[1]]));
  const all = () => S.work.master || {}, text = m => [m.mat, m.od != null ? `φ${m.od}${m.t != null ? '×' + m.t : ''}${m.len != null ? '×' + m.len : ''}` : m.len != null ? `長さ${m.len}` : '', m.bends ? `曲げ${m.bends}回` : '', m.painted ? '塗装あり' : ''].filter(Boolean).join('　') || m.size || '';
  const priceText = p => p ? `${yen(p[2])}<small>　${esc([p[0] ? jdate(p[0]) : '', p[1] ? p[1].toLocaleString() + '本' : ''].filter(Boolean).join('・'))}</small>` : '';
  let idx = null, of = null; const find = (no, to) => { const w = S.work.master; if (of !== w || idx.n !== Object.keys(w || {}).length) { idx = new Map(); idx.n = 0; Object.values(w || {}).forEach(m => { const c = B.canon(m.no); idx.set(c, [...(idx.get(c) || []), m]); idx.n++; }); of = w; } const c = B.canon(no); if (c.length < 4) return null; const l = idx.get(c) || []; return (to && l.find(m => B.firm(m.to) === B.firm(to))) || (l.length === 1 || !to ? l[0] : l.find(m => !m.to)) || null; };
  const last = (no, to) => { const m = find(no, to), p = B.price(m); return p && { m, date: p[0], qty: p[1], final: p[2] }; };
  const word = s => (s || '').normalize('NFKC').toLowerCase().trim(), hit = (m, q) => !q || word([m.no, m.to, m.mat, m.size, text(m)].join(' ')).includes(q);
  const MAX = 20;
  function table(q) {
    const l = Object.entries(all()).filter(([, m]) => hit(m, q));
    return `<div class="scroll"><table><thead><tr><th>品番</th><th>客先</th><th>寸法</th><th class="n">前に決まった単価</th><th></th></tr></thead><tbody>${l.slice(0, MAX).map(([k, m]) => `<tr><td><b class="fig">${esc(m.no)}</b></td><td>${esc(m.to || '')}</td><td><small>${esc(text(m))}</small></td><td class="n">${priceText(B.price(m))}</td><td class="n"><button class="txt" data-act="mstart" data-v="${esc(k)}">見積もりを始める</button><button class="x" data-act="mdel" data-v="${esc(k)}" style="margin-left:14px">消す</button></td></tr>`).join('') || '<tr><td colspan="5"><small>見つかりません</small></td></tr>'}</tbody></table></div>${l.length > MAX ? `<p class="sub" style="margin-top:8px">${l.length.toLocaleString()}件のうち${MAX}件を出しています。探して絞り込んでください。</p>` : ''}`;
  }
  HOOK.master = () => {
    const n = Object.keys(all()).length, b = `<button class="btn ${n ? '' : 'main'}" id="mpick" data-act="mpick">まとめて登録する</button>`;
    return `<section id="master"><div class="phead"><div><h2>登録した品番</h2><p class="sub">${n ? `${n.toLocaleString()}件。見積もりを始めると、寸法が入ります。` : '販売管理などから書き出した表（CSV・Excel）を読んで、品番・客先・寸法・前の値段をまとめて登録できます。'}</p></div><span class="sp"></span>${n ? `<input id="mfind" type="search" style="width:250px" placeholder="品番・客先・寸法で探す" aria-label="登録した品番を探す" autocomplete="off" value="${esc(U.mf || '')}">` : ''}${b}</div>${n ? `<div id="mlist">${table(word(U.mf))}</div>` : `<button class="txt" id="msample" data-act="msample">表の見本を書き出す</button>`}</section>`;
  };
  document.addEventListener('input', e => { if (e.target.id === 'mfind' && !e.isComposing) { U.mf = e.target.value; $('#mlist').innerHTML = table(word(U.mf)); } });
  HOOK.mseek = q => Object.entries(all()).filter(([, m]) => hit(m, q)).map(([k, m]) => ({ v: 'master/' + k, name: m.no, sub: [m.to, text(m)].filter(Boolean).join('　'), side: B.price(m) ? yen(B.price(m)[2]) : '' }));
  x.master = { find, last, text, priceText };
  ACT.mpick = () => pickFile('bulk', '.csv,.xlsx,.txt'); ACT.msample = () => { csv('品番の一覧の見本', [['品番', '客先', '材質', '外径', '肉厚', '長さ', '曲げ回数', '塗装', '年間本数', '単価', '決定日', '数量'], ['見本-0001', '株式会社見本油圧', 'STKM13A', 15, 2, 1200, 2, 'あり', 5000, 1800, '2026/10/1', 300]]); return STAY; };
  ACT.mdel = t => { const m = all()[t.dataset.v]; S.change(w => { delete w.master[t.dataset.v]; }, '登録した品番を消す'); toast(`${m.no}を消しました`, true); };
  const start = m => { ACT.new(); Object.assign(U.newq, { name: m.no, mat: m.mat || '' }, ...['od', 't', 'len', 'bends', 'painted'].filter(k => m[k] != null).map(k => ({ [k]: m[k] })), m.year ? { qty: m.year } : {}); x.drawNew(); const f = ['mat', 'od', 't', 'len', 'bends'].find(k => U.newq[k] == null || U.newq[k] === ''); (f ? $('#n-' + f) : $('#n-go0') || $('#n-name')).focus(); };
  ACT.mstart = t => { start(all()[t.dataset.v]); return STAY; };
  PICK.bulk = async ([f]) => {
    if (f.size > 40e6) return toast('ファイルは40MBまでです'); toast('表を読んでいます', false, 120000);
    try { const j = await post('/api/table', f, f.name); U.bulk = { ...j, file: f.name, off: new Set(), tab: null }; remake(); untoast(); go('bulk'); } catch (e) { toast(e.message, false, 7000); }
  };
  function remake() { const b = U.bulk; b.res = b.map.no == null ? null : B.plan(b.rows, b.map, all(), b.nums); b.off = new Set(); b.tab = null; }
  const cell = (r, c) => { const v = r[c]; return v === '' || v == null ? '' : typeof v === 'number' ? v.toLocaleString('ja-JP', { maximumFractionDigits: 3 }) : v; };
  const val = (k, v) => v == null || v === '' ? '空' : k === 'painted' ? (v ? 'あり' : 'なし') : typeof v === 'number' ? v.toLocaleString() : v;
  x.LEAVE.bulk = () => { U.bulk = null; };
  VIEW.bulk = () => {
    const b = U.bulk; if (!b) { main.innerHTML = '<div class="page"><div class="blank"><p>登録する表を選んでください。</p><button class="btn main" id="mpick" data-act="mpick">表を選ぶ</button></div></div>'; return; }
    const used = Object.values(b.map), first = c => { const r = b.rows.find(r => r[c] !== '' && r[c] != null); return r ? String(cell(r, c)).slice(0, 24) : ''; }, r = b.res;
    const pick = ([k, n]) => `<label class="f">${n}<select id="bm-${k}" data-set="bmap" data-k="${k}"><option value="">使わない</option>${b.head.map((h, c) => `<option value="${c}" ${b.map[k] === c ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select><em>${b.map[k] != null ? `例　${esc(first(b.map[k])) || '（空）'}` : '&nbsp;'}</em></label>`;
    const rest = b.head.filter((_, c) => !used.includes(c)), top = `<div class="phead"><div><h2>品番をまとめて登録する</h2><p class="sub">${esc(b.file)}　${b.rows.length.toLocaleString()}行${b.more ? `　<span class="dot">2万行を超えた ${b.more.toLocaleString()}行は読んでいません</span>` : ''}</p></div><span class="sp"></span><button class="btn" id="bk-no" data-act="bulkno">やめる</button></div>`;
    const cols = `<section><h3>どの列を使うか</h3><p class="sub" style="margin-bottom:10px">見出しの言葉から選んであります。違っていれば選び直してください。${rest.length ? `<br>使っていない列　${esc(rest.slice(0, 12).join('、'))}${rest.length > 12 ? ` ほか${rest.length - 12}列` : ''}` : ''}</p><div class="form bmap">${B.FIELDS.map(pick).join('')}</div></section>`;
    if (!r) { main.innerHTML = `<div class="page bulk">${top}${cols}<p class="warn">品番の列を選んでください。</p></div>`; return; }
    const T = [['changed', '変わる', r.changed.length], ['news', '新しい', r.news.length], ['bad', '登録できない', r.bad.length]], tab = b.tab && T.find(q => q[0] === b.tab)[2] ? b.tab : (T.find(q => q[2]) || T[1])[0], n = r.news.length + r.changed.length - b.off.size, MX = 100;
    const diff = q => [...B.ATTR.filter(k => (q.a[k] ?? null) !== (q.b[k] ?? null)).map(k => `${NAME[k].replace(/ .*/, '')}　${esc(val(k, q.a[k]))} → ${esc(val(k, q.b[k]))}`), ...(JSON.stringify(q.a.p || []) !== JSON.stringify(q.b.p || []) ? [`単価　${B.price(q.a) ? yen(B.price(q.a)[2]) : '空'} → ${priceText(B.price(q.b))}`] : [])].join('<br>');
    const list = tab === 'changed' ? `<table><thead><tr><th>品番</th><th>客先</th><th>変わる所</th></tr></thead><tbody>${r.changed.slice(0, MX).map(q => `<tr><td><label class="ck"><input type="checkbox" id="bo-${esc(q.key)}" data-set="boff" data-k="${esc(q.key)}" ${b.off.has(q.key) ? '' : 'checked'}><b class="fig">${esc(q.b.no)}</b></label></td><td>${esc(q.b.to || '')}</td><td>${diff(q)}</td></tr>`).join('')}</tbody></table>`
      : tab === 'news' ? `<table><thead><tr><th>品番</th><th>客先</th><th>寸法</th><th class="n">前に決まった単価</th></tr></thead><tbody>${r.news.slice(0, MX).map(q => `<tr><td><b class="fig">${esc(q.b.no)}</b></td><td>${esc(q.b.to || '')}</td><td><small>${esc(text(q.b))}</small></td><td class="n">${priceText(B.price(q.b))}</td></tr>`).join('')}</tbody></table>`
        : `<table><thead><tr><th>行</th><th>わけ</th><th>中身</th></tr></thead><tbody>${r.bad.slice(0, MX).map(q => `<tr><td>${q.r}行目</td><td>${esc(q.why)}</td><td><small>${esc(q.row.filter(v => v !== '').slice(0, 6).join('　'))}</small></td></tr>`).join('')}</tbody></table>`, len = T.find(q => q[0] === tab)[2];
    const odd = Object.entries(r.oddAt).map(([k, l]) => `${NAME[k]} ${l.length.toLocaleString()}か所（${l.slice(0, 3).join('・')}行目${l.length > 3 ? 'など' : ''}）`);
    main.innerHTML = `<div class="page bulk">${top}${cols}<section><h3>登録する内容</h3>
      <p>新しい ${r.news.length.toLocaleString()}件　変わる ${r.changed.length.toLocaleString()}件　同じ ${r.same.toLocaleString()}件${r.joined ? `　同じ品番の${r.joined.toLocaleString()}行は1件にまとめました` : ''}</p>${odd.length ? `<p class="dot">読めない値があります。その欄は空のままにします　${esc(odd.join('、'))}</p>` : ''}<p class="sub">表の空の欄では、今の内容を消しません。${b.map.final != null ? '単価は、品番ごとに新しい6件まで残します。' : ''}</p>
      <div class="ptools" style="margin-top:12px"><div class="seg">${T.map(([k, t, c]) => `<button id="bt-${k}" data-act="btab" data-v="${k}" aria-pressed="${k === tab}" ${c ? '' : 'disabled'}>${t} ${c.toLocaleString()}</button>`).join('')}</div>${tab === 'changed' ? `<button class="txt" id="boffall" data-act="boffall">${b.off.size ? 'すべて登録する' : '変わる分は登録しない'}</button>` : ''}</div>
      ${len ? `<div class="scroll">${list}</div>${len > MX ? `<p class="sub" style="margin-top:8px">${len.toLocaleString()}件のうち${MX}件を出しています。</p>` : ''}` : ''}
      <p class="btns" style="margin-top:20px">${n > 0 ? `<button class="btn main" id="bk-go" data-act="bulkgo">${n.toLocaleString()}件を登録する</button>` : '<span class="sub">登録するものはありません。</span>'}</p></section></div>`;
  };
  SET.bmap = (k, i, v) => { const b = U.bulk; if (v === '') delete b.map[k]; else { const c = +v; Object.keys(b.map).forEach(q => { if (b.map[q] === c) delete b.map[q]; }); b.map[k] = c; } remake(); };
  SET.boff = (k, i, v) => { U.bulk.off[v ? 'delete' : 'add'](k); }; ACT.btab = t => { U.bulk.tab = t.dataset.v; }; ACT.boffall = () => { const b = U.bulk; b.off = b.off.size ? new Set() : new Set(b.res.changed.map(q => q.key)); };
  ACT.bulkno = () => { U.bulk = null; go('list'); return STAY; };
  ACT.bulkgo = () => {
    const b = U.bulk, l = B.plan(b.rows, b.map, all(), b.nums), put = [...l.news, ...l.changed].filter(q => !b.off.has(q.key)); U.bulk = null;
    S.change(w => { w.master ||= {}; put.forEach(q => { w.master[q.key] = q.b; }); }, `品番 ${put.length.toLocaleString()}件をまとめて登録`); go('list'); const s = $('#master'); if (s) s.scrollIntoView(); toast(`${put.length.toLocaleString()}件を登録しました`, true); return STAY;
  };
});
