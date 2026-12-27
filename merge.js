(function (root) {
  'use strict';
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x), idOf = x => obj(x) ? x.id ?? x.lid : undefined, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const uniq = l => new Set(l).size === l.length, keyed = l => { const k = l.map(idOf); return k.every(i => typeof i === 'string' && i) && uniq(k); }, words = l => l.every(s => typeof s === 'string') && uniq(l);
  function eq(a, b) {
    if (a === b) return true; if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) return a.length === b.length && (a.every((v, i) => eq(v, b[i])) || (words(a) && words(b) && a.every(s => b.includes(s))) || (a.length > 0 && keyed(a) && keyed(b) && a.every(x => { const y = b.find(q => idOf(q) === idOf(x)); return y !== undefined && eq(x, y); })));
    const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(i => has(b, i) && eq(a[i], b[i]));
  }
  const op = (p, a, b, f) => ({ p, ...(a === undefined ? {} : { a }), ...(b === undefined ? {} : { b }), ...(f === undefined ? {} : { f }) });
  function diff(a, b, p = [], out = []) {
    if (a === b) return out;
    if (obj(a) && obj(b)) { for (const k of Object.keys(a)) if (!has(b, k)) out.push(op([...p, k], a[k])); for (const k of Object.keys(b)) if (!has(a, k)) out.push(op([...p, k], undefined, b[k])); else diff(a[k], b[k], [...p, k], out); return out; }
    if (Array.isArray(a) && Array.isArray(b)) {
      if (keyed(a) && keyed(b)) {
        const A = new Map(a.map(x => [idOf(x), x])), B = new Set(b.map(idOf));
        a.forEach((x, i) => { if (!B.has(idOf(x))) out.push(op([...p, [idOf(x)]], x, undefined, i ? idOf(a[i - 1]) : null)); });
        b.forEach((x, i) => { const k = idOf(x); if (A.has(k)) diff(A.get(k), x, [...p, [k]], out); else out.push(op([...p, [k]], undefined, x, i ? idOf(b[i - 1]) : null)); }); return out;
      }
      if (words(a) && words(b)) { a.forEach(s => { if (!b.includes(s)) out.push({ p, del: s }); }); b.forEach(s => { if (!a.includes(s)) out.push({ p, add: s }); }); return out; }
    }
    if (!eq(a, b)) out.push(op(p, a, b)); return out;
  }
  const back = ops => ops.slice().reverse().map(o => 'add' in o ? { p: o.p, del: o.add } : 'del' in o ? { p: o.p, add: o.del } : op(o.p, o.b, o.a, o.f));
  function apply(doc, ops) {
    const undo = [], set = (o, k, v) => { const had = has(o, k), old = o[k]; undo.push(() => { if (had) o[k] = old; else delete o[k]; }); if (v === undefined) delete o[k]; else o[k] = copy(v); };
    const ins = (l, i, v) => { l.splice(i, 0, copy(v)); undo.push(() => l.splice(i, 1)); }, rem = (l, i) => { const [v] = l.splice(i, 1); undo.push(() => l.splice(i, 0, v)); };
    const step = (o, k) => Array.isArray(k) ? (Array.isArray(o) ? o.find(x => idOf(x) === k[0]) : undefined) : obj(o) && has(o, k) ? o[k] : undefined;
    function walk(p, last) { let o = doc; for (let i = 0; i < p.length; i++) { let n = step(o, p[i]); if (n === undefined) { if (Array.isArray(p[i]) || !obj(o) || Array.isArray(i + 1 < p.length ? p[i + 1] : last)) return undefined; set(o, p[i], {}); n = o[p[i]]; } o = n; } return o; }
    function join(cur, b, put) {
      if (obj(cur) && obj(b)) return Object.keys(b).every(k => one(has(cur, k) ? cur[k] : undefined, undefined, b[k], v => set(cur, k, v)));
      if (Array.isArray(cur) && Array.isArray(b)) {
        if (keyed(cur) && keyed(b)) return b.every(x => { const c = cur.find(q => idOf(q) === idOf(x)); if (c === undefined) { ins(cur, cur.length, x); return true; } return join(c, x) || eq(c, x); });
        if (words(cur) && words(b)) { b.forEach(s => { if (!cur.includes(s)) ins(cur, cur.length, s); }); return true; }
      }
      return false;
    }
    function one(cur, a, b, put, row) {
      if (cur === undefined ? a === undefined : a !== undefined && eq(cur, a)) { if (!(cur === undefined && b === undefined)) put(b); return true; }
      if (cur === undefined ? b === undefined : b !== undefined && eq(cur, b)) return true;
      if (a === undefined && cur !== undefined) return join(cur, b);
      if (b === undefined && !row && obj(a) && obj(cur)) { if (!Object.keys(a).every(k => one(has(cur, k) ? cur[k] : undefined, a[k], undefined, v => set(cur, k, v)))) return false; if (!Object.keys(cur).length) put(undefined); return true; }
      return false;
    }
    for (const o of ops) {
      let ok = false;
      if ('add' in o || 'del' in o) {
        const k = o.p[o.p.length - 1], q = walk(o.p.slice(0, -1), k); let l = q === undefined ? undefined : step(q, k);
        if (l === undefined && 'del' in o) ok = q !== undefined; else if (q !== undefined) { if (l === undefined && !Array.isArray(k)) { set(q, k, []); l = q[k]; } if (Array.isArray(l) && words(l)) { ok = true; if ('add' in o) { if (!l.includes(o.add)) ins(l, l.length, o.add); } else if (l.includes(o.del)) rem(l, l.indexOf(o.del)); } }
      } else {
        const k = o.p[o.p.length - 1], q = walk(o.p.slice(0, -1), k);
        if (Array.isArray(k)) {
          if (Array.isArray(q)) { const at = q.findIndex(x => idOf(x) === k[0]); ok = one(at < 0 ? undefined : q[at], o.a, o.b, v => { if (v === undefined) return rem(q, at); if (at >= 0) { rem(q, at); return ins(q, at, v); } const j = o.f == null ? 0 : q.findIndex(x => idOf(x) === o.f) + 1; ins(q, o.f != null && !j ? q.length : j, v); }, true); }
        } else if (obj(q)) ok = one(has(q, k) ? q[k] : undefined, o.a, o.b, v => set(q, k, v));
      }
      if (!ok) { undo.reverse().forEach(f => f()); return o; }
    }
    return null;
  }
  const copy = v => v !== null && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
  const at = (doc, p) => p.reduce((o, k) => o === undefined || o === null ? undefined : Array.isArray(k) ? (Array.isArray(o) ? o.find(x => idOf(x) === k[0]) : undefined) : obj(o) && has(o, k) ? o[k] : undefined, doc);
  root.Merge = { diff, apply, back, eq, copy, at, idOf };
  if (typeof module !== 'undefined') module.exports = root.Merge;
})(typeof window !== 'undefined' ? window : globalThis);
