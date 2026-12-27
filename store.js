(function (root) {
  'use strict';
  const EMPTY = { rev: 0, picks: {}, asks: {}, items: [], quotes: [], table: {}, spec: {}, drawings: {}, prices: { parts: {}, pipes: {}, rates: {} }, log: [], rules: {}, lots: {}, deals: [], reads: [], partInfo: {}, partNo: {}, sales: {}, inspect: {}, arr: {}, senders: {}, meas: {}, places: null, plans: {}, make: {}, actuals: [], seq: 0 };
  const Store = { work: null, status: 'saved', at: null, onStatus: () => {}, onChange: () => {}, undoStack: [], fresh: false, leaving: false };
  let timer = null, busy = false, dirty = false;
  const set = s => { Store.status = s; if (s === 'saved') Store.at = new Date(); Store.onStatus(); };
  Store.load = async () => {
    const r = await fetch('/api/work'); if (!r.ok) throw new Error((await r.json()).error || '読み込めません');
    Store.work = { ...structuredClone(EMPTY), ...(await r.json()) };
  };
  async function send() {
    if (busy) { dirty = true; return; }
    busy = true; dirty = false;
    try {
      const r = await fetch('/api/work', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Store.work) });
      if (r.status === 409) { set('conflict'); return; }
      if (!r.ok) throw 0;
      Store.work.rev = (await r.json()).rev; if (!dirty) set('saved');
    } catch { set('error'); timer = setTimeout(send, 5000); }
    finally { busy = false; if (dirty && Store.status !== 'conflict') send(); }
  }
  const queue = () => { if (Store.status === 'conflict') return; set('saving'); clearTimeout(timer); timer = setTimeout(send, 350); };
  Store.change = fn => {
    const before = JSON.stringify({ ...Store.work, rev: 0 }); fn(Store.work);
    if (JSON.stringify({ ...Store.work, rev: 0 }) === before) return false;
    Store.undoStack.push(before); if (Store.undoStack.length > 60) Store.undoStack.shift();
    Store.fresh = true; setTimeout(() => { Store.fresh = false; });
    Store.onChange(); queue(); return true;
  };
  Store.undo = () => {
    const b = Store.undoStack.pop(); if (!b) return false;
    Store.work = { ...JSON.parse(b), rev: Store.work.rev }; queue(); return true;
  };
  Store.nextId = p => p + (++Store.work.seq);
  addEventListener('pagehide', () => { if (!timer || Store.status !== 'saving' || busy) return; clearTimeout(timer); const b = JSON.stringify(Store.work); fetch('/api/work', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b, keepalive: new Blob([b]).size < 63000 }).catch(() => {}); });
  addEventListener('beforeunload', e => { if (!Store.leaving && Store.status !== 'saved') e.preventDefault(); });
  root.Store = Store;
})(window);
