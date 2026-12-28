// 10.0.2 regressietest voor de productiefout "Stage code · src/main.js mislukt" (Safari, achter Cloudflare).
// Oorzaak: de browser vraagt de hele modulegraaf (±226 bestanden) tegelijk op via HTTP/2; nginx liet per IP maar 64 gelijktijdige
// verzoeken toe (limit_conn rw_conn 64) en gaf de rest 503. Lokaal (HTTP/1.1, max. 6 verbindingen) trad dat nooit op.
// Deel 1 (server): alle bestanden van de statische modulegraaf van src/main.js tegelijk opvragen met een ingelogde sessie → alles 200
//   met een JavaScript-MIME-type. Deel 2 (browser): verse profielen (lege cache) via een HTTP/2-voorkant, inloggen, opstarten → klaar,
//   geen mislukte bestanden, hoofdmenu met werkende knoppen. Deel 3: noodmodus (?safe) laadt geen WebGPU-code.
// Gebruik: node tests/e2e/h2burst1002.cjs <uitmap> --base https://localhost:8444/play/ [--engines webkit,chromium,firefox]
// Inloggegevens alleen via RW_TEST_LOGIN / RW_TEST_PASSWORD. Vereist een HTTP/2-voorkant (zoals Cloudflare); zie docs/STARTUP-10.0.2.md.
const fs = require('fs'), path = require('path'); const pw = require('playwright');
const OUT = process.argv[2]; const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base'); const ENGINES = arg('--engines', 'webkit,chromium,firefox').split(','); fs.mkdirSync(OUT, { recursive: true });
const ORIGIN = new URL(BASE).origin;
const graph = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/modules.json'), 'utf8'));
async function serverBurst() { // HTTP/2-client: alle verzoeken tegelijk over één verbinding, zoals Safari via Cloudflare
  const http2 = require('http2'); const lr = await new Promise((res, rej) => { const c = http2.connect(ORIGIN, { rejectUnauthorized: false }); const s = c.request({ ':method': 'POST', ':path': '/api/auth/login', 'content-type': 'application/json' });
    let b = '', h; s.on('response', (x) => h = x); s.on('data', (d) => b += d); s.on('end', () => { c.close(); res({ h, b }); }); s.on('error', rej); s.end(JSON.stringify({ login: process.env.RW_TEST_LOGIN, email: process.env.RW_TEST_LOGIN, password: process.env.RW_TEST_PASSWORD })); });
  const sc = lr.h['set-cookie']; const cookie = (Array.isArray(sc) ? sc : [sc]).filter(Boolean).map((c) => c.split(';')[0]).join('; ');
  const c = http2.connect(ORIGIN, { rejectUnauthorized: false }); const base = new URL(BASE).pathname;
  const one = (f) => new Promise((res) => { const s = c.request({ ':path': base + f, cookie }); let b = 0, h = {}; s.on('response', (x) => h = x); s.on('data', (d) => b += d.length); s.on('end', () => res({ f, s: h[':status'], ct: h['content-type'], b })); s.on('error', (e) => res({ f, s: 'ERR ' + e.code })); s.end(); });
  const R = await Promise.all(graph.static.map(one)); c.close();
  const bad = R.filter((r) => r.s !== 200 || !/javascript/.test(r.ct || '')); const by = {}; R.forEach((r) => by[r.s] = (by[r.s] || 0) + 1);
  return { login: lr.h[':status'], files: R.length, status: by, bad: bad.slice(0, 10), ok: lr.h[':status'] === 200 && R.length === graph.static.length && !bad.length };
}
// één profiel per browser (één apparaat voor de licentie): eerst normaal met lege cache, daarna ?safe in hetzelfde profiel
async function boot(ctx, engine, q) {
  const p = await ctx.newPage();
  const res = []; p.on('response', (r) => { if (r.url().includes('/play/') && r.status() >= 400) res.push(r.status() + ' ' + r.url().replace(ORIGIN, '')); });
  const req = []; p.on('request', (r) => req.push(r.url().replace(ORIGIN, ''))); p.on('dialog', (d) => d.accept().catch(() => {}));
  const r = { engine, q, ok: false };
  try {
    await p.goto(BASE + q, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForSelector('#rwGate:not([hidden]) input[name=login], #rwGate[hidden]', { timeout: 20000, state: 'attached' }).catch(() => null);
    if (await p.$('#rwGate:not([hidden]) input[name=login]')) { await p.fill('#rwGate input[name=login]', process.env.RW_TEST_LOGIN); await p.fill('#rwGate input[name=password]', process.env.RW_TEST_PASSWORD); await p.click('#rwGate button[type=submit]'); }
    r.gate = await p.waitForFunction(() => document.getElementById('rwGate')?.hidden, null, { timeout: 30000 }).then(() => 'open').catch(async () => p.evaluate(() => document.getElementById('rwGate')?.innerText.slice(0, 200)));
    await p.waitForFunction(() => window.RWBoot && (window.RWBoot.ready || (window.RWBoot.failed && !window.RWBoot.failed.retrying)), null, { timeout: 120000, polling: 250 }).catch(() => {});
    Object.assign(r, await p.evaluate(() => { const B = window.RWBoot, d = B.info ? B.info() : {}; const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
      const btn = [...document.querySelectorAll('#menu button')].filter(vis);
      return { ready: B.ready, failed: B.failed, stage: B.stage, pct: B.pct, codeFiles: d.codeFiles, failedResources: d.failedResources, moduleError: d.moduleError || null, backend: window.__version?.backend || null,
        buttons: btn.length, buttonsNoText: btn.filter((e) => !(e.innerText || '').trim()).length, buttonsNoHandler: btn.filter((e) => typeof e.onclick !== 'function').length }; }));
    r.http4xx5xx = res.slice(0, 10); r.webgpuLoaded = req.filter((u) => /three\.webgpu|three\.tsl|rendererGPU|physSkyGPU/.test(u));
    r.ok = r.ready === true && !r.failed && !res.length && r.buttons >= 15 && !r.buttonsNoText && !r.buttonsNoHandler && (q !== '?safe' || !r.webgpuLoaded.length);
    await p.screenshot({ path: path.join(OUT, `h2burst_${engine}${q ? '_safe' : ''}.png`) }).catch(() => {});
  } catch (e) { r.error = e.message.slice(0, 300); }
  await p.close(); return r;
}
(async () => {
  const out = { base: BASE, modules: graph.static.length, server: await serverBurst(), browsers: [] };
  console.log('server', JSON.stringify(out.server));
  for (const e of ENGINES) { const b = await pw[e].launch(); const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    for (const q of ['', '?safe']) { const r = await boot(ctx, e, q); out.browsers.push(r); console.log((r.ok ? 'PASS ' : 'FAIL ') + e + ' ' + (q || 'normaal') + ' ' + JSON.stringify(r).slice(0, 400)); } await b.close(); }
  out.pass = out.server.ok && out.browsers.every((r) => r.ok); fs.writeFileSync(path.join(OUT, 'h2burst1002.json'), JSON.stringify(out, null, 1));
  console.log(out.pass ? 'H2BURST OK' : 'H2BURST MISLUKT'); process.exit(out.pass ? 0 : 1);
})();
