(window.Mods ||= []).push(x => {
  'use strict';
  const { $, main, C, S, U, D0, D, esc, yen, sign, pct, dims, entries, entry, inp, field, pickItem, itemOf, urls, openView, addItem, go, refresh, draw, csv, pickFile, post, toast, untoast, today, VIEW, ACT, SET, KINDS, OWN, PICK, LEAVE, HOOK, STAY, noDraw } = x;
  const X = window.Extra, I = window.Inspect;
  const when = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  KINDS.push(['similar', '似た部品']);
  let memo = {}; const cheap = () => { const k = JSON.stringify([S.work.prices.parts, S.work.partInfo, S.work.partNo]); if (memo.k !== k) memo = { k, v: X.cheaper(D(), S.work.partInfo, S.work.partNo) }; return memo.v; };
  const usedBy = () => { const m = {}; entries().forEach(e => e.spec.parts.forEach(p => { (m[p[0]] ||= new Set()).add(e.name); })); return m; };
  OWN.similar = () => {
    const use = usedBy(), q = (U.sf || '').normalize('NFKC').toLowerCase().trim(), all = cheap(), hit = all.filter(r => (!q || (r.code + ' ' + r.cands.map(c => c.code).join(' ')).toLowerCase().includes(q)) && (!U.sused || use[r.code])), f = U.pinfo ||= {}, info = Object.entries(S.work.partInfo);
    const mx = Math.max(1, ...hit.slice(0, 60).map(r => { const t = r.cands.find(c => !c.no); return (t && t.year) || 0; }));
    return `<p class="sub" style="margin:14px 0 0">今の部品より安い候補です。形も同じ候補がある部品を先に、年間の差が大きい順に並べています。使えるかどうかは、形を見て決めてください。</p>
      <div class="tools"><input id="sfind" data-set="sfind" type="search" style="width:250px" placeholder="品番で探す" aria-label="品番で探す" autocomplete="off" value="${esc(U.sf || '')}"><label class="ck" style="width:auto"><input type="checkbox" id="sused" data-set="sused" ${U.sused ? 'checked' : ''}>登録した品番で使っている部品だけ</label><span class="sub">${hit.length}件</span><span class="sp"></span><button class="btn" id="scsv" data-act="simcsv">CSVに書き出す</button></div>
      <div class="scroll"><table class="st"><thead><tr><th>今の部品</th><th class="n">単価</th><th class="n">年間の入荷</th><th>安い候補</th><th class="n">1個の差</th><th class="n">年間の差</th></tr></thead><tbody>${hit.slice(0, 60).map(r => { const top = r.cands.find(c => !c.no); return `<tr><td><b class="fig">${esc(r.code)}</b>${use[r.code] ? `<br><small>${esc([...use[r.code]].slice(0, 3).join('、'))}で使用</small>` : ''}</td><td class="n">${yen(r.price)}</td><td class="n">${r.qty ? esc(r.qty.toLocaleString()) + '個' : ''}</td>
        <td>${r.cands.slice(0, U.sopen === r.code ? 99 : 3).map(c => `<span class="cand ${c.no ? 'off' : ''}"><b>${esc(c.code)}</b><span class="n">${yen(c.price)}</span><small>${X.LIKE[c.like]}</small><button class="x" id="sn-${esc(r.code)}-${esc(c.code)}" data-act="simno" data-v="${esc(r.code + '|' + c.code)}">${c.no ? '候補に戻す' : '候補から外す'}</button></span>`).join('')}${r.cands.length > 3 && U.sopen !== r.code ? `<button class="txt" id="so-${esc(r.code)}" data-act="simopen" data-v="${esc(r.code)}">ほか${r.cands.length - 3}件</button>` : ''}</td>
        <td class="n">${top ? yen(top.diff) : ''}</td><td class="n">${top && top.year ? `<div class="yb"><span><i style="--w:${Math.round(top.year / mx * 100)}%"></i></span><b class="fig">${X.man(top.year)}</b></div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6"><small>見つかりません</small></td></tr>'}</tbody></table></div>
      <ul class="notes"><li>「TS-FL0327」のような品番は、FL＝形、0327＝寸法（27は管の外径）と読んでいます（見本の付け方）。</li><li>年間の差 ＝ 1個の差 × 1年の入荷数（見本）</li><li>図面番号だけの部品は形が分からないので、下で形と寸法を入れると候補に入ります。</li></ul>
      <div class="sec"><h3>部品の形と寸法を入れる</h3><div class="padd">${field('品番', 'pi-code', f.code, { set: 'pinfo', k: 'code', text: 1, wide: 'w2', list: 'pcodes' })}${field('形', 'pi-kind', f.kind, { set: 'pinfo', k: 'kind', text: 1, list: 'pkinds', ph: '例 ナット' })}${field('合う管の外径 mm', 'pi-od', f.od, { set: 'pinfo', k: 'od', min: 3, max: 200 })}${field('長さ mm', 'pi-len', f.len, { set: 'pinfo', k: 'len', min: 1, max: 5000 })}<button class="btn" id="piadd" data-act="addinfo">入れる</button></div>
      <datalist id="pcodes">${Object.keys(D().parts).filter(c => !X.shapeOf(c)).map(c => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="pkinds">${[...new Set(info.map(r => r[1].kind).filter(Boolean))].map(k => `<option value="${esc(k)}">`).join('')}</datalist>
      ${info.length ? `<ul class="log" style="margin-top:12px">${info.map(([c, v]) => `<li><b class="fig">${esc(c)}</b><div>${esc(v.kind || '形は未入力')}　φ${esc(v.od)}${v.len ? '　長さ' + esc(v.len) : ''} <button class="x" id="pd-${esc(c)}" data-act="delinfo" data-v="${esc(c)}">削除</button></div></li>`).join('')}</ul>` : ''}</div>`;
  };
  SET.sfind = (k, i, v) => { U.sf = v; }; SET.sused = (k, i, v) => { U.sused = v; }; SET.pinfo = (k, i, v) => { U.pinfo[k] = v; };
  ACT.simopen = t => { U.sopen = t.dataset.v; };
  ACT.simno = t => { const k = t.dataset.v, on = !S.work.partNo[k], [now, c] = k.split('|'); S.change(w => { if (on) w.partNo[k] = true; else delete w.partNo[k]; }); toast(`${c}を、${now}の候補${on ? 'から外しました' : 'に戻しました'}`, true); };
  ACT.addinfo = () => { const f = U.pinfo, c = Object.keys(D().parts).find(k => k === String(f.code || '').normalize('NFKC').trim()); if (!c) return void toast('購入部品の表にある品番を入れてください'); if (!f.od) return void toast('合う管の外径を入れてください'); S.change(w => { w.partInfo[c] = { kind: f.kind || '', od: f.od, len: f.len || null }; }); U.pinfo = {}; toast('入れました', true); };
  ACT.delinfo = t => { S.change(w => { delete w.partInfo[t.dataset.v]; }); toast('削除しました', true); };
  ACT.simcsv = () => { csv('似た部品', [['今の部品', '単価 円', '年間の入荷', '候補', '候補の単価 円', '似方', '1個の差 円', '年間の差 円', '判断'], ...cheap().flatMap(r => r.cands.map(c => [r.code, r.price, r.qty, c.code, c.price, X.LIKE[c.like], c.diff.toFixed(2), Math.round(c.year), c.no ? '使えない' : '']))]); return STAY; };
  ACT.tosim = t => { U.kind = 'similar'; U.sf = t.dataset.v; U.sused = false; go('price'); };
  HOOK.line = r => {
    if (!/^part\d/.test(r.key) || !r.b || !r.b.text) return ''; const code = r.b.text.split('　')[0], k = cheap().find(q => q.code === code), c = k && k.cands.find(q => !q.no);
    return c ? `<small><button class="txt" id="ts-${esc(r.key)}" data-act="tosim" data-v="${esc(code)}">似た部品に${yen(c.price)}あり</button></small>` : '';
  };
  const SK = { sale: { name: '売上', who: '客先', grow: '次の狙いどころ', growsub: '伸びている客先', lose: '減っている・止まっている客先' }, buy: { name: '仕入れ', who: '仕入先', grow: '増えている仕入先', growsub: '値上げか、量が増えたかを確かめる', lose: '減っている仕入先' } };
  VIEW.sales = () => {
    const kind = U.sk ||= 'sale', k = SK[kind], d = S.work.sales[kind], o = { ratio: 1.5, line: 5000, months: 12, ...(S.work.sales.opt || {}) };
    const head = `<div class="phead"><div><h2>売上の変化</h2><p class="sub">${k.who}別の表を入れると、変わった所を文章で出します。</p></div><span class="sp"></span><button class="btn main" id="simp" data-act="picksales">${k.name}のExcelを取り込む</button></div><div class="tools" style="margin-top:0"><div class="seg">${Object.entries(SK).map(([q, v]) => `<button id="sk-${q}" data-act="skind" data-v="${q}" aria-pressed="${q === kind}">${v.name}</button>`).join('')}</div>`;
    if (!d) { main.innerHTML = `<div class="page" data-drop="sales">${head}</div><button type="button" class="drop" id="sdrop" data-act="picksales" style="min-height:200px">${k.name}の表をここに置く<small>Excel（.xlsx）・CSV</small></button><div class="sec"><h3>読める表</h3><ul class="notes" style="margin-top:0"><li>左に${k.who}、横に年か月が並ぶ表</li><li>日付・${k.who}・金額が1行ずつ並ぶ一覧</li><li>金額はこのブラウザの中だけに保存します。</li></ul></div></div>`; return; }
    const v = X.salesView(d, { ...o, line: o.line * 1e4 }), t = v.total, big = Math.max(1, ...v.rows.flatMap(r => r.s.map(Math.abs))), year = d.periods[0].length === 4;
    const spark = r => { const s = r.s.slice(-12), m = Math.max(1, ...s); return `<span class="spark" role="img" aria-label="${esc(s.map(q => X.man(q)).join('、'))}" title="${esc(s.map(q => X.man(q)).join(' → '))}">${s.map(q => `<i style="height:${Math.max(3, Math.round(Math.max(0, q) / m * 100))}%"></i>`).join('')}</span>`; };
    const li = r => `<li><div><b class="fig">${esc(r.name)}</b><span class="sp"></span>${spark(r)}<span class="fig">${r.d > 0 ? '+' : ''}${X.man(r.d)}</span></div><p>${r.notes.map(esc).join('。')}</p></li>`;
    const list = U.sall ? v.rows : v.rows.slice(0, 30);
    main.innerHTML = `<div class="page" data-drop="sales">${head}
      <div style="width:150px">${field('知らせる変化 倍', 'so-ratio', o.ratio, { set: 'sopt', k: 'ratio', min: 1.05, max: 10 })}</div>${kind === 'sale' ? `<div style="width:170px">${field('大口とする金額 万円', 'so-line', o.line, { set: 'sopt', k: 'line', min: 1, max: 9999999 })}</div>` : ''}${year ? `<div style="width:190px">${field(`${d.periods.at(-1)}年に入っている月数`, 'so-months', o.months, { set: 'sopt', k: 'months', min: 1, max: 12, int: 1 })}</div>` : ''}<span class="sp"></span><button class="btn" id="slcsv" data-act="salescsv">CSVに書き出す</button></div>
      <p class="sub">${esc(d.file)}　${esc(when(d.t))}に取り込み${d.unit > 1 ? `　単位は${{ 1000: '千円', 10000: '万円', 1000000: '百万円' }[d.unit]}として読みました` : ''}　${d.rows.length}社　比べた期間：${esc(v.label)}</p>
      <p style="margin:10px 0 22px"><b class="fig">全体　${X.man(t.cur)}</b>　${t.prev ? `前より${X.man(Math.abs(t.cur - t.prev))}${t.cur >= t.prev ? '多い' : '少ない'}（${t.cur >= t.prev ? '+' : ''}${pct(t.cur / t.prev - 1)}）` : ''}${v.season.length ? `<br>${v.season.map(s => `毎年${s.m}月は${s.up ? '多い' : '少ない'}（ふだんの月の${s.k.toFixed(1)}倍）`).join('　')}` : ''}</p>
      <div class="two"><section><h3>${k.grow}　<span class="sub" style="font-weight:400">${k.growsub}</span></h3>${v.grow.length ? `<ul class="why">${v.grow.slice(0, 5).map(li).join('')}</ul>` : '<p class="sub">知らせるほどの変化はありません。</p>'}</section><section><h3>${k.lose}</h3>${v.lose.length ? `<ul class="why">${v.lose.slice(0, 5).map(li).join('')}</ul>` : '<p class="sub">知らせるほどの変化はありません。</p>'}</section></div>
      <div class="sec"><h3>すべての${k.who}</h3><div class="scroll"><table><thead><tr><th>${k.who}</th><th class="n">前</th><th class="n">今</th><th class="n">増減</th><th class="n">倍率</th><th>動き</th><th>気づき</th></tr></thead><tbody>${list.map(r => `<tr><td><b>${esc(r.name)}</b></td><td class="n">${X.man(r.prev)}</td><td class="n fig">${X.man(r.cur)}</td><td class="n">${r.d > 0 ? '+' : ''}${X.man(r.d)}</td><td class="n">${r.x == null ? '' : r.x.toFixed(2)}</td><td>${spark(r)}</td><td><small>${r.notes.map(esc).join('<br>')}</small></td></tr>`).join('')}</tbody></table></div>${v.rows.length > 30 && !U.sall ? `<button class="btn" id="sall" data-act="salesall" style="margin-top:12px">残り${v.rows.length - 30}社も出す</button>` : ''}</div></div>`;
  };
  ACT.skind = t => { U.sk = t.dataset.v; U.sall = false; }; ACT.salesall = () => { U.sall = true; };
  ACT.picksales = () => { pickFile('sales', '.xlsx,.xlsm,.csv'); return STAY; };
  PICK.sales = async ([f]) => {
    const kind = U.sk || 'sale';
    if (f.size > 40e6) return toast('ファイルは40MBまでです'); toast('表を読んでいます', false, 60000);
    try { const j = await post('/api/sales', f); S.change(w => { w.sales[kind] = { ...j, file: f.name, t: new Date().toISOString() }; }); if (U.view === 'sales') refresh(draw); toast(`${j.rows.length}社、${j.periods.length}期間を読みました${j.lost ? `。金額を読めない行が${j.lost}行あります` : ''}`, true); }
    catch (e) { toast(e.message, false, 9000); }
  };
  SET.sopt = (k, i, v) => S.change(w => { w.sales.opt ||= {}; if (v == null) delete w.sales.opt[k]; else w.sales.opt[k] = v; });
  ACT.salescsv = () => { const kind = U.sk, d = S.work.sales[kind], o = { ratio: 1.5, line: 5000, months: 12, ...(S.work.sales.opt || {}) }, v = X.salesView(d, { ...o, line: o.line * 1e4 }); csv(SK[kind].name + 'の変化', [[SK[kind].who, '前 円', '今 円', '増減 円', '倍率', '気づき'], ...v.rows.map(r => [r.name, Math.round(r.prev), Math.round(r.cur), Math.round(r.d), r.x == null ? '' : r.x.toFixed(2), r.notes.join('。')])]); return STAY; };
  const cam = { stream: null, video: Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true }), id: '', list: [], err: '', refs: new Map(), last: null, busy: false }, LEVEL = [['easy', 'ゆるい'], ['mid', 'ふつう'], ['hard', 'きびしい']];
  const box = (id = U.insp) => S.work.inspect[id] || { refs: [], level: 'mid', log: [] }, edit = (fn, id = U.insp) => S.change(w => { const b = w.inspect[id] ||= { refs: [], level: 'mid', log: [] }; fn(b); });
  LEAVE.inspect = () => { if (cam.stream) cam.stream.getTracks().forEach(t => t.stop()); cam.stream = null; cam.video.srcObject = null; cam.last = null; };
  const photo = id => window.Share.photo(id);
  VIEW.inspect = () => {
    if (!U.insp || !entry(U.insp)) U.insp = entry(U.id) ? U.id : D0.items[0].code;
    const b = box(), e = entry(U.insp), r = cam.last, day = today(), td = b.log.filter(l => l.t.slice(0, 10) === day), pic = r && r.id === U.insp ? r : null;
    main.innerHTML = `<div class="page"><div class="phead"><div><h2>検品</h2><p class="sub">1回目に良品の写真を登録し、次からは同じ場所に置いて○×を出します。写真はこのブラウザの中だけに保存します。</p></div></div>
      <div class="tools" style="margin-top:0">${pickItem('品番', 'in-item', U.insp, { set: 'initem' })}${cam.list.length > 1 ? `<label class="f">カメラ<select id="in-cam" data-set="incam">${cam.list.map(c => `<option value="${esc(c.id)}" ${c.id === cam.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}<label class="f s">きびしさ<select id="in-level" data-set="inlevel">${LEVEL.map(([k, t]) => `<option value="${k}" ${k === b.level ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <div class="cam"><div><div class="stage" id="stage"></div><div class="btns" style="margin-top:12px"><button class="btn main" id="in-go" data-act="inspect" ${b.refs.length ? '' : 'disabled'}>検査する</button><button class="btn" id="in-ref" data-act="addref" ${b.refs.length >= 8 ? 'disabled' : ''}>良品として登録する</button><button class="btn" id="in-file" data-act="inspectfile">写真ファイルで検査する</button></div></div>
      <div><div class="verdict ${pic && !pic.ok ? 'ng' : ''}" role="status">${pic ? `<b>${pic.ok ? '◯' : '×'}</b><div><p>${esc(pic.msg)}</p><small>${pic.sub ? esc(pic.sub) : ''}</small></div>` : `<div><p>${b.refs.length ? '置いて「検査する」を押してください' : 'はじめに、良品の写真を登録してください'}</p><small>${b.refs.length ? 'スペースキーでも検査できます' : '3枚ほど、少しずつ置き直して撮ると安定します'}</small></div>`}</div>
        ${pic ? `<p style="margin-bottom:18px">${pic.ok ? '' : `<button class="btn" id="in-ok" data-act="wasok">本当は○（良品に加える）</button> `}<button class="x" id="in-clear" data-act="inclear">${pic.ok || !cam.stream ? '消す' : 'カメラに戻る'}</button></p>` : ''}
        <div class="form" style="grid-template-columns:1fr 1fr">${field('良品の重さ g', 'in-w0', b.w, { set: 'inw0', min: 0.1, max: 999999, hint: '入れると重さも見ます' })}${field('今回の重さ g', 'in-w1', U.inw, { set: 'inw1', min: 0.1, max: 999999 })}</div>
        <section style="margin-top:20px"><h3>良品の写真　${b.refs.length}枚</h3><ul class="shots">${b.refs.map((q, i) => `<li><img src="${photo(q)}" alt="良品${i + 1}枚目"><button class="x" id="in-x${i}" data-act="delref" data-i="${i}">外す</button></li>`).join('')}</ul></section>
        <section style="margin-top:22px"><h3>今日の結果</h3><p>${td.length ? `○ ${td.filter(l => l.ok).length}本　× ${td.filter(l => !l.ok).length}本　<button class="txt" id="in-csv" data-act="incsv">CSVに書き出す</button>` : '<span class="sub">まだありません</span>'}</p></section></div></div>
      <ul class="notes"><li>見つけるのは、部品の付け忘れ・形や向きの違いです。寸法は測りません。</li><li>カメラと明るさを固定し、品物を毎回同じ場所に置いてください。</li></ul></div>`;
    stage();
  };
  function stage() {
    const st = $('#stage'); if (!st) return; const b = box(), r = cam.last && cam.last.id === U.insp ? cam.last : null;
    if (r && !(r.ok && cam.stream)) { st.innerHTML = '<canvas id="shot"></canvas>'; const c = $('#shot'), g = c.getContext('2d'); c.width = r.pic.width; c.height = r.pic.height; g.drawImage(r.pic, 0, 0); g.strokeStyle = '#D95F12'; g.lineWidth = 4; const k = c.width / I.W; (r.boxes || []).forEach(q => { const p = 6 * k; g.strokeRect(q.x * k - p, q.y * k - p, q.w * k + 2 * p, q.h * k + 2 * p); }); return; }
    if (cam.stream) { st.innerHTML = b.refs.length ? `<img class="ghost" src="${photo(b.refs[0])}" alt="">` : ''; st.prepend(cam.video); cam.video.play().catch(() => {}); return; }
    st.innerHTML = `<p>${cam.err ? esc(cam.err) : 'カメラで写します'}<button class="btn" id="in-cam-on" data-act="camon">カメラを使う</button></p>`;
  }
  async function camOn(id) {
    try {
      if (cam.stream) cam.stream.getTracks().forEach(t => t.stop());
      if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'Far' });
      cam.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 960 }, ...(id ? { deviceId: { exact: id } } : {}) } }); cam.err = ''; cam.video.srcObject = cam.stream;
      cam.list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label || `カメラ${i + 1}` })); cam.id = cam.stream.getVideoTracks()[0].getSettings().deviceId || '';
      if (U.view !== 'inspect') LEAVE.inspect();
    } catch (e) { cam.stream = null; cam.err = e.name === 'Far' ? 'このPCのブラウザでは、カメラを使えません。写真ファイルで検査できます。カメラは、この画面を動かしているパソコンで使えます' : e.name === 'NotAllowedError' ? 'カメラの使用が許可されていません。ブラウザの設定で許可してください' : e.name === 'NotFoundError' ? 'カメラが見つかりません。写真ファイルでも検査できます' : 'カメラを開けませんでした。ほかのアプリが使っていないか確かめてください'; }
    if (U.view === 'inspect') refresh(draw);
  }
  ACT.camon = () => { camOn(); return STAY; }; SET.incam = (k, i, v) => { camOn(v); };
  function crop(src, w, h) { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const k = Math.max(640 / w, 480 / h); c.getContext('2d').drawImage(src, (640 - w * k) / 2, (480 - h * k) / 2, w * k, h * k); return c; }
  function toGray(c) { const s = document.createElement('canvas'); s.width = I.W; s.height = I.H; const g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, I.W, I.H); return I.prep(I.fromRGBA(g.getImageData(0, 0, I.W, I.H).data, I.W, I.H)); }
  const grab = () => { const v = cam.video; if (!cam.stream || !v.videoWidth) { toast('先に「カメラを使う」を押してください'); return null; } return crop(v, v.videoWidth, v.videoHeight); };
  const save = c => new Promise((ok, ng) => c.toBlob(b => post('/api/photo', new Blob([b])).then(j => ok(j.id), ng), 'image/jpeg', 0.9));
  async function refsOf(ids) { return Promise.all(ids.map(async id => { if (!cam.refs.has(id)) { const im = new Image(); im.src = photo(id); try { await im.decode(); } catch { throw new Error('良品の写真が見つかりません。登録し直してください'); } cam.refs.set(id, toGray(im)); } return cam.refs.get(id); })); }
  async function addRef(c, item = U.insp) { const id = await save(c); edit(b => { b.refs.push(id); delete b.noise; }, item); }
  async function check(c, id = U.insp) {
    if (cam.busy) return; cam.busy = true;
    try {
      const b = box(id), inw = U.inw, refs = await refsOf(b.refs); let k = b.noise; if (k == null) k = I.noise(refs);
      const r = I.judge(refs, toGray(c), b.level, k), wt = b.w && inw ? inw / b.w - 1 : null, heavy = wt != null && Math.abs(wt) > 0.03;
      const why = r.far ? '良品と大きく違います。品物か、置き方を確かめてください' : !r.ok ? `違う所が${r.blobs.length}か所あります` : heavy ? '見た目は同じですが、重さが違います' : '良品と同じです', ok = r.ok && !heavy;
      cam.last = { id, ok, pic: c, msg: why, sub: [wt == null ? '' : `重さ ${sign(inw - b.w)}g（${pct(wt)}）`].filter(Boolean).join('　'), boxes: r.far ? [] : r.blobs.map(q => back(q, r.at)) };
      const pid = ok ? null : await save(c); edit(q => { q.noise = k; q.log.push({ t: stamp(), ok, why, ...(wt == null ? {} : { w: inw }), ...(pid ? { pic: pid } : {}) }); if (q.log.length > 1000) q.log.splice(0, q.log.length - 1000); }, id);
      if (U.insp === id) U.inw = null; else toast(`${(entry(id) || {}).name || '前の品番'} の結果は ${ok ? '○' : '×'} でした`);
    } catch (e) { toast(e.message, false, 7000); } finally { cam.busy = false; if (U.view === 'inspect') refresh(draw); }
  }
  function back(q, at) { const a = at.deg * Math.PI / 180, cx = I.W / 2, cy = I.H / 2, u = q.x + q.w / 2 - cx - at.dx, v = q.y + q.h / 2 - cy - at.dy; return { x: Math.cos(a) * u + Math.sin(a) * v + cx - q.w / 2, y: -Math.sin(a) * u + Math.cos(a) * v + cy - q.h / 2, w: q.w, h: q.h }; }
  const stamp = () => { const d = new Date(); return `${today()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`; };
  ACT.inspect = () => { const c = grab(); if (c) check(c); return STAY; };
  ACT.addref = () => { if (!cam.stream) { cam.pickFor = U.insp; pickFile('ref', 'image/*', true); return STAY; } const c = grab(); if (!c) return STAY; cam.last = null; addRef(c).then(() => { refresh(draw); toast('良品として登録しました', true); }).catch(e => toast(e.message)); return STAY; };
  ACT.inspectfile = () => { if (!box().refs.length) { toast('先に良品の写真を登録してください'); return STAY; } cam.pickFor = U.insp; pickFile('shot', 'image/*'); return STAY; };
  const open = async f => { let b; try { b = await createImageBitmap(f); } catch { throw new Error('写真を開けませんでした。JPEGかPNGで選んでください'); } return crop(b, b.width, b.height); };
  PICK.ref = async fs => { const id = cam.pickFor || U.insp; try { for (const f of fs.slice(0, 8 - box(id).refs.length)) await addRef(await open(f), id); toast('良品として登録しました', true); } catch (e) { toast(e.message, false, 7000); } refresh(draw); };
  PICK.shot = async ([f]) => { const id = cam.pickFor || U.insp; try { await check(await open(f), id); } catch (e) { toast(e.message, false, 7000); } };
  ACT.wasok = () => { const c = cam.last.pic, id = cam.last.id; addRef(c, id).then(() => { edit(b => { const l = b.log[b.log.length - 1]; if (l) { l.ok = true; l.why = '人が○に直した'; } }, id); cam.last = null; refresh(draw); toast('良品に加えました。次から○になりやすくなります', false, 5000); }).catch(e => toast(e.message)); return STAY; };
  ACT.inclear = () => { cam.last = null; }; ACT.delref = t => { edit(b => { b.refs.splice(+t.dataset.i, 1); delete b.noise; }); toast('外しました', true); };
  ACT.incsv = () => { const e = entry(U.insp); csv(`検品_${e.name}`, [['日時', '結果', '内容', '重さ g'], ...box().log.map(l => [l.t.replace('T', ' '), l.ok ? '○' : '×', l.why, l.w ?? ''])]); return STAY; };
  SET.initem = (k, i, v) => { if (!v) return void (U.typed = null); const p = itemOf(v, 'in-item'); if (p.err) return p.err; U.insp = p.id; cam.last = null; U.inw = null; }; SET.inlevel = (k, i, v) => edit(b => { b.level = v; }); SET.inw0 = (k, i, v) => edit(b => { if (v == null) delete b.w; else b.w = v; }); SET.inw1 = (k, i, v) => { U.inw = v; };
  document.addEventListener('keydown', e => { if (U.view === 'inspect' && e.code === 'Space' && !/^(INPUT|SELECT|BUTTON|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); const b = $('#in-go'); if (b && !b.disabled) b.click(); } });
});
