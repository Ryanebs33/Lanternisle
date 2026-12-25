// Lantern Isle online rooms (Vercel function + Upstash Redis). One Redis hash per room.
// Fields: meta (JSON), p:<uid> (a seat), s<rev> (a game state), b:<auction>-<seat> (a sealed bid).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 7 * 86400;

async function R(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd.map(String)) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const parse = v => { try { return JSON.parse(v); } catch { return null; } };
const fail = (res, status, code, say) => res.status(status).json({ ok: false, code, say });
const okCode = c => /^[A-Z]{4}$/.test(String(c)), okUid = u => /^m[a-z0-9]{4,12}$/.test(String(u));
const LENS = ['quick', 'standard', 'long'], LEVELS = ['easy', 'medium', 'hard'];
const bots = b => (Array.isArray(b) ? b : []).filter(x => LEVELS.includes(x)).slice(0, 4);

async function load(code) {
  const flat = await R('HGETALL', 'li:room:' + code);
  if (!flat || !flat.length) return null;
  const o = { meta: null, seats: [], rev: 0, s: null, bids: {} }; let auc = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const k = flat[i], v = flat[i + 1];
    if (k === 'meta') o.meta = parse(v);
    else if (k.startsWith('p:')) o.seats.push({ uid: k.slice(2), ...parse(v) });
    else if (k.startsWith('b:')) { o.bids[k.slice(2)] = +v; auc = Math.max(auc, parseInt(k.slice(2))); }
    else if (/^s\d+$/.test(k) && +k.slice(1) > o.rev) { o.rev = +k.slice(1); o.s = v; }
  }
  for (const k in o.bids) if (parseInt(k) !== auc) delete o.bids[k];
  // Amounts stay sealed until every bid for this cargo is in.
  if (o.meta && Object.keys(o.bids).length < (o.meta.n || 9) - 1) for (const k in o.bids) o.bids[k] = null;
  return o.meta ? o : null;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return fail(res, 503, 'no_db', 'Online play is not switched on yet: the storage still needs connecting.');
  try {
    if (req.method === 'GET') {
      if (req.query.ping) return res.status(200).json({ ok: true, db: (await R('PING')) === 'PONG' });
      const code = String(req.query.code || '');
      if (!okCode(code)) return fail(res, 400, 'bad', 'A room code is four letters.');
      const o = await load(code);
      if (!o) return res.status(200).json({ ok: true, exists: false });
      return res.status(200).json({ ok: true, exists: true, meta: o.meta, seats: o.seats, bids: o.bids, rev: o.rev, s: o.rev > (+req.query.rev || 0) ? o.s : undefined });
    }
    if (req.method !== 'POST') return fail(res, 405, 'bad', 'That request is not allowed.');
    const b = (typeof req.body === 'string' ? parse(req.body) : req.body) || {}, key = 'li:room:' + b.code;
    if (!okCode(b.code) || !okUid(b.uid)) return fail(res, 400, 'bad', 'That request was not understood.');
    if (b.op === 'new') {
      const made = await R('HSETNX', key, 'meta', JSON.stringify({ host: b.uid, len: LENS.includes(b.len) ? b.len : 'quick', bots: [], stage: 'lobby' }));
      if (!made) return fail(res, 409, 'taken', 'That code is in use. Create the room again.');
      await R('EXPIRE', key, TTL);
      return res.status(200).json({ ok: true });
    }
    const o = await load(b.code);
    if (!o) return fail(res, 404, 'gone', 'That room is gone.');
    const seated = o.seats.some(p => p.uid === b.uid);
    if (b.op === 'sit') {
      if (o.meta.stage !== 'lobby') return fail(res, 409, 'started', 'That game has already started.');
      if (!seated && o.seats.length + o.meta.bots.length >= 5) return fail(res, 409, 'full', 'That room is full.');
      await R('HSET', key, 'p:' + b.uid, JSON.stringify({ name: String(b.name || 'Captain').slice(0, 14), bird: (Math.abs(b.bird | 0)) % 5, t: Date.now() }));
      return res.status(200).json({ ok: true });
    }
    if (!seated) return fail(res, 403, 'seat', 'You do not have a seat in this room.');
    if (b.op === 'lobby') {
      if (o.meta.host !== b.uid || o.meta.stage !== 'lobby') return fail(res, 403, 'host', 'Only the host can change the room.');
      if (b.bots) o.meta.bots = bots(b.bots).slice(0, 5 - o.seats.length);
      if (LENS.includes(b.len)) o.meta.len = b.len;
      await R('HSET', key, 'meta', JSON.stringify(o.meta));
      return res.status(200).json({ ok: true });
    }
    if (b.op === 'state') {
      const rev = Math.floor(+b.rev), T = typeof b.s === 'string' && b.s.length < 40000 ? parse(b.s) : null;
      if (!(rev > 0 && rev < 1e6) || !T || !Array.isArray(T.players) || T.players.length < 3 || T.players.length > 5) return fail(res, 400, 'bad', 'That move could not be saved.');
      if (o.meta.stage === 'lobby' && o.meta.host !== b.uid) return fail(res, 403, 'host', 'Only the host can start the game.');
      // Writing the state only if this revision is new means two devices can never overwrite each other.
      if (rev <= o.rev || !(await R('HSETNX', key, 's' + rev, b.s))) return fail(res, 409, 'conflict', 'Another move arrived first.');
      if (o.meta.stage === 'lobby') { o.meta.stage = 'play'; o.meta.n = T.players.length; await R('HSET', key, 'meta', JSON.stringify(o.meta)); }
      if (o.rev) await R('HDEL', key, 's' + o.rev);
      await R('EXPIRE', key, TTL);
      return res.status(200).json({ ok: true });
    }
    if (b.op === 'bid') {
      if (!/^\d{1,4}-[0-4]$/.test(String(b.key)) || !Number.isInteger(b.b) || b.b < 0 || b.b > 999) return fail(res, 400, 'bad', 'That bid could not be read.');
      await R('HSETNX', key, 'b:' + b.key, b.b);
      return res.status(200).json({ ok: true });
    }
    return fail(res, 400, 'bad', 'That request was not understood.');
  } catch (e) {
    console.error(e);
    return fail(res, 500, 'server', 'The harbour server had a problem. Try again in a moment.');
  }
};
