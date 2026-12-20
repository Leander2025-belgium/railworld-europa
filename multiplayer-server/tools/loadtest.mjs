// Lokale belastingstest (alleen tegen een lokaal gestarte server, nooit tegen productie):
//   node tools/loadtest.mjs [sessies=10] [seconden=30]
// Per sessie 8 bots: 1 machinist (trein 10/s), 7 spelers (positie 10/s), chat af en toe. Meet round-trip (klok), CPU en geheugen.
import WebSocket from 'ws'; import { startServer } from '../src/server.mjs';
const NS = +(process.argv[2] || 10), SEC = +(process.argv[3] || 30), O = { origin: 'http://localhost' };
const srv = await startServer({ port: 0, tick: 5000, perIp: 100000, maxSessions: NS + 5 }); const url = `ws://127.0.0.1:${srv.port}/mp`;
const open = () => new Promise((r, j) => { const ws = new WebSocket(url, O); ws.on('open', () => r(ws)); ws.on('error', j); });
const wait = (ws, t) => new Promise(r => { const f = (d) => { const m = JSON.parse(d); if (m.t === t) { ws.off('message', f); r(m); } }; ws.on('message', f); });
const lat = [], errs = { n: 0 }; let recv = 0, sent = 0; const bots = [];
for (let s = 0; s < NS; s++) { const h = await open(); h.send(JSON.stringify({ t: 'create', name: 'host', cfg: { route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende' } })); const w = await wait(h, 'welcome'); const grp = [h];
  for (let i = 1; i < 8; i++) { const c = await open(); c.send(JSON.stringify({ t: 'join', code: w.code, name: 'bot' + i })); await wait(c, 'welcome'); c.send(JSON.stringify({ t: 'ready', ready: true })); grp.push(c); }
  await new Promise(r => setTimeout(r, 50)); h.send(JSON.stringify({ t: 'start' })); await wait(grp[1], 'started'); bots.push(grp); }
for (const g of bots) for (const ws of g) ws.on('message', (d) => { recv++; const m = JSON.parse(d); (errs[m.t] = (errs[m.t] || 0) + 1); if (m.t === 'err') { errs.n++; errs.last = m.msg; } if (m.t === 'clock' && ws._ping) { lat.push(performance.now() - ws._ping); ws._ping = 0; } });
const cpu0 = process.cpuUsage(), t0 = performance.now(); let k = 0;
const iv = setInterval(() => { k++; for (const g of bots) g.forEach((ws, i) => { if (i === 0) { ws.send(JSON.stringify({ t: 'train', s: 1000 + k * 2, v: 20 })); } else { ws.send(JSON.stringify({ t: 'pos', x: i * 10 + k * 0.5, y: 0, z: 0, yaw: 0, space: 'city' })); } sent++;
  if (k % 10 === i) { ws._ping = performance.now(); ws.send(JSON.stringify({ t: 'clock' })); sent++; } if (k % 50 === i) { ws.send(JSON.stringify({ t: 'chat', text: 'test ' + k })); sent++; } }); }, 100);
await new Promise(r => setTimeout(r, SEC * 1000)); clearInterval(iv); const el = (performance.now() - t0) / 1000, cpu = process.cpuUsage(cpu0);
lat.sort((a, b) => a - b); const q = (p) => +(lat[Math.min(lat.length - 1, Math.floor(lat.length * p))] || 0).toFixed(2);
const out = { sessions: NS, players: NS * 8, seconds: +el.toFixed(1), sentPerSec: Math.round(sent / el), recvPerSec: Math.round(recv / el), rttMs: { p50: q(0.5), p95: q(0.95), p99: q(0.99), n: lat.length }, errors: errs.n, types: errs, cpuPct: +((cpu.user + cpu.system) / 1e4 / el).toFixed(1), rssMB: Math.round(process.memoryUsage().rss / 1e6), note: 'server en bots in hetzelfde Node-proces op dezelfde container; CPU = server + bots' };
console.log(JSON.stringify(out)); for (const g of bots) for (const ws of g) ws.close(); await srv.close(); process.exit(0);
