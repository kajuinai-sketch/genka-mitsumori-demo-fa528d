(function (root) {
  'use strict';
  const EMPTY = { rev: 0, picks: {}, asks: {}, items: [], quotes: [], table: {}, spec: {}, drawings: {}, prices: { parts: {}, pipes: {}, rates: {} }, log: [], rules: {}, lots: {}, deals: [], reads: [], partInfo: {}, partNo: {}, sales: {}, inspect: {}, arr: {}, senders: {}, meas: {}, places: null, plans: {}, make: {}, actuals: [], master: {} };
  const M = root.Merge, Store = { work: null, status: 'saved', at: null, me: null, share: false, here: [], keep: null, aside: 0, lost: [], onStatus: () => {}, onChange: () => {}, onSync: () => {}, onLost: () => {}, busy: () => false, where: () => '', undoStack: [], fresh: false, leaving: false };
  const tag = [...crypto.getRandomValues(new Uint8Array(6))].map(n => 'abcdefghijkmnpqrstuvwxyz'[n % 24]).join('');
  let base = null, snap = null, seen = 0, queue = [], got = [], num = 0, count = 0, timer = null, busy = false, poller = null, fails = 0;
  const set = s => { Store.status = s; if (s === 'saved') Store.at = new Date(); Store.onStatus(); };
  const full = d => { const { rev, seq, ...w } = d; return { ...structuredClone(EMPTY), ...w, rev: 0 }; };
  async function call(url, o) {
    const r = await fetch(url, o); if (r.status === 401) { Store.leaving = true; location.href = '/login'; await new Promise(() => {}); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || '読み込めません'), { status: r.status }); return j;
  }
  const know = j => { ['me', 'share', 'here', 'keep', 'aside'].forEach(k => { if (k in j) Store[k] = j[k]; }); };
  Store.load = async () => {
    const j = await call('/api/work'); know(j); base = full(j.work); seen = j.rev; Store.work = M.copy(base); snap = M.copy(base); poll(4000);
  };
  function add(ops, label, undoable) { const g = { n: ++num, ops, ...(label ? { label } : {}) }; queue.push(g); if (undoable) { Store.undoStack.push(g); if (Store.undoStack.length > 60) Store.undoStack.shift(); } set('saving'); clearTimeout(timer); timer = setTimeout(send, 350); return g; }
  const pack = () => JSON.stringify({ cid: tag, rev: seen, at: Store.where(), groups: queue }, (k, v) => typeof v === 'string' && v.toWellFormed ? v.toWellFormed() : v);
  async function send() {
    clearTimeout(timer); timer = null; if (busy || !queue.length) return; busy = true; const last = queue[queue.length - 1].n;
    try { const j = await call('/api/patch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: pack() }); queue = queue.filter(g => g.n > last); fails = 0; take(j); if (!queue.length) set('saved'); }
    catch (e) { fails++; Store.why = e.status && e.status < 500 ? e.message : ''; set('error'); timer = setTimeout(send, Math.min(30000, 3000 * fails)); }
    finally { busy = false; if (queue.length && !timer) send(); }
  }
  function take(j) {
    know(j); if (j.full) got.push({ full: full(j.full) }); (j.log || []).forEach(l => got.push(l)); if (j.rev != null) seen = j.rev;
    (j.lost || []).forEach(l => { Store.undoStack = Store.undoStack.filter(g => g.n !== l.n); got.push({ lost: l }); }); merge();
  }
  let again = null;
  function merge() {
    clearTimeout(again); if (!got.length) return Store.onSync(false); const other = got.some(l => l.full || l.lost || l.cid !== tag);
    if (other && Store.busy()) { again = setTimeout(merge, 400); return Store.onSync(false); }
    const lost = []; got.forEach(l => { if (l.full) base = l.full; else if (l.lost) lost.push(l.lost); else M.apply(base, l.ops); }); got = [];
    if (other) { const w = M.copy(base); queue.forEach(g => M.apply(w, g.ops)); Store.work = w; snap = M.copy(w); }
    if (lost.length) Store.lost.push(...lost); Store.onSync(other); if (lost.length) Store.onLost();
  }
  async function poll(ms) {
    clearTimeout(poller); if (ms) { poller = setTimeout(poll, ms); return; }
    if (!busy) try { const r = seen, j = await call(`/api/changes?rev=${r}&cid=${tag}&at=${encodeURIComponent(Store.where())}`); if (!busy && r === seen) take(j); if (Store.off) { Store.off = false; Store.onStatus(); } } catch { if (!Store.off) { Store.off = true; Store.onStatus(); } }
    poller = setTimeout(poll, document.hidden ? 20000 : 2500);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && base) poll(); });
  Store.change = (fn, label) => {
    fn(Store.work); const now = M.copy(Store.work), ops = M.diff(snap, now); if (!ops.length) return false;
    snap = now; add(ops, label, true); Store.fresh = true; setTimeout(() => { Store.fresh = false; });
    Store.onChange(); return true;
  };
  Store.undo = () => {
    const g = Store.undoStack.pop(); if (!g) return false; const ops = M.back(g.ops); if (M.apply(Store.work, ops)) return 'taken';
    snap = M.copy(Store.work); add(ops, g.label ? g.label + 'を元に戻す' : '元に戻す'); return true;
  };
  Store.force = l => Store.change(w => { l.ops.forEach(o => { if ('add' in o || 'del' in o) return void M.apply(w, [o]); const a = M.at(w, o.p), q = { ...o }; if (a === undefined) delete q.a; else q.a = a; M.apply(w, [q]); }); });
  Store.nextId = p => p + tag + (++count);
  addEventListener('pagehide', () => { if (Store.leaving || !queue.length || busy) return; clearTimeout(timer); const b = pack(); fetch('/api/patch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b, keepalive: new Blob([b]).size < 63000 }).catch(() => {}); });
  addEventListener('beforeunload', e => { if (!Store.leaving && Store.status !== 'saved') e.preventDefault(); });
  Store.flush = async () => { while (queue.length) { await send(); await new Promise(r => setTimeout(r, 50)); if (Store.status === 'error') return false; } return true; };
  Store.pull = () => poll();
  root.Store = Store;
})(window);
