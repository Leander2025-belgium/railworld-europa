import test from 'node:test'; import assert from 'node:assert/strict'; import WebSocket from 'ws';
import { startServer } from '../src/server.mjs';
const O = { origin: 'http://localhost:8080' };
const client = (port, opts = O) => new Promise((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/mp`, opts); const q = [], w = []; ws.on('message', d => { const m = JSON.parse(d); const i = w.findIndex(x => x.f(m)); if (i >= 0) w.splice(i, 1)[0].r(m); else q.push(m); });
  ws.next = (f = () => true, ms = 3000) => new Promise((r, j) => { const where = new Error().stack.split('\n')[2]; const i = q.findIndex(f); if (i >= 0) return r(q.splice(i, 1)[0]); const o = { f, r }; w.push(o); setTimeout(() => j(new Error('time-out ' + where + ' q=' + JSON.stringify(q).slice(0, 300))), ms); }); ws.j = (m) => ws.send(JSON.stringify(m)); ws.on('open', () => res(ws)); ws.on('error', rej); });
test('echte WebSocket-sessie: aanmaken, deelnemen, chat, start, treinsync, opnieuw verbinden, vreemde origin geweigerd', async () => {
  const S = await startServer({ port: 0, tick: 200, trains: new Map([['nmbs_m7', { vmax: 160 }]]) }); const p = S.port;
  try {
    await assert.rejects(client(p, { origin: 'https://evil.example' }));
    const a = await client(p); a.j({ t: 'create', name: 'Anna', cfg: { route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', time: 30000 } }); const wa = await a.next(m => m.t === 'welcome'); assert.ok(wa.code && wa.you.token);
    const b = await client(p); b.j({ t: 'join', code: wa.code, name: 'Bert' }); const wb = await b.next(m => m.t === 'welcome'); assert.equal(wb.players.length, 2); assert.ok(!JSON.stringify(wb.players).includes(wa.you.token), 'tokens van anderen worden nooit verstuurd');
    b.j({ t: 'ready', ready: true }); a.j({ t: 'chat', text: 'Goedemorgen' }); assert.equal((await b.next(m => m.t === 'chat')).text, 'Goedemorgen');
    a.j({ t: 'start' }); const st = await b.next(m => m.t === 'started'); assert.equal(st.cfg.route, 'oostende-brussel');
    a.j({ t: 'train', s: 1500, v: 0 }); assert.equal((await b.next(m => m.t === 'train')).s, 1500);
    assert.ok((await b.next(m => m.t === 'clock', 2000)).g >= 30000, 'serverklok wordt verspreid');
    b.close(); await new Promise(r => setTimeout(r, 150)); const b2 = await client(p); b2.j({ t: 'resume', code: wa.code, token: wb.you.token }); const w2 = await b2.next(m => m.t === 'welcome'); assert.equal(w2.status, 'running'); assert.equal(w2.train.s, 1500); assert.equal(w2.you.id, wb.you.id);
    const c = await client(p); c.send('{kapot'); assert.equal((await c.next(m => m.t === 'err')).code, 'json'); c.j({ t: 'train', s: 1, v: 1 }); assert.equal((await c.next(m => m.t === 'err')).code, 'auth');
    const big = await client(p); big.on('error', () => {}); const closed = new Promise(r => big.on('close', (code) => r(code))); big.send('x'.repeat(10000)); assert.equal(await closed, 1009, 'te groot bericht → verbinding gesloten');
    const h = await (await fetch(`http://127.0.0.1:${p}/health`)).json(); assert.equal(h.sessions, 1); assert.equal(h.running, 1); assert.ok(h.players >= 2 && h.version);
    assert.ok(!JSON.stringify(h).includes(wa.code) && !JSON.stringify(h).includes('Anna'), '/health toont geen sessiecodes of namen');
    a.close(); b2.close(); c.close();
  } finally { await S.close(); }
});
test('twee sessies tegelijk storen elkaar niet (spelers-id\'s zijn per sessie)', async () => {
  const S = await startServer({ port: 0, tick: 60000 }); const p = S.port;
  try { const mk = async (n) => { const a = await client(p); a.j({ t: 'create', name: 'H' + n, cfg: { route: 'r', trainId: 't', from: 'f' } }); const w = await a.next(m => m.t === 'welcome'); const b = await client(p); b.j({ t: 'join', code: w.code, name: 'B' + n }); await b.next(m => m.t === 'welcome'); return { a, b, w }; };
    const x = await mk(1), y = await mk(2); assert.equal(x.w.you.id, y.w.you.id, 'zelfde id p1 in beide sessies');
    let xClosed = false; x.a.on('close', () => { xClosed = true; }); x.a.j({ t: 'chat', text: 'in sessie 1' }); y.a.j({ t: 'chat', text: 'in sessie 2' });
    assert.equal((await x.b.next(m => m.t === 'chat')).text, 'in sessie 1'); assert.equal((await y.b.next(m => m.t === 'chat')).text, 'in sessie 2'); assert.equal(xClosed, false);
    for (const c of [x.a, x.b, y.a, y.b]) c.close(); } finally { await S.close(); } });

test('9.7: per-IP-limiet achter nginx telt X-Real-IP alleen met trustProxy', async () => {
  const open = (p, ip) => new Promise((res) => { const ws = new WebSocket(`ws://127.0.0.1:${p}/mp`, { origin: 'http://localhost:8080', headers: { 'x-real-ip': ip } }); ws.on('open', () => res({ ok: true, ws })); ws.on('error', () => res({ ok: false })); });
  const S = await startServer({ port: 0, perIp: 2, trustProxy: true }); const all = [];
  try {
    for (const ip of ['198.51.100.1', '198.51.100.1']) { const r = await open(S.port, ip); assert.ok(r.ok); all.push(r.ws); }
    assert.equal((await open(S.port, '198.51.100.1')).ok, false, 'derde verbinding van hetzelfde echte IP geweigerd');
    const r = await open(S.port, '198.51.100.2'); assert.ok(r.ok, 'ander echt IP mag (niet geblokkeerd door het nginx-IP)'); all.push(r.ws);
  } finally { all.forEach(w => w.terminate()); await S.close(); }
  const T = await startServer({ port: 0, perIp: 2 }); const b = [];
  try { for (const ip of ['198.51.100.3', '198.51.100.4']) { const r = await open(T.port, ip); assert.ok(r.ok); b.push(r.ws); }
    assert.equal((await open(T.port, '198.51.100.5')).ok, false, 'zonder trustProxy wordt de header genegeerd (spoofing heeft geen effect)');
  } finally { b.forEach(w => w.terminate()); await T.close(); }
});
