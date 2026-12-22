// 9.7.1 Multiplayer stability 1.1 (test 15): echte server + echte spelclient (src/net/mpClient.js) achter een netwerkproxy die
// vertraging met jitter toevoegt en volledige netwerkonderbrekingen nabootst (TCP kent geen losse pakketverliezen: verlies uit zich
// als vertraging of als een verbroken verbinding). Controleert: volgorde blijft behouden, de client verbindt zelf opnieuw met
// oplopende wachttijd, hervat met dezelfde speler en krijgt de actuele treinstand (sync), ook na herhaaldelijk wegvallen.
// Lokaal/loopback — dit zegt niets over capaciteit of echte internetverbindingen.
import test from 'node:test'; import assert from 'node:assert/strict'; import net from 'node:net'; import WS from 'ws';
import { startServer } from '../src/server.mjs';

function lossyProxy(target, { base = 120, jitter = 100 } = {}) {
  const socks = new Set(); let downUntil = 0, holeUntil = 0; const stats = { conns: 0, refused: 0, chunks: 0, dropped: 0 };
  const pipe = (from, to) => { let last = 0; from.on('data', (d) => { stats.chunks++; if (Date.now() < holeUntil) { stats.dropped++; return; } const at = Math.max(last, Date.now() + base + Math.random() * jitter); last = at; setTimeout(() => { if (!to.destroyed) to.write(d); }, at - Date.now()); }); };
  const srv = net.createServer((c) => { if (Date.now() < downUntil) { stats.refused++; return c.destroy(); } stats.conns++; const s = net.connect(target, '127.0.0.1'); socks.add(c); socks.add(s);
    pipe(c, s); pipe(s, c); const kill = () => { c.destroy(); s.destroy(); socks.delete(c); socks.delete(s); }; c.on('close', kill); s.on('close', () => { if (Date.now() < holeUntil) return; /* stil gat: het sluiten bereikt de client niet */ kill(); }); c.on('error', (e) => { if (process.env.DBG) console.error('c-err', e.message); kill(); }); s.on('error', (e) => { if (process.env.DBG) console.error('s-err', e.message); kill(); }); });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ port: srv.address().port, stats, blackhole(ms) { holeUntil = Date.now() + ms; }, outage(ms) { downUntil = Date.now() + ms; for (const k of socks) k.destroy(); socks.clear(); }, close: () => new Promise(q => { for (const k of socks) k.destroy(); srv.close(q); }) })));
}
const until = async (f, ms, what) => { if (process.env.DBG) console.error('wacht:', what); const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await new Promise(r => setTimeout(r, 50)); } throw new Error('time-out: ' + what); };

