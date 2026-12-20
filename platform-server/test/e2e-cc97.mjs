// 9.7 P3 visuele controle (lokaal): Control Center 4.0 (dashboard + server/meldingen/multiplayer/versies), winkel-PDF-knop en
// websitepagina's Routes/Treinen/Handleiding. Tijdelijke database, bestandstransport voor e-mail; nep-/health als multiplayerstatus.
// Gebruik: node test/e2e-cc97.mjs <uitvoermap>
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
import { startTestServer, client } from './helpers.mjs'; import { totp, unbase32 } from '../src/auth.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const OUT = process.argv[2] || 'out-cc97'; fs.mkdirSync(OUT, { recursive: true }); let fail = 0; const step = (k, v, ok = true) => { console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
const mp = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ ok: true, service: 'railworld-multiplayer-alpha', version: '9.7.0-alpha', uptimeS: 600, sessions: 1, running: 1, players: 2, connections: 2, messages: 1200, rejected: 0, rssMB: 63 })); });
await new Promise(r => mp.listen(0, '127.0.0.1', r)); process.env.MP_STATUS_URL = `http://127.0.0.1:${mp.address().port}/health`;
const srv = await startTestServer(); const HOST = Object.values(require('node:os').networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal)?.address;
// Chromium in deze container mag 127.0.0.1 niet openen: de testserver luistert op alle adressen? Nee → eigen proxy-loze doorsturing via containeradres
const fwd = http.createServer((q, r) => { const p = http.request({ host: '127.0.0.1', port: srv.port, path: q.url, method: q.method, headers: q.headers }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); }); q.pipe(p); p.on('error', () => r.end()); });
await new Promise(r => fwd.listen(0, HOST, r)); const BASE = `http://${HOST}:${fwd.address().port}`;
try {
  const c = client(srv.url); await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const s = unbase32((await c.post('/api/me/mfa/setup')).data.secret); await c.post('/api/me/mfa/enable', { code: totp(s) });
  await srv.db.q(`UPDATE users SET email_verified_at = now() WHERE username = 'owner'`);
  fs.mkdirSync(path.join(srv.env.LOG_DIR, 'status'), { recursive: true }); fs.writeFileSync(path.join(srv.env.LOG_DIR, 'status', 'backup.json'), JSON.stringify({ ok: false, message: 'pg_dump: verbinding geweigerd (gesimuleerd in de test)', file: 'railworld-db.dump', bytes: 0, at: new Date().toISOString() }));
  const ck = await c.post('/api/admin/alerts/check', {}); step('meldingen gecontroleerd', ck.data, ck.status === 200 && ck.data.opened >= 1);
  const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)));
  const b = await chromium.launch({ env: ENV, args: ['--no-proxy-server'] }); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addCookies([...c.jar].map(([name, value]) => ({ name, value, url: BASE })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon|404|Cross-Origin-Opener-Policy header has been ignored/.test(m.text()) /* COOP-melding alleen omdat de test via http op het containeradres draait; productie is HTTPS */ && errs.push(m.text()));
  await p.goto(BASE + '/admin/'); await p.waitForSelector('text=Open storingen', { timeout: 15000 }); await p.screenshot({ path: path.join(OUT, 'cc97_dashboard.png'), fullPage: true }); step('dashboard met storingentegel', 'ok');
  await p.click('#tabs >> text=Server'); await p.waitForSelector('text=Meldingen', { timeout: 15000 }); await p.waitForSelector('text=Softwareversies');
  const txt = await p.innerText('#main'); step('server: melding, multiplayer, versies zichtbaar', { backup: txt.includes('pg_dump'), mp: /sessies 1 \(1 actief\)/.test(txt), node: txt.includes(process.version) }, txt.includes('pg_dump') && /sessies 1 \(1 actief\)/.test(txt) && txt.includes(process.version));
  await p.screenshot({ path: path.join(OUT, 'cc97_server_meldingen.png'), fullPage: true });
  await p.click('text=Gezien'); await p.waitForSelector('text=gezien door owner', { timeout: 10000 }).then(() => step('melding bevestigen (gezien)', 'ok')).catch(() => step('melding bevestigen (gezien)', 'niet zichtbaar', false));
  for (const [pg, sel] of [['nl/routes/', 'table.data'], ['nl/trains/', 'table.data'], ['nl/manual/', '.manual-keys kbd']]) { await p.goto(BASE + '/' + pg); await p.waitForSelector(sel); const n = await p.locator(sel === 'table.data' ? 'table.data tbody tr' : sel).count(); step('website ' + pg, n, n > 5); await p.screenshot({ path: path.join(OUT, 'web97_' + pg.split('/')[1] + '.png') }); }
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); const mpg = await m.newPage(); await mpg.goto(BASE + '/nl/routes/'); const sw = await mpg.evaluate(() => document.documentElement.scrollWidth); step('mobiel: geen horizontale paginascroll (tabel scrolt binnen kader)', sw, sw <= 392); await mpg.screenshot({ path: path.join(OUT, 'web97_routes_mobiel.png') });
  step('geen JS-fouten', errs, errs.length === 0); await b.close();
} finally { await srv.stop(); mp.close(); fwd.close(); }
console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); process.exit(fail ? 1 : 0);
