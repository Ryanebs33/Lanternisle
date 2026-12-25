// Online rooms for the Vercel site. It offers the page the same small document store the game uses elsewhere,
// backed by /api/room and refreshed by polling.
self.LIdb = (() => {
  const uid = () => { try { return JSON.parse(localStorage.getItem('li-uid')); } catch { return null; } };
  const call = async (q, body) => {
    let r, j;
    try {
      r = await fetch('/api/room' + q, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: me, ...body }) } : { cache: 'no-store' });
      j = await r.json();
    } catch { throw { code: 'offline', say: 'The room could not be reached. Check your connection and try again.' }; }
    if (!j.ok) throw j;
    return j;
  };
  let me = null, code = null, last = null, state = { rev: 0, s: null }, subs = [], timer = 0, busy = false;
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => v, metadata: { fromCache: false } });
  const list = docs => ({ docs, size: docs.length });
  const roomOf = j => j.exists ? { ...j.meta, rev: state.rev, s: state.s } : undefined;
  const seatsOf = j => list((j.seats || []).map(p => snap(p.uid, p)));
  const bidsOf = j => list(Object.keys(j.bids || {}).map(k => snap(k, { b: j.bids[k] })));
  const pull = async c => { const j = await call(`?code=${c}&rev=${c === code ? state.rev : 0}`); if (c === code && j.s && j.rev > state.rev) state = { rev: j.rev, s: j.s }; return j; };
  const emit = force => subs.slice().forEach(x => { const v = x.view(last), k = JSON.stringify(v.docs ? v.docs.map(d => [d.id, d.data()]) : v.data() || 0); if (force || k !== x.k) { x.k = k; x.cb(v); } });
  async function poll(force) {
    clearTimeout(timer); if (!subs.length) return;
    if (!busy) { busy = true; try { last = await pull(code); busy = false; emit(force); } catch { } busy = false; }
    clearTimeout(timer); if (subs.length) timer = setTimeout(poll, document.hidden ? 15000 : 1500);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  const watch = (c, view, cb) => {
    if (c !== code) { code = c; last = null; state = { rev: 0, s: null }; }
    const x = { view, cb, k: null }; subs.push(x); clearTimeout(timer); timer = setTimeout(poll, 0);
    return () => { subs = subs.filter(y => y !== x); };
  };
  const send = async body => { me = me || uid(); await call('', body); clearTimeout(timer); timer = setTimeout(poll, 50); };
  return {
    refresh() { state = { rev: 0, s: null }; poll(true); },
    doc(path) {
      const [, c, kind, id] = path.split('/');
      if (kind === 'seats') return { set: v => send({ op: 'sit', code: c, name: v.name, bird: v.bird }) };
      if (kind === 'bids') return { set: v => send({ op: 'bid', code: c, key: id, b: v.b }) };
      return {
        get: async () => { const j = await call('?code=' + c); return snap(c, j.exists ? j.meta : undefined); },
        set: v => send({ op: 'new', code: c, len: v.len }),
        update: v => send(v.s ? { op: 'state', code: c, rev: v.rev, s: v.s } : { op: 'lobby', code: c, bots: v.bots, len: v.len }),
        onSnapshot: cb => watch(c, j => snap(c, roomOf(j)), cb),
      };
    },
    collection(path) {
      const [, c, kind] = path.split('/'), view = kind === 'seats' ? seatsOf : bidsOf;
      return { get: async () => view(await call('?code=' + c)), onSnapshot: cb => watch(c, view, cb) };
    },
  };
})();
