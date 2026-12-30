(window.Mods ||= []).push(x => {
  'use strict';
  const { $, main, C, S, U, D, esc, jp, yen, pct, dims, entries, entry, calc, latest, inp, field, urls, openView, addItem, draft, asEntry, readOf, addLine, newQuote, go, refresh, draw, nav, pickFile, post, toast, today, jdate, VIEW, ACT, SET, PICK, HOOK, STAY } = x;
  const IMG = '.pdf,.png,.jpg,.jpeg,.heic,.tif,.tiff,application/pdf,image/*', KIND = { mail: 'メール', fax: 'FAX', scan: 'スキャン', hand: '手で置いた図面' };
  const DRAWN = Heir.DRAWN, KEYS = DRAWN.map(k => [k, { name: '品番', mat: '材質', od: '外径', t: '肉厚', len: '長さ', bends: '曲げ回数' }[k]]), RANGE = { od: [6, 101.6], t: [0.5, 12], len: [20, 6000], bends: [0, 14] };
  const A = { rev: 0, items: [], busy: 0, mail: {}, folder: {}, off: false, sending: null };
  const canon = s => String(s || '').normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, ''), md = d => { const m = /^\d{4}-(\d\d)-(\d\d)/.exec(d || ''); return m ? `${+m[1]}/${+m[2]}` : ''; }, hm = t => (t || '').slice(11, 16).replace(/^0/, '');
  const at = t => t ? (t.slice(0, 10) === today() ? hm(t) : `${md(t)} ${hm(t)}`) : '', now = () => performance.now();
  const daysTo = d => Math.round((new Date(d + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
  const order = (due, ask) => due ? (daysTo(due) <= 2 ? '0' : '2') + due : ask ? '1' : '3';
  function sort(fields) {
    const v = {}, chk = []; KEYS.forEach(([k]) => { const f = fields[k], r = RANGE[k], ok = f && (!r || (f.v >= r[0] && f.v <= r[1])); v[k] = ok ? f.v : null; if (!ok || !f.sure) chk.push(k); });
    const ps = fields.parts; v.R = fields.R ? fields.R.v : null; v.painted = fields.painted && fields.painted.sure ? fields.painted.v : null; v.parts = ps && ps.v.length ? ps.v : null;
    return { v, chk, ask: [...(v.parts && !ps.sure ? ['parts'] : []), ...(fields.R && !fields.R.sure ? ['R'] : [])], miss: (ps && ps.miss) || [] };
  }
  x.sortRead = sort;
  const all = () => [...A.items, ...S.work.reads.map(r => ({ id: r.id, g: r.id, t: '', kind: 'hand', file: r.draw.name, draw: r.draw, ok: true, fields: {}, old: r }))];
  const get = id => all().find(a => a.id === id), who = a => a.addr || (a.tel ? 'tel:' + a.tel.replace(/\D/g, '') : '');
  function state(a) {
    const s = S.work.arr[a.id] || {}, { v, chk, ask = [], miss = [] } = a.old ? { v: a.old.v, chk: a.old.chk } : sort(a.fields || {}), known = S.work.senders[who(a)];
    const base = { ...v, company: known || a.company || '', qty: a.qty ?? null, year: a.year ?? null, due: a.due || '' }, c = [...chk];
    if (base.qty && !a.qs) c.push('qty'); if (base.year) c.push('year'); if (!a.due || a.dsure === false) c.push('due');
    const co = (s.v && 'company' in s.v ? s.v.company : base.company) || '', c0 = s.chk || c, c1 = co && co !== known && s.cok !== co && !c0.includes('company') ? [...c0, 'company'] : c0;
    return { ...s, v: { ...base, ...s.v }, chk: c1, ask, miss, quote: s.quote ?? a.kind !== 'hand', base: [s.base, a.old && a.old.base].find(b => b && entry(b)) };
  }
  const blank = v => v == null || v === '', FREE = ['company', 'due'], SOFT = Heir.SOFT;
  const drop = (s, l) => l.includes('year') && heirOf(s).how === 'use' ? l.filter(k => k !== 'year') : l;
  const left = s => drop(s, Heir.mark(s.quote, s.chk, s.v));
  const readV = v => Object.fromEntries(KEYS.concat([['R'], ['painted'], ['parts']]).map(([k]) => [k, v[k]]).filter(q => q[1] != null));
  const same = (a, b) => canon(a[0]) === canon(b[0]), carry = (e, parts, miss) => parts && [...parts, ...e.spec.parts.filter(q => miss.some(m => same(m, q)) && !parts.some(r => same(r, q)))];
  function heirOf(s) {
    const v = s.v, miss = s.miss || [], p = before(v), ch = p ? changes(p, { ...v, parts: carry(p, v.parts, miss) }, miss) : [], how = p ? s.how || (ch.length ? 'new' : 'use') : 'new'; if (how === 'use') return { p, ch, how, list: [], left: [], fix: {}, parts: p.spec.parts };
    const b = entry(p ? p.id : s.base || near(v)), h = s.h && s.h.b === b.id ? s.h : { v: {}, ok: [] }, read = { ...readV(v), ...(v.parts ? { parts: carry(b, v.parts, miss) } : {}) }, d = draft(b, { ...read, fix: h.v }), e = { ...asEntry(d.item), picks: d.picks }, H = x.heir.H;
    const ks = H.ask(H.keys(C, x.heir.T(), e), readOf({ ...v, ask: s.ask }), p && { changed: ch.map(c => c.k), todo: [...x.heir.todo(p), ...(d.lost.includes('leak') ? ['test'] : [])] });
    return { p, ch, how, b, e, read, list: x.heir.list(e).filter(r => ks.includes(r.k)), left: ks.filter(k => !h.ok.includes(k)), fix: h.v, ok: h.ok, parts: d.item.spec.parts };
  }
  const heirEdit = (w, a, fn) => { const o = heirOf(state(a)); if (!o.b) return; edit(w, a, s => { s.h = { b: o.b.id, v: { ...o.fix }, ok: [...o.ok] }; fn(s.h); }); };
  function nextOf(s, from) { const o = heirOf(s), all = [...KEYS.map(k => 'af-' + k[0]), ...o.list.map(r => 'hr-' + r.k), 'af-company', 'af-qty', 'af-year', 'af-due'], on = [...left(s).map(k => 'af-' + k), ...o.left.map(k => 'hr-' + k)], rest = all.filter(k => on.includes(k)); return rest.find(k => all.indexOf(k) > all.indexOf(from)) || rest[0] || 'a-ok'; }
  const heirN = s => { const o = heirOf(s); return o.how === 'use' ? (s.quote ? x.heir.todo(o.p).length : 0) : o.left.length; }, countOf = a => { const s = state(a); return left(s).length + heirN(s); };
  const countAll = g => { const l = g.filter(a => !a.err).map(state); return l.reduce((n, s) => n + left(s).filter(k => !FREE.includes(k)).length + heirN(s), 0) + FREE.filter(k => l.some(s => left(s).includes(k))).length; };
  const missing = s => left(s).filter(k => blank(s.v[k]) && !SOFT.includes(k));
  const need = s => drop(s, Heir.stop(s.quote, s.chk, s.v)), ORDER = [...DRAWN, ...Heir.MAIL];
  const say = l => l.map(k => NAME[k]).join('・'), whyNot = (nd, mis) => { const c = nd.filter(k => !mis.includes(k)); return `${mis.length ? `${say(mis)}を入れ${c.length ? 'て、' : 'ると押せます'}` : ''}${c.length ? `${say(c)}を確かめると押せます` : ''}`; };
  const asks = s => s.quote && s.chk.includes('due');
  function edit(w, a, fn) { const c = state(a), s = w.arr[a.id] ||= {}; s.v = { ...c.v }; s.chk = [...c.chk]; fn(s); }
  const waiting = () => all().filter(a => !(S.work.arr[a.id] || {}).done);
  function before(v) { const c = canon(v.name); if (c.length < 4) return null; const l = entries().filter(e => canon((e.custom && e.custom.no) || e.name) === c); return l[l.length - 1] || null; }
  function known(v, p) {
    const m = blank(v.name) ? null : x.master.find(v.name, v.company); if (!m) return ''; const pr = m.p && m.p[0], d = [['mat', '材質'], ['od', '外径'], ['t', '肉厚'], ['len', '長さ'], ['bends', '曲げ']].filter(([k]) => m[k] != null && !blank(v[k]) && String(m[k]) !== String(v[k]));
    return `<section style="margin-top:20px" id="known"><h3>登録した品番にあります</h3><p>${[m.to ? esc(m.to) : '', pr ? `前に決まった単価 ${x.master.priceText(pr)}` : ''].filter(Boolean).join('　') || esc(x.master.text(m))}</p>${d.length ? `<p class="dot">登録と違う所　${d.map(([k, t]) => `${t} ${esc(m[k])} → ${esc(v[k])}`).join('、')}</p>` : ''}</section>`;
  }
  const FLAT = s => canon(s);
  const partKey = l => l.map(p => `${canon(p[0])}×${p[1]}`).sort().join('、'), partText = l => l.length ? l.map(p => `${p[0]}×${p[1]}`).join('、') : 'なし';
  function changes(e, v, miss = []) {
    const l = sizes(e, v), s = e.spec, lack = miss.filter(m => !s.parts.some(q => same(m, q)));
    if (v.R != null && s.R != null && Math.abs(v.R - s.R) > .001) l.push({ k: 'R', t: '曲げR', from: s.R, to: v.R });
    if (v.painted != null && !!v.painted !== !!s.painted) l.push({ k: 'painted', t: '塗装', from: s.painted ? 'あり' : 'なし', to: v.painted ? 'あり' : 'なし' });
    if ((v.parts && partKey(v.parts) !== partKey(s.parts)) || lack.length) l.push({ k: 'parts', t: '部品', from: partText(s.parts), to: [partText(v.parts || s.parts), ...(lack.length ? [`表にない ${lack.map(m => m[0]).join('・')}`] : [])].join('＋') });
    return l;
  }
  function sizes(e, v) { const o = { mat: e.pipe.mat, od: e.pipe.od, t: e.pipe.t, len: e.pipe.len, bends: e.spec.bends }; return KEYS.slice(1).filter(([k]) => !blank(v[k]) && (k === 'mat' ? FLAT(o[k]) !== FLAT(v[k]) : Math.abs(o[k] - v[k]) > .001)).map(([k, t]) => ({ k, t, from: o[k], to: v[k] })); }
  const near = v => { const l = x.kin({ od: v.od || 0, len: v.len || 0, bends: v.bends || 0, mat: v.mat }); return l[0].it.code; };
  const long = s => [...String(s)].reduce((n, c) => n + (/[0-9]/.test(c) ? 1 : /[-. ]/.test(c) ? 0.6 : c.charCodeAt(0) < 128 ? 1.4 : 1.7), 0) > 9;
  const NAME = Object.fromEntries([...KEYS, ['company', '客先'], ['qty', '本数'], ['year', '年間本数'], ['due', '回答期限']]);
  function got(j) { const same = j.rev === A.rev && !j.items; Object.assign(A, j, { ready: true }); if (!same) paint(); else strip(); }
  async function poll() {
    try { const r = await fetch('/api/inbox?rev=' + A.rev); if (!r.ok) throw 0; A.off = false; got(await r.json()); } catch { if (!A.off) { A.off = true; strip(); } }
    clearTimeout(A.timer); A.timer = setTimeout(poll, A.busy ? 1200 : document.hidden ? 30000 : 8000);
  }
  const SAW = /^見ていた図面は/, lasts = (m, ms) => Math.max(ms, m.length * 120);
  const tell = (m, ms) => { toast(m, false, lasts(m, ms)); if (document.hidden) U.told = [...(U.told || []).filter(q => q !== m && !(SAW.test(q) && SAW.test(m))), m]; };
  const typing = () => { const t = document.activeElement; return t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && t.type !== 'checkbox'; };
  function paint() {
    nav(); if (U.view === 'list' && !typing()) return refresh(draw); if (U.view !== 'arrive' || $('dialog[open]')) return;
    if ($('#alist') && typing()) { $('#alist').innerHTML = sideHtml(); strip(); } else if (!U.aset) refresh(draw); else strip();
  }
  const fails = () => A.off ? ['サーバーにつながりません'] : [['メール', A.mail], ['FAX・スキャン', A.folder]].filter(([, s]) => s && s.on && s.err).map(([n, s]) => `${n}の受け取りが止まっています。${s.err}`);
  HOOK.fail = () => fails().length; const failHtml = () => fails().map(m => `<p class="stop">${esc(m)}</p>`).join('');
  function strip() { const r = $('#recv'), f = $('#rfail'), h = $('#hrecv'), n = fails().join(); if (r) r.innerHTML = stripHtml(); if (f) f.innerHTML = failHtml(); if (h) h.innerHTML = recvHtml(); if (n !== (A.nf || '')) { A.nf = n; nav(); } }
  HOOK.count = () => waiting().length;
  const line = (name, s, on, what) => !on ? '' : `<span class="${s.err ? 'dot' : ''}">${name}　${s.err ? esc(s.err) : s.at ? `${hm(s.at)}に確認` : '確かめています'}${what && !s.err ? `　<small>${esc(what)}</small>` : ''}</span>`;
  const short = p => (p || '').split('/').filter(Boolean).pop() || '';
  function stripHtml() {
    const on = A.mail.on || A.folder.on;
    return `${A.off ? '<span class="dot">サーバーにつながりません。起動しているか確かめてください</span>' : on ? line('メール', A.mail, A.mail.on, A.mail.user) + line('FAX・スキャン', A.folder, A.folder.on, short(A.folder.path)) : '<span>メールとFAXの受け取りは、まだ始めていません</span>'}${A.cut ? `<span class="dot">一覧に入りきらない物が、ほかに${A.cut}件あります。片付けると出ます</span>` : ''}${A.busy || A.sending ? `<b>図面を読んでいます${A.sending ? ` ${A.sending.i}／${A.sending.n}` : ''}</b>` : ''}<span class="btns"><button class="btn" id="a-pick" data-act="apick" ${A.sending ? 'disabled' : ''}>図面を選ぶ</button>${on ? '<button class="btn" id="a-check" data-act="acheck">今すぐ確かめる</button>' : ''}<button class="btn" id="a-set" data-act="aset">受け取り方</button></span>`;
  }
  const title = a => { const s = state(a); return s.v.name || a.file || '品番なし'; };
  const sender = a => state(a).v.company || a.from || a.tel || KIND[a.kind];
  function groups(done) {
    const m = new Map(); all().filter(a => !!(S.work.arr[a.id] || {}).done === done).forEach(a => { const k = a.g || a.id; if (!m.has(k)) m.set(k, []); m.get(k).push(a); });
    const l = [...m.values()]; l.forEach(g => g.sort((p, q) => (p.n || 0) - (q.n || 0))); if (!done) { const k = new Map(l.map(g => { const s = state(g[0]); return [g, order(s.v.due, asks(s))]; })); l.sort((p, q) => k.get(p) < k.get(q) ? -1 : k.get(p) > k.get(q) ? 1 : (p[0].t < q[0].t ? 1 : -1)); } return l;
  }
  function sideHtml() {
    const done = !!U.adone, gs = groups(done), n = waiting().length;
    const row = a => { const s = state(a), k = a.err || done ? 0 : countOf(a), st = S.work.arr[a.id] || {}; return `<li><button id="a-${esc(a.id)}" data-act="aopen" data-v="${esc(a.id)}" ${a.id === U.arr ? 'aria-current="true"' : ''}><b>${esc(title(a))}</b><span>${done ? (st.done === 'made' ? '済み' : '外した') : ''}</span><small>${a.rest ? `<span class="dot">読んでいない${a.rest}ページ</span>` : a.note ? `<span class="dot">途中まで読みました</span>` : a.err ? `<span class="dot">開けません</span>` : done ? esc(a.file) : a.ok === false ? '<span class="dot">図面ではなさそうです</span>' : k ? `<span class="dot">確かめる所 ${k}</span>` : 'すべて確かめました'}</small></button></li>`; };
    return `<div class="seg"><button id="as-0" data-act="adone" data-v="" aria-pressed="${!done}">まだ ${n}</button><button id="as-1" data-act="adone" data-v="1" aria-pressed="${done}">済み ${all().length - n}</button></div>
      ${gs.slice(0, 200).map(g => { const a = g[0], s = state(a), due = s.v.due, ask = !done && asks(s), d = due && !done ? daysTo(due) : null; return `<div class="ag"><p><b>${esc(sender(a))}</b><span>${at(a.t)}</span></p>${d != null ? `<p class="${d <= 2 || ask ? 'dot' : ''}">回答 ${md(due)}まで${d < 0 ? '（過ぎています）' : ask ? '（未確認）' : d === 0 ? '（今日）' : ''}</p>` : ask ? '<p class="dot">期限を確かめる</p>' : ''}<ul>${g.map(row).join('')}</ul></div>`; }).join('') || `<p>${done ? 'まだありません。' : '新しい図面はありません。'}</p>`}${gs.length > 200 ? `<p class="dot">ほかに${gs.length - 200}件の便があります。${done ? '' : '上から片付けると、続きが出ます。'}</p>` : ''}`;
  }
  const cropW = () => (typeof innerWidth === 'number' && innerWidth <= 1340 ? 170 : 188);
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => { if (U.view === 'arrive' && U.cw && U.cw !== cropW() && !typing()) refresh(draw); });
  function crop(a, k) {
    const f = a.fields && a.fields[k]; if (!f || !f.box || !a.size) return `<span class="crop none">${a.old ? '' : f && k === 'name' ? 'ファイル名から' : '図面で見つかりません'}</span>`;
    const [W, H] = a.size[f.page || 0], [bx, by, bw, bh] = f.box, cw = U.cw = cropW(), s = Math.min(24 / (bh * H), (cw - 14) / (bw * W)), u = urls(a.draw)[f.page || 0];
    return `<button type="button" class="crop" tabindex="-1" data-act="alook" data-k="${k}" title="図面の場所を見る" aria-label="${NAME[k]}の場所を図面で見る" style="background-image:url('${esc(u)}');background-size:${(W * s).toFixed(1)}px ${(H * s).toFixed(1)}px;background-position:${(-(bx * W * s) + (cw - bw * W * s) / 2).toFixed(1)}px ${(-(by * H * s) + (34 - bh * H * s) / 2).toFixed(1)}px"></button>`;
  }
  function vArrive() {
    if (U.aset) { U.away = true; return vSet(); }
    const un = groups(!!U.adone).flat(), was = U.arr; if (!get(U.arr) || !un.some(a => a.id === U.arr)) U.arr = un.length ? un[0].id : null;
    const seen = U.aseen || {}, away = !!U.away; U.away = false;
    if (was && U.arr !== was && seen.id === was && seen.done === !!U.adone) { U.focus = null; U.nofocus = true; if (U.sync || away) { const msg = `見ていた図面は、${U.sync ? `ほかの画面で${U.adone ? '「まだ」に戻されました' : '済みになりました'}` : U.adone ? '「まだ」に戻っています' : '済みになっています'}${U.arr ? '。別の図面を開いています' : ''}`; tell(msg, 7000); } }
    if (U.quiet) { U.quiet = false; U.focus = null; U.nofocus = true; }
    if (seen.id !== U.arr || seen.done !== !!U.adone || away) U.at = now();
    U.aseen = { id: U.arr, done: !!U.adone }; U.back = null;
    const a = get(U.arr), aside = () => `<aside class="side"><div id="rfail" role="status">${failHtml()}</div><div id="alist">${sideHtml()}</div><div id="recv">${stripHtml()}</div></aside>`;
    if (!a) {
      const on = A.mail.on || A.folder.on, any = all().length;
      main.innerHTML = `<div class="work" data-drop="reads">${aside()}<div class="body"><div class="empty"><h2>${any && !U.adone ? '届いた図面は、すべて終わりました' : '届いた図面が、ここに並びます'}</h2><ul class="ways"><li><b>メールで届く</b><p>${A.mail.on ? `${esc(A.mail.user)} を見張っています` : '添付の図面を自動で読みます'}</p>${A.mail.on ? '' : '<button class="btn main" data-act="aset" id="ae-m">メールをつなぐ</button>'}</li><li><b>FAX・スキャンで届く</b><p>${A.folder.on ? `「${esc(short(A.folder.path))}」を見張っています` : '複合機の保存先を自動で読みます'}</p>${A.folder.on ? '' : '<button class="btn main" data-act="aset" id="ae-f">フォルダを選ぶ</button>'}</li><li><b>手元にある</b><p>PDF・写真をこの画面に置きます</p><button class="btn" data-act="apick" id="ae-p">図面を選ぶ</button></li></ul></div></div></div>`; return;
    }
    const s = state(a), v = s.v, st = S.work.arr[a.id] || {}, L = left(s), mis = missing(s), nd = need(s), sub = [KIND[a.kind], a.subject, a.from && a.kind === 'mail' ? a.from : a.tel, at(a.t)].filter(Boolean).map(esc).join('　');
    const other = all().find(q => q !== a && a.sha && q.sha === a.sha && q.draw && a.draw && q.draw.pages[0] === a.draw.pages[0]);
    const body = a.body ? `<details class="mbody" open><summary>メールの本文</summary><div>${esc(a.body)}</div></details>` : '';
    let money = '';
    const top = (acts, h) => `<div class="bar"><div class="t"><h2>${esc(h || title(a))}</h2><p class="sub">${sub}</p></div>${!st.done && !a.err ? `<dl class="sums">${money}${s.quote && (v.due || asks(s)) ? `<div class="now"><dt>回答期限</dt><dd class="${asks(s) || daysTo(v.due) <= 2 ? 'dot' : ''}">${v.due ? md(v.due) : '<i>まだ分かりません</i>'}</dd></div>` : ''}</dl>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
    const wrap = inner => { main.innerHTML = `<div class="work" data-drop="reads">${aside()}<div class="body">${inner}</div></div>`; };
    if (a.err) return wrap(`${top(st.done ? '<button class="btn" id="a-redo" data-act="aredo">「まだ」に戻す</button>' : '<button class="btn" id="a-skip" data-act="askip">一覧から外す</button>', a.file)}<div class="empty"><p class="warn">${esc(a.err)}</p>${a.note && !a.rest ? '' : `<p>元の${a.kind === 'mail' ? 'メール' : 'ファイル'}で開いて、図面のPDFか写真をこの画面に置いてください。</p>`}${body}</div>`);
    const pg = Math.min(U.apage || 0, a.draw.pages.length - 1), fs = a.fields || {}, tall = a.size && a.size[pg] && a.size[pg][1] > a.size[pg][0], sheet = `<div class="look" id="look"><div class="ptools">${a.draw.pages.length > 1 ? `<span class="seg">${a.draw.pages.map((_, i) => `<button id="ap-${i}" data-act="apage" data-v="${i}" aria-pressed="${i === pg}">${i + 1}ページ</button>`).join('')}</span>` : ''}${a.cover && a.cover.length ? `<button class="txt" id="a-cover" data-act="acover">送付状を見る</button>` : ''}<span class="sp"></span><button class="txt" id="a-big" data-act="abig">大きく開く</button></div>
      <div class="sheet ${tall ? 'tall' : ''} ${a.size && a.size[pg] ? 'sz' : ''}" id="sheet" ${a.size && a.size[pg] ? `style="--r:${(a.size[pg][0] / a.size[pg][1]).toFixed(4)}"` : ''}><img src="${esc(urls(a.draw)[pg])}" alt="届いた図面">${[...KEYS.map(q => q[0]), 'R', 'painted'].map(k => { const f = fs[k]; return f && f.box && (f.page || 0) === pg ? `<i class="${s.chk.includes(k) && !st.done ? 'q' : ''}" data-m="${k}" style="left:${(f.box[0] * 100 - .4).toFixed(2)}%;top:${(f.box[1] * 100 - .5).toFixed(2)}%;width:${(f.box[2] * 100 + .8).toFixed(2)}%;height:${(f.box[3] * 100 + 1).toFixed(2)}%"></i>` : ''; }).join('')}</div>${body}</div>`;
    if (st.done) {
      const e = st.item && entry(st.item), q = st.qid && S.work.quotes.find(q => q.id === st.qid);
      return wrap(`${top('<button class="btn" id="a-redo" data-act="aredo">「まだ」に戻す</button>')}<div class="acols">${sheet}<div><section><h3>${st.done === 'made' ? '品番にしました' : '一覧から外しました'}</h3>${e ? `<p>${esc(e.name)}　${esc(e.pipe.mat)} ${dims(e.pipe)}　原価 ${yen(calc(e).now.total)}</p><p class="btns" style="margin-top:10px"><button class="btn" id="a-cost" data-act="open" data-v="${esc(e.id)}">原価を見る</button>${q ? `<button class="btn" id="a-quote" data-act="openq" data-v="${esc(q.id)}">見積書を見る</button>` : ''}</p>` : st.done === 'made' ? '<p class="sub">この品番は削除されています。</p>' : ''}</section></div></div>`);
    }
    const o = heirOf(s), { p, ch, how } = o, dl = p && latest().find(d => d.item === p.id);
    const oc = DRAWN.every(k => !blank(v[k])) && !Heir.thick(v) ? calc(how === 'use' ? p : o.e) : null, rest = L.filter(k => DRAWN.includes(k) && k !== 'name').length + (how === 'use' ? x.heir.todo(p).length : o.left.length);
    const lost = (oc && oc.now.missing) || [], more = [...(rest ? [`あと${rest}か所`] : []), ...(lost.length ? [`入っていない物${lost.length}件`] : [])].join('・');
    money = `<div class="${more ? 'yet' : 'now'}"><dt ${lost.length ? `class="dot" title="計算に入っていない：${esc(lost.map(m => m.replace(/　/g, ' ')).join('、'))}"` : ''}>${more ? `原価（${more}${lost.length ? '' : 'で確定'}）` : '原価'}</dt><dd id="a-cost1">${oc ? `${jp(oc.now.total)}<i>円</i>` : '<i>欄がそろうと出ます</i>'}</dd></div>`;
    const miss = s.miss.filter(m => !(o.parts || []).some(q => same(m, q)));
    const m0 = U.arow && U.arow.id === a.id ? U.arow.m : {}, m1 = {}, t0 = now();
    const mark = (k, sv) => { const q = m0[k], i = $('#af-' + k), typed = !!i && i.dataset.i === a.id && i.value !== i.defaultValue; m1[k] = q && q.s === sv && !typed ? q : { s: sv, t: t0 }; };
    const fr = (k, t, o = {}) => { const r = RANGE[k], n = ['qty', 'year'].includes(k), c = L.includes(k), b = c && !blank(v[k]), ok = DRAWN.includes(k) ? '図面と合っている' : '合っている', wide = o.cls || (k === 'name' && b && long(v[k]) ? 'co' : ''); if (b) mark(k, String(o.val ?? v[k])); return `<div class="fr ${c ? 'q' : ''}${b ? ' ck' : ''}${wide ? ' ' + wide : ''}"><label for="af-${k}">${t}</label>${o.src ?? crop(a, k)}<span>${inp('af-' + k, o.val ?? v[k], { set: 'arr', k, i: a.id, text: !r && !n, min: r ? r[0] : n ? 1 : null, max: r ? r[1] : n ? 9999999 : null, int: k === 'bends' || n, list: k === 'mat' ? 'amats' : '', name: t, label: c ? `${t}（${b ? 'まだ確かめていません' : '入っていません'}）` : t, cls: c ? 'chk' : '', ph: o.ph || '' })}${b ? `<button type="button" tabindex="-1" id="ao-${k}" data-act="afok" data-k="${k}" title="${t}は${ok}">OK</button>` : ''}</span></div>`; };
    const dsrc = `<span class="crop none said" ${a.dsrc ? `title="${esc(a.dsrc)}"` : ''}>${a.dsrc ? `「${esc(a.dsrc)}」` : a.due ? 'メールの本文から' : a.kind === 'mail' ? 'メールに見つかりません' : a.kind === 'hand' ? '' : '紙を見て入れます'}</span>`;
    const from = (k, t) => `<span class="crop none">${blank(t) || t !== v[k] ? (k === 'company' && v[k] && v[k] === S.work.senders[who(a)] ? '前に入れた名前' : '') : k === 'company' && a.kind !== 'mail' ? 'FAXの印字から' : 'メールの本文から'}</span>`;
    const hold = s.quote ? (how === 'use' ? x.heir.todo(p) : o.left) : [], held = !hold.length ? '' : how === 'use' ? `前の品番に、確かめていない欄が${hold.length}か所あります。原価の画面で確かめてから、この画面で見積書に入れてください` : `引き継いだ欄をあと${hold.length}か所確かめると、見積書に入れられます`;
    const go1 = `<button class="btn main" id="a-ok" data-act="aok" ${nd.length || held ? 'aria-disabled="true"' : ''} ${nd.length || held ? 'aria-describedby="a-need"' : ''}>${s.quote ? '見比べた。見積書に入れる' : '見比べた。品番にする'}</button>`;
    const why = nd.length || held ? `<p class="need" id="a-need">${nd.length ? whyNot(nd, mis) : held}${nd.length && held ? `。${how === 'use' ? held : `引き継いだ欄も、あと${hold.length}か所あります`}` : ''}</p>` : '';
    wrap(`${top('')}
      ${other ? `<p class="warn" style="margin:14px 0 0">同じ図面が ${at(other.t) || '前'} にも届いています${(S.work.arr[other.id] || {}).done ? '（済み）' : ''}。</p>` : ''}
      <div class="acols">${sheet}<div>
      <p class="todo ${L.length + o.left.length ? 'dot' : ''}">${mis.length ? `あと${L.length + o.left.length}か所。まず${mis.map(k => NAME[k]).join('・')}を入れてください` : L.length + o.left.length ? `あと${L.length + o.left.length}か所。${[...(L.length ? [L.map(k => NAME[k]).join('・')] : []), ...(o.left.length ? [`引き継いだ欄${o.left.length}つ`] : [])].join('と、')}を${L.some(k => DRAWN.includes(k)) ? '図面と見比べて' : '確かめて'}ください` : 'すべての欄を読めました。図面と見比べてください'}</p>
      <div class="frs">${KEYS.map(([k, t]) => fr(k, t, { ph: k === 'bends' ? 'なければ0' : '' })).join('')}</div>
      ${fs.dno || v.parts || v.painted != null ? `<p class="sub" style="margin:8px 0 0">${[fs.dno ? `図面番号　${esc(fs.dno.v)}${fs.dno.sure ? '' : '（読んだ値。確かめてください）'}` : '', v.parts ? `部品　${carry(p || o.b, v.parts, s.miss).map(q => `${esc(q[0])}×${esc(q[1])}`).join('、')}` : '', v.painted != null ? `塗装　${v.painted ? 'あり' : 'なし'}` : ''].filter(Boolean).join('　')}</p>` : ''}
      ${miss.length ? `<p class="dot" id="a-miss" style="margin:6px 0 0">購入部品の表にない品番が、図面にあります　${miss.map(q => `${esc(q[0])}×${esc(q[1])}`).join('、')}。部品なら、${how === 'use' ? '「前の品番をもとに、新しく作る」を選んで、' : ''}下の「購入部品」に足してください。</p>` : ''}
      ${known(v, p)}<section style="margin-top:20px">${p ? `<h3>前にも作った品番です</h3><p>${ch.length ? `変わった所　${ch.map(c => `<b>${esc(c.t)} ${esc(c.from)} → ${esc(c.to)}</b>`).join('、')}` : '図面の内容は前と同じです'}</p><p class="sub">前の原価 ${yen(calc(p).now.total)}${dl ? `　決まった単価 ${yen(dl.final)}（${jdate(dl.date)}）` : ''}</p>
        <div class="pick2"><label class="ck"><input type="radio" name="how" id="ah-use" data-set="ahow" data-k="use" ${how === 'use' ? 'checked' : ''}>前の品番をそのまま使う</label><label class="ck"><input type="radio" name="how" id="ah-new" data-set="ahow" data-k="new" ${how === 'new' ? 'checked' : ''}>前の品番をもとに、新しく作る</label></div>${how === 'use' && x.heir.todo(p).length ? `<p class="dot" id="a-ptodo" style="margin:8px 0 0">前の品番に、まだ確かめていない欄が${x.heir.todo(p).length}か所あります。<button class="txt" id="a-pcost" data-act="apcost" data-v="${esc(p.id)}">原価を開いて確かめる</button></p>` : ''}`
      : `<label class="f">もとにする品番<select id="a-base" data-set="abase">${x.kin({ od: v.od || 0, len: v.len || 0, bends: v.bends || 0, mat: v.mat }).slice(0, 30).map(({ it }) => `<option value="${esc(it.code)}" ${it.code === (s.base || near(v)) ? 'selected' : ''}>${esc(it.name)}　${dims(it.pipe)}　曲げ${esc(it.spec.bends)}回</option>`).join('')}</select></label><button class="txt" id="a-find" data-act="arrfind" style="margin-top:8px">似た図面を並べて見る</button>`}${o.list.length ? `<div id="heir"><p class="${o.left.length ? 'dot' : ''}"><b>もとの品番から引き継いだ欄　${o.left.length ? `あと${o.left.length}か所` : 'すべて確かめました'}</b></p>${x.heir.boxes(o.list, o.left, oc, hints(a, s, o))}${o.left.length ? `<p class="sub">図面や作り方と見比べて、違えば直し、同じなら「合っている」かEnterを押してください。${s.ask.some(k => o.left.includes(k)) ? `${s.ask.filter(k => o.left.includes(k)).map(k => ({ parts: '購入部品', R: '曲げR' })[k]).join('と')}は図面から読んだ値です。読み違いがないか見比べてください。` : ''}</p>` : ''}</div>` : (x.heir.gone(), '')}</section>
      <section style="margin-top:20px"><label class="ck"><input type="checkbox" id="a-q" data-set="aquote" ${s.quote ? 'checked' : ''}>見積書にも入れる</label>${s.quote ? `<div class="frs" style="margin-top:8px">${fr('company', '客先', { src: from('company', a.company), cls: 'co' })}${fr('qty', '本数', { src: from('qty', a.qty) })}${how !== 'use' && (a.year != null || !blank(v.year)) ? fr('year', '年間本数', { src: from('year', a.year) }) : ''}${fr('due', '回答期限', { src: dsrc, val: x.dayText(v.due), ph: '例 1/8　なければ空' })}</div>${a.hope ? `<p class="sub" style="margin-top:6px">希望納期　${jdate(a.hope)}</p>` : ''}` : ''}</section>
      <div class="go2">${why}${go1}<button class="btn" id="a-skip" data-act="askip">見積もりしない</button></div><p class="sub">橙の欄は、合っていれば「OK」かEnter、違えば直してください。</p></div></div>
      <datalist id="amats">${[...new Set(D().pipes.map(q => q.mat))].map(m => `<option value="${esc(m)}">`).join('')}</datalist>`);
    U.arow = { id: a.id, m: m1 };
  }
  const cur = () => get(U.arr);
  const fresh = x.fresh = () => { const n = now(); if (U.view !== 'arrive' || n - (U.at || 0) >= 600) return false; U.at = n; return true; };
  x.LEAVE.arrive = () => { U.away = true; };
  const show = id => { U.arr = id; U.apage = 0; const a = get(id), s = a && !a.err && !(S.work.arr[id] || {}).done && left(state(a)); U.focus = s ? nextOf(state(a)) : null; };
  ACT.aopen = t => { show(t.dataset.v); scrollTo(0, 0); }; ACT.adone = t => { U.adone = !!t.dataset.v; U.arr = null; };
  ACT.arrfind = () => { const s = state(cur()), v = s.v, q = {}, off = []; if (Heir.thick(v)) { U.focus = 'af-t'; return void toast('肉厚が外径の半分以上になっています。図面と見比べて直してください', false, 7000); } ['mat', 'od', 't', 'len', 'bends', 'painted'].forEach(k => { if (blank(v[k])) return; if (s.chk.includes(k)) off.push(k); else q[k] = v[k]; }); x.toFind(q); if (off.length) toast(`まだ確かめていない${off.map(k => NAME[k]).join('・')}は、条件に入れていません`, false, 7000); };
  ACT.apage = t => { U.apage = +t.dataset.v; }; ACT.abig = () => { const a = cur(); openView(a.draw.name, urls(a.draw)); return STAY; }; ACT.acover = () => { const a = cur(); openView(a.file, a.cover.map(p => `img/${a.draw.id}-${p}`)); return STAY; };
  const look = k => {
    document.querySelectorAll('#sheet i').forEach(i => i.classList.toggle('now', i.dataset.m === k)); const w = $('#look'), m = $('#sheet i.now') || (Heir.MAIL.includes(k) && $('#look .mbody')); if (!w || !m) return;
    const r = m.getBoundingClientRect(), q = w.getBoundingClientRect(); if (r.top < q.top || r.top > q.bottom - 40) w.scrollTop += r.top - q.top - 40;
  };
  ACT.alook = t => { const f = cur().fields[t.dataset.k]; if ((f.page || 0) !== (U.apage || 0)) { U.apage = f.page || 0; U.focus = 'af-' + t.dataset.k; return; } $('#af-' + t.dataset.k).focus(); look(t.dataset.k); return STAY; };
  document.addEventListener('focusin', e => { if (U.view === 'arrive' && /^(af|hr)-/.test(e.target.id || '')) look(e.target.id.slice(3)); });
  const gid = a => a.g || a.id;
  function whole(w, a, k, v) { all().filter(q => gid(q) === gid(a) && !(w.arr[q.id] || {}).done && !q.err).forEach(q => edit(w, q, s => { s.v[k] = v; s.chk = s.chk.filter(c => c !== k); if (k === 'company') s.cok = v; })); }
  HOOK.qfree = (w, q, k) => { const f = { to: 'company', due: 'due' }[k]; if (f && q.src) whole(w, { g: q.src }, f, q[k] || ''); };
  SET.arr = (k, i, v) => {
    const a = cur(); if (!a || (i && i !== a.id)) return;
    const s = state(a); if ((k === 'od' && v && s.v.t * 2 >= v) || (k === 't' && v && s.v.od && v * 2 >= s.v.od)) return '肉厚が外径の半分以上になっています';
    if (k === 'due') { v = x.dayIn(v); if (v == null) return x.DAYNG; }
    S.change(w => { if (FREE.includes(k)) return whole(w, a, k, v || ''); edit(w, a, q => { q.v[k] = v === '' ? null : v; q.chk = q.chk.filter(c => c !== k); if (q.h && ['od', 'len', 'bends'].includes(k)) q.h.ok = q.h.ok.filter(c => !x.heir.H.SIZE.includes(c)); }); });
  };
  x.heirArrive = {
    rows: () => heirOf(state(cur())).list,
    put: (k, v) => S.change(w => heirEdit(w, cur(), h => { h.v[k] = v; h.ok = h.ok.filter(c => c !== k && !(k === 'painted' && c === 'hanger')).concat(k); })),
    ok: k => S.change(w => heirEdit(w, cur(), h => { h.ok = [...new Set([...h.ok, k])]; })),
    left: () => heirOf(state(cur())).left,
    next: k => nextOf(state(cur()), 'hr-' + k)
  };
  SET.aquote = (k, i, v) => S.change(w => edit(w, cur(), s => { s.quote = v; })); SET.abase = (k, i, v) => S.change(w => edit(w, cur(), s => { s.base = v; })); SET.ahow = k => S.change(w => edit(w, cur(), s => { s.how = k; }));
  function sure(a, k) {
    const s = state(a); if (blank(s.v[k]) && !SOFT.includes(k)) return '';
    if (['od', 't'].includes(k) && Heir.thick(s.v)) return '肉厚が外径の半分以上になっています';
    if (s.chk.includes(k)) S.change(w => { if (FREE.includes(k)) whole(w, a, k, s.v[k]); else edit(w, a, q => { q.chk = q.chk.filter(c => c !== k); }); });
    return true;
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || U.view !== 'arrive' || !/^af-/.test(e.target.id || '')) return; e.preventDefault(); if (e.repeat) return;
    const k = e.target.id.slice(3), a = cur(); if (e.target.value === e.target.defaultValue && (x.rejected() || newly(a, k))) return refresh(draw);
    x.keyed(); U.bad = false; e.target.blur();
    if (U.bad) { U.bad = false; U.focus = 'af-' + k; return refresh(draw); }
    const r = sure(a, k); if (r !== true) { if (r) toast(r); U.focus = 'af-' + k; return refresh(draw); }
    U.focus = nextOf(state(a), 'af-' + k); refresh(draw);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.repeat && ['arrive', 'cost'].includes(U.view) && e.target.tagName === 'BUTTON') e.preventDefault(); });
  document.addEventListener('keydown', e => {
    const t = e.target, id = t.id || '', sp = e.key === ' '; if (sp) U.eat = null; if (!['arrive', 'cost'].includes(U.view) || !(e.key === 'Enter' || sp) || e.isComposing || e.keyCode === 229) return;
    if (!/^(af-|hr-|hs-|ao-)|^(a-ok|a-skip|a-redo|a-pcost|hback|toquote)$/.test(id)) return;
    if (t.tagName === 'INPUT' && t.value !== t.defaultValue) return;
    if (!/^(a-|hback|toquote)/.test(id) && t.getBoundingClientRect) { const r = t.getBoundingClientRect(), b = $('#main .bar'), g = U.view === 'arrive' && $('.go2'), up = b ? Math.max(0, b.getBoundingClientRect().bottom) : 0, end = g ? g.getBoundingClientRect().top : innerHeight; if (r.top < up - 2 || r.bottom > end + 2) { if (sp) U.eat = id; U.ft = now(); U.fid = id; e.preventDefault(); e.stopPropagation(); t.scrollIntoView({ block: 'center' }); return; } }
    const n = now(), tk = U.view === 'arrive' ? 'at' : 'ht', moved = U.fid === id && n - (U.ft || 0) < 400, sw = n - (U[tk] || 0) < 600; if (!moved && !sw) return;
    if (moved) U.ft = n; if (sw) U[tk] = n; if (sp) U.eat = id; e.preventDefault(); e.stopPropagation(); x.hurry();
  }, true);
  document.addEventListener('keyup', e => { if (e.key !== ' ' || !U.eat) return; if (U.eat === (e.target.id || '')) e.preventDefault(); U.eat = null; }, true);
  HOOK.bad = t => {
    const m = /^(af|hr)-(.+)$/.exec(t.id || ''), a = U.view === 'arrive' && m && cur(); if (!a || a.err || (S.work.arr[a.id] || {}).done) return; const k = m[2];
    if (m[1] === 'af') { if (NAME[k] && !state(a).chk.includes(k)) S.change(w => edit(w, a, s => { s.chk.push(k); })); }
    else if ((heirOf(state(a)).ok || []).includes(k)) S.change(w => heirEdit(w, a, h => { h.ok = h.ok.filter(c => c !== k); }));
  };
  const newly = (a, k) => { const o = a && state(a).chk.includes(k) && U.arow && U.arow.id === a.id && U.arow.m[k], n = now(); if (!o || n - o.t >= 400) return false; o.t = n; U.focus = 'af-' + k; toast(`${NAME[k]}は、いま画面に出た（替わった）ばかりです。見てから「OK」を押してください`, false, 7000); return true; };
  ACT.afok = t => {
    const k = t.dataset.k, a = cur(), i = $('#af-' + k), tw = x.twice(), fr = fresh(); if (!a) return STAY; if (tw || fr) { x.hurry(); return STAY; }
    if (x.rejected()) return; if (i && i.value !== i.defaultValue && state(a).chk.includes(k)) { U.focus = 'af-' + k; return; }
    if (newly(a, k)) return;
    const r = sure(a, k); if (r !== true) { if (r) toast(r); U.focus = 'af-' + k; return; }
    U.focus = nextOf(state(a), 'af-' + k);
  };
  function settle(w, a) {
    const s = state(a), v = s.v, o = heirOf(s), { p, ch, how } = o; let id;
    if (how === 'use') { id = p.id; w.drawings[id] ||= a.draw; }
    else { const name = p && ch.length ? `${v.name}（${md(a.t) || md(today())}変更）` : p ? `${v.name}（${md(a.t) || md(today())}）` : v.name; id = addItem(w, o.b, { ...o.read, fix: o.fix, todo: o.left, name, no: v.name, qty: s.quote && !s.chk.includes('year') ? v.year || null : null, drawing: a.draw }); }
    let qid = null, swap = null, own = true;
    if (s.quote) {
      const was = s.was, home = was && was.open && w.quotes.find(q => q.id === was.qid && q.src && q.src === gid(a) && !q.sent && q.lines.some(l => l.item === was.item));
      let q = home || w.quotes.find(q => q.src && q.src === gid(a) && !q.sent); if (!q) { q = newQuote(w, v.company); q.src = gid(a); }
      if (v.company) q.to = v.company; if (v.due || !q.due) q.due = v.due || ''; if (asks(s)) q.ask = true; else delete q.ask; if (a.hope) q.hope = a.hope; if (a.subject) q.subject = a.subject; const l0 = q.lines.find(l => l.item === id);
      const i0 = home && was.item !== id && !all().some(t => t.id !== a.id && (w.arr[t.id] || {}).done === 'made' && w.arr[t.id].item === was.item && w.arr[t.id].qid === q.id) ? q.lines.findIndex(l => l.item === was.item) : -1, old = q.lines[i0];
      if (l0) { if (v.qty) l0.qty = v.qty; if (old) q.lines.splice(i0, 1); } else { addLine(q, id, v.qty); if (old) q.lines.splice(i0, 1, q.lines.pop()); }
      if (old) swap = { name: (entry(old.item) || {}).name || old.name || '', fresh: !l0 }; qid = q.id; own = !l0 || !!(home && was.item === id);
      if (v.company && who(a) && !s.chk.includes('company')) {
        if (w.senders[who(a)] !== v.company) all().forEach(q => { const t = w.arr[q.id]; if (q !== a && who(q) === who(a) && t && t.cok && t.cok !== v.company) delete t.cok; });
        w.senders[who(a)] = v.company;
      }
    }
    w.arr[a.id] = { v: { ...v }, chk: [], quote: s.quote, done: 'made', item: id, ...(qid ? { qid, ...(own ? {} : { own: false }) } : {}) }; return { id, qid, swap };
  }
  function hints(a, s, o) {
    const h = {}, p = (a.fields || {}).painted, e = o.e; if (!e) return h; const was = o.b.spec.painted ? 'あり' : 'なし';
    if (p && !p.sure && o.left.includes('painted')) h.painted = p.v ? `図面に「${p.from}」とあります。塗装の指示か、見比べてください` : `図面に「塗装」の字は見つかりません。もとの品番 ${o.b.name} は「${was}」です`;
    e.spec.welds.forEach((w, i) => { if (o.left.includes('weld' + i) && s.v.od && Math.abs(w.od - s.v.od) > 0.05) h['weld' + i] = `もとの品番 ${o.b.name} にある、φ${w.od}の溶接です。この図面の管はφ${s.v.od}です`; }); return h;
  }
  ACT.aok = () => {
    const a = cur(), s = state(a), nd = need(s); let r;
    if (fresh()) { x.hurry(); return STAY; }
    if (x.rejected() || (x.ngStop && x.ngStop())) return;
    if (nd.length) { U.focus = 'af-' + ORDER.find(k => nd.includes(k)); return void toast(whyNot(nd, missing(s)), false, 7000); }
    if (Heir.thick(s.v)) { U.focus = 'af-t'; return void toast('肉厚が外径の半分以上になっています。図面と見比べて直してください', false, 7000); }
    const o = heirOf(s), no = s.quote ? (o.how === 'use' ? x.heir.todo(o.p) : o.left) : [];
    if (no.length && o.how === 'use') { U.focus = 'a-pcost'; return void toast(`前の品番に、確かめていない欄が${no.length}か所あります。原価の画面で確かめてから、この画面で見積書に入れてください`, false, 8000); }
    if (no.length) { U.focus = 'hr-' + no[0]; return void toast(`引き継いだ欄をあと${no.length}か所確かめると、見積書に入れられます`, false, 6000); } S.dropped = 0; const l0 = groups(false).flat(); S.change(w => { r = settle(w, a); }); U.id = r.id; const off = (S.dropped ? `。手で直した値${S.dropped}つは、寸法が変わったので引き継いでいません` : '') + (r.swap ? `。見積書に前に入れた行${r.swap.name ? `（${r.swap.name}）` : ''}は、${r.swap.fresh ? 'この行に入れ替えました。単価は入れ直しています' : '外しました'}` : '');
    const rest = waiting().filter(q => gid(q) === gid(a) && !q.err).sort((p, q) => (p.n || 0) - (q.n || 0)), n = all().filter(q => gid(q) === gid(a) && (S.work.arr[q.id] || {}).qid === r.qid).length;
    if (r.qid && !rest.length) { U.arr = null; go('quote', r.qid); toast(`${n > 1 ? `${n}件を` : `${entry(r.id).name} を`}見積書に入れました${off || '。単価を決めて出してください'}`, true, off ? 9000 : 0); return STAY; }
    const next = rest[0] || after(a, l0); if (next) show(next.id); else U.arr = null; scrollTo(0, 0); toast(`${entry(r.id).name} を${r.qid ? '見積書に入れました' : '品番にしました'}${off}`, true, off ? 9000 : 0);
  };
  const after = (a, l) => { const m = groups(false).flat(), i = l.findIndex(q => q.id === a.id); return m.filter(q => gid(q) === gid(a) && !q.err)[0] || l.slice(i + 1).find(q => m.some(t => t.id === q.id)) || m[0]; };
  HOOK.first = () => { if (U.adone || U.aset) return; const l = groups(false).flat(), n = l.find(q => q.id === U.arr) || l[0]; if (n) show(n.id); };
  ACT.askip = () => { if (fresh()) { x.hurry(); return STAY; } const a = cur(), l0 = groups(false).flat(); S.change(w => { (w.arr[a.id] ||= {}).done = 'skip'; }); const n = after(a, l0); if (n) show(n.id); else U.arr = null; toast('一覧から外しました。「済み」にあります', true); };
  ACT.apcost = t => { U.back = { arr: U.arr, item: t.dataset.v }; go('cost', t.dataset.v); return STAY; };
  ACT.hback = () => { const b = U.back || {}, a = get(b.arr); U.adone = U.aset = false; if (a) { U.arr = b.arr; if (!a.err && !(S.work.arr[a.id] || {}).done) U.focus = nextOf(state(a)); } go('arrive'); return STAY; };
  ACT.aredo = () => {
    const a = cur();
    S.change(w => {
      const s = w.arr[a.id]; if (s.done === 'made') { delete s.chk; if (s.item && s.qid && s.own !== false) s.was = { item: s.item, qid: s.qid }; } delete s.done; delete s.item; delete s.qid; delete s.own;
      const c = state(a), qs = w.quotes.filter(q => q.src && q.src === gid(a)), q = qs.find(q => !q.sent) || [...qs].sort((p, r) => String(r.sent).localeCompare(String(p.sent)))[0], home = s.was && qs.find(q => q.id === s.was.qid && !q.sent && q.lines.some(l => l.item === s.was.item)), cmp = [...new Set([home, q].filter(Boolean))];
      if (s.was) { if (home) s.was.open = true; else delete s.was.open; }
      const sib = all().filter(p => p.id !== a.id && gid(p) === gid(a) && !p.err).map(p => ({ v: state(p).v, d: (w.arr[p.id] || {}).done, q: !!(w.arr[p.id] || {}).qid && !w.quotes.some(t => t.id === w.arr[p.id].qid) })).filter(p => p.d !== 'skip');
      const off = (k, f) => !blank(c.v[k]) && (cmp.some(t => (t[f] || '') !== c.v[k]) || sib.some(p => !(p.d && !p.q && blank(p.v[k])) && (p.v[k] || '') !== c.v[k]));
      s.chk = [...new Set([...c.chk, ...(off('company', 'to') ? ['company'] : []), ...(off('due', 'due') ? ['due'] : [])])];
    });
    U.adone = false; show(a.id);
  };
  ACT.apick = () => { pickFile('reads', IMG, true); return STAY; };
  PICK.reads = async files => {
    if (A.sending) return; const list = files.slice(0, 50), bad = [], ids = []; A.sending = { i: 0, n: list.length }; if (U.view !== 'arrive') go('arrive'); U.adone = U.aset = false;
    for (const f of list) {
      A.sending.i++; strip();
      try { if (f.size > 40e6) throw new Error('40MBを超えています'); const j = await post('/api/arrive', f, f.name); if (j.err) throw new Error(j.err); ids.push(...j.ids); if (j.note) bad.push(`${f.name}：${j.note}`); await poll(); }
      catch (e) { bad.push(`${f.name}：${e.message}`); }
    }
    A.sending = null; await poll();
    const el = document.activeElement, on = cur() && !(S.work.arr[U.arr] || {}).done, dirty = [...main.querySelectorAll('input')].some(i => !['checkbox', 'radio'].includes(i.type) && i.value !== i.defaultValue);
    const calm = !el || el === document.body || ['a-pick', 'ae-p', 'td-drop'].includes(el.id), here = ids.includes(U.arr);
    const stay = !ids.length || U.view !== 'arrive' || !!$('dialog[open]') || !!(on && (typing() || dirty)) || (here && !calm), side = stay && U.view === 'arrive' && ids.some(i => i !== U.arr);
    if (stay) { if (U.view === 'arrive' && $('#alist')) $('#alist').innerHTML = sideHtml(); strip(); } else if (here) { U.focus = on ? nextOf(state(cur())) : null; refresh(draw); } else { U.adone = false; show(ids[0]); if (!calm) U.quiet = true; refresh(draw); }
    const where = side ? `${U.adone ? '「まだ」の一覧' : '左の一覧'}にあります` : '';
    const more = files.length > 50 ? '。51件目からは読んでいません。続けて選んでください' : '';
    if (bad.length) tell(`読めなかった物があります　${bad[0]}${bad.length > 1 ? `　ほか${bad.length - 1}件` : ''}${side ? `。読めた図面は、${where}` : ''}${more}`, 9000);
    else (files.length > 50 ? tell : (m, ms) => toast(m, false, ms))(`${ids.length}件の図面を読みました${side ? '。' + where : ''}${files.length > 50 ? '。残りは続けて選んでください' : ''}`, side ? 7000 : 4000);
  };
  ACT.acheck = t => { t.disabled = true; t.textContent = '確かめています'; const n = A.items.length; post('/api/inbox/check', {}).then(async () => { await poll(); strip(); const d = A.items.length - n; toast(A.mail.err || A.folder.err || (d > 0 ? `${d}件届きました` : '新しい図面はありません')); }).catch(e => { strip(); toast(e.message); }); return STAY; };
  function vSet() {
    main.innerHTML = `<div class="page"><div class="phead"><div><h2>図面の受け取り方</h2><p class="sub">この見本では、設定できません。メールもFAXも、見本の図面が届きます。</p></div><span class="sp"></span><button class="btn" id="sx" data-act="asetx">一覧に戻る</button></div>
      <div class="two setup"><section><h3>メール</h3><ul class="notes"><li>図面が届くアドレスを1つ登録すると、1分ごとに確かめます。</li><li>読むだけです。送信・削除・既読への変更はしません。</li><li>差出人をしぼれます。</li></ul></section><section><h3>FAX・スキャン</h3><ul class="notes"><li>複合機がPDFを保存するフォルダを登録すると、すぐ読みます。</li><li>元のファイルは動かしません。</li></ul></section></div></div>`;
  }
  ACT.aset = () => { if (U.view !== 'arrive') { U.aset = true; go('arrive'); return STAY; } U.aset = !U.aset; }; ACT.asetx = () => { U.aset = false; };
  const total = q => q.lines.reduce((s, l) => s + l.unit * l.qty, 0), names = l => l.slice(0, 3).join('、') + (l.length > 3 ? ` ほか${l.length - 3}件` : '');
  function recvHtml() {
    const on = A.mail.on || A.folder.on, st = (n, s) => `<li><span class="${s.on && s.err ? 'dot' : ''}">${n}</span><span>${!A.ready ? '確かめています' : !s.on ? 'まだつないでいません' : s.err ? esc(s.err) : `${s.at ? hm(s.at) + ' に確認' : '確かめています'}`}</span></li>`;
    return `<ul>${A.off ? '<li><span class="dot">サーバーにつながりません</span></li>' : st('メール', A.mail) + st('FAX・スキャン', A.folder)}</ul><p style="margin-top:10px"><button class="txt" id="td-set" data-act="aset">${on ? '受け取り方を変える' : '受け取り方を決める'}</button></p>`;
  }
  HOOK.home = () => {
    const rows = [], qs = S.work.quotes, lineName = l => { const e = entry(l.item); return e ? e.name : l.name; };
    groups(false).forEach(g => { const chk = countAll(g) + g.filter(a => a.err).length; const s0 = state(g[0]); rows.push({ id: 'td-' + g[0].id, due: s0.v.due, ask: asks(s0), who: sender(g[0]), what: `図面${g.length}枚　<small>${esc(names(g.map(title)))}</small>`, note: chk ? `確かめる所 ${chk}か所` : '', todo: '図面を確かめる', act: 'totodo', v: 'arrive/' + g[0].id }); });
    qs.filter(q => q.lines.length && !q.sent).forEach(q => rows.push({ id: 'td-' + q.id, due: q.due, ask: q.ask, who: q.to || '宛先なし', what: `見積書 ${yen(total(q))}　<small>${esc(names(q.lines.map(lineName)))}</small>`, todo: '見積書を出す', act: 'openq', v: q.id }));
    qs.filter(q => q.sent && q.lines.some(l => !l.won)).forEach(q => rows.push({ id: 'td-' + q.id, wait: -daysTo(q.sent), who: q.to || '宛先なし', what: `見積書 ${yen(total(q))}　<small>${esc(names(q.lines.map(lineName)))}</small>`, todo: '決まった単価を入れる', act: 'openq', v: q.id }));
    rows.sort((a, b) => (a.wait != null) - (b.wait != null) || order(a.due, a.ask).localeCompare(order(b.due, b.ask)) || (b.wait || 0) - (a.wait || 0));
    const day = r => { if (r.wait != null) return `<small>${r.wait ? `出して${r.wait}日` : '今日出しました'}</small>`; if (!r.due) return r.ask ? '<small class="dot">期限を確かめる</small>' : '<small>期限なし</small>'; const d = daysTo(r.due); return `<time datetime="${esc(r.due)}">${md(r.due)}</time><small>${d < 0 ? `${-d}日過ぎています` : d === 0 ? '今日まで' : `あと${d}日`}</small>${r.ask ? '<small class="dot">未確認</small>' : ''}`; };
    return `<div class="desk"><section><h2>今日やる事</h2>${rows.length ? `<table class="today"><thead><tr><th>回答期限</th><th>客先</th><th>内容</th><th></th></tr></thead><tbody>${rows.slice(0, U.tall ? 200 : 6).map(r => `<tr class="go ${r.due && daysTo(r.due) <= 2 ? 'near' : ''}" data-act="${r.act}" data-v="${esc(r.v)}"><td>${day(r)}</td><td class="who">${esc(r.who)}</td><td>${r.what}${r.note ? `<br><small class="dot">${r.note}</small>` : ''}</td><td><button class="btn" id="${esc(r.id)}">${r.todo}</button></td></tr>`).join('')}</tbody></table>${rows.length > 6 && !U.tall ? `<button class="txt" id="td-all" data-act="todoall" style="margin-top:12px">残り${rows.length - 6}件も出す</button>` : ''}` : `<p style="margin-top:10px">今日やる事はありません。</p><p class="sub">図面が届くか、見積書を作ると、ここに期限の近い順で並びます。</p>`}</section>
      <section class="in" data-drop="reads"><button type="button" class="drop" id="td-drop" data-act="apick">図面をここに置く<small>PDF・写真。寸法は自動で読みます</small></button><div><h3>図面の受け取り</h3><div id="hrecv">${recvHtml()}</div></div></section></div>`;
  };
  ACT.totodo = t => { const id = t.dataset.v.split('/')[1]; U.aset = false; U.adone = !!(S.work.arr[id] || {}).done; show(id); const f = U.focus; go('arrive'); if (f && $('#' + f)) { $('#' + f).focus(); U.ft = now(); U.fid = f; } U.at = now(); return STAY; };
  ACT.todoall = () => { U.tall = true; };
  HOOK.seek = hit => all().filter(a => hit([title(a), sender(a), a.subject, a.file].join(' '))).map(a => ({ v: 'arrive/' + a.id, name: title(a), sub: sender(a), side: (S.work.arr[a.id] || {}).done ? '済み' : 'まだ' }));
  VIEW.arrive = vArrive; VIEW.master = () => go('arrive');
  x.arrive = A; poll(); document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (U.told) { if (U.view === 'arrive') { const m = U.told.join('　'); toast(m, false, lasts(m, 9000)); U.at = now(); } U.told = null; } poll(); });
});