test('9.7.1 MP 1.1: vertraging + jitter, herhaalde onderbrekingen, automatisch hervatten met actuele treinstand', { timeout: 60000 }, async () => {
  const S = await startServer({ port: 0, tick: 1000 /* = ook hartslaginterval; moet ruim boven de RTT liggen (productie 5 s) */, trains: new Map([['nmbs_m7', { vmax: 160 }]]) }); const P = await lossyProxy(S.port);
  // de spelclient gebruikt de standaard WebSocket-API; in Node met de ws-bibliotheek en een toegelaten origin
  globalThis.WebSocket = class extends WS { constructor(u) { super(u, { origin: 'http://localhost:8080' }); } };
  const { MpClient } = await import('../../src/net/mpClient.js');
  try {
    const A = new MpClient(`ws://127.0.0.1:${S.port}/mp`), B = new MpClient(`ws://127.0.0.1:${P.port}/mp`);
    const wa = await A.create('Anna', { route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', time: 30000 }); const wb = await B.join(wa.code, 'Bert'); const meB = wb.you.id;
    const seen = []; let resumed = 0, lastWelcome = null; B.on('train', (m) => seen.push(m.s)); B.on('resumed', (m) => { resumed++; lastWelcome = m; });
    let started = false; B.on('started', () => { started = true; });
    B.send({ t: 'ready', ready: true }); await until(() => A.lobby?.players?.find(p => p.id === meB)?.ready, 5000, 'gereed via vertraagde verbinding');
    A.send({ t: 'start' }); await until(() => started, 5000, 'start ontvangen');
    let s = 1000; const drive = setInterval(() => { s += 25; A.send({ t: 'train', s, v: 25 }); }, 100);
    await until(() => seen.length >= 15, 8000, 'treinupdates via vertraagde verbinding');
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1], 'volgorde behouden ondanks jitter');
    // drie onderbrekingen na elkaar (1,5 s, 2,5 s, 0,5 s)
    for (const [k, ms] of [[1, 1500], [2, 2500], [3, 500]]) {
      P.outage(ms); await until(() => B.state === 'reconnecting' || B.state === 'offline', 3000, 'onderbreking ' + k + ' gedetecteerd');
      await until(() => resumed >= k && B.state === 'online', 20000, 'hervat na onderbreking ' + k);
      assert.equal(lastWelcome.you.id, meB, 'zelfde speler na hervatten'); assert.equal(lastWelcome.status, 'running');
      assert.ok(Math.abs(lastWelcome.train.s - s) <= 25 * 12, `treinstand gesynchroniseerd (${lastWelcome.train.s} vs ${s})`);
      const n0 = seen.length; await until(() => seen.length > n0 + 5, 5000, 'updates na hervatten'); assert.ok(seen.at(-1) >= lastWelcome.train.s);
    }
    assert.equal(B.retry, 0, 'wachttijd teruggezet na geslaagd hervatten'); assert.ok(P.stats.refused >= 1, 'pogingen tijdens de onderbreking geweigerd (echte backoff)');
    // chat werkt weer in beide richtingen
    const got = new Promise(r => B.on('chat', (m) => r(m.text))); A.send({ t: 'chat', text: 'weer verbonden?' }); assert.equal(await got, 'weer verbonden?');
    const h = await (await fetch(`http://127.0.0.1:${S.port}/health`)).json(); assert.equal(h.sessions, 1); assert.equal(h.players, 2);
    clearInterval(drive); A.leave(); B.leave();
  } finally { await P.close(); await S.close(); delete globalThis.WebSocket; }
});

test('9.7.1 MP 1.1: stille verbinding (pakketten verdwijnen, geen sluiten) → waakhond verbindt opnieuw en synchroniseert', { timeout: 60000 }, async () => {
  const S = await startServer({ port: 0, tick: 1000, trains: new Map([['nmbs_m7', { vmax: 160 }]]) }); const P = await lossyProxy(S.port, { base: 60, jitter: 60 });
  globalThis.WebSocket = class extends WS { constructor(u) { super(u, { origin: 'http://localhost:8080' }); } };
  const { MpClient } = await import('../../src/net/mpClient.js');
  try {
    const A = new MpClient(`ws://127.0.0.1:${S.port}/mp`), B = new MpClient(`ws://127.0.0.1:${P.port}/mp`, { staleMs: 3500, openTimeout: 2000 });
    const wa = await A.create('Anna', { route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', time: 30000 }); const wb = await B.join(wa.code, 'Bert');
    let started = false, resumed = null, stale = 0; B.on('started', () => { started = true; }); B.on('resumed', (m) => { resumed = m; }); B.on('close', (e) => { if (e.stale) stale++; });
    B.send({ t: 'ready', ready: true }); await until(() => A.lobby?.players?.find(p => p.id === wb.you.id)?.ready, 5000, 'gereed'); A.send({ t: 'start' }); await until(() => started, 5000, 'start');
    let s = 2000; const drive = setInterval(() => { s += 20; A.send({ t: 'train', s, v: 20 }); }, 100);
    await new Promise(r => setTimeout(r, 1000)); assert.equal(B.state, 'online');
    P.blackhole(6000); // 6 s lang verdwijnt alles, ook nieuwe verbindingspogingen hangen
    await until(() => stale === 1, 8000, 'waakhond detecteert stille verbinding'); assert.notEqual(B.state, 'online');
    await until(() => resumed && B.state === 'online', 25000, 'hervat na herstel');
    assert.equal(resumed.you.id, wb.you.id); assert.ok(Math.abs(resumed.train.s - s) <= 20 * 15, `treinstand na hervatten (${resumed.train.s} vs ${s})`);
    assert.ok(P.stats.dropped > 0, 'er zijn echt berichten verloren gegaan');
    clearInterval(drive); A.leave(); B.leave();
  } finally { await P.close(); await S.close(); delete globalThis.WebSocket; }
});
