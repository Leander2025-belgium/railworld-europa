// 10.0 e2e: RailPhone-reisplanner "Heel Europa" in het echte spel (WebGL2). Gebruik: node tests/e2e/europlan100.cjs <uit.png>
const path = require('path'); const ROOT = path.resolve(__dirname, '../..'); const { chromium } = require('playwright');
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 700 } }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_am08', from: 'oostende', dir: 1, time: 8 * 3600, traffic: true, events: false, world: 'offline' }));
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 });
  await p.evaluate(() => window.__app.ui.phone('plan'));
  await p.evaluate(() => { const d = document.getElementById('euBox'); d.open = true; d.dispatchEvent(new Event('toggle')); });
  await p.waitForFunction(() => document.querySelectorAll('#euNames option').length > 1000, null, { timeout: 60000 });
  await p.fill('#euFrom', 'Oostende'); await p.fill('#euTo', 'Köln Hauptbahnhof'); await p.click('#euGo');
  await p.waitForFunction(() => document.querySelectorAll('#euRes .conn').length > 0, null, { timeout: 60000 });
  const res = await p.evaluate(() => ({ n: document.querySelectorAll('#euRes .conn').length, first: document.querySelector('#euRes .conn').innerText, ctl: !!window.__game.control }));
  await p.screenshot({ path: process.argv[2] || 'europlan100.png' }); console.log(JSON.stringify({ ...res, errs }));
  await b.close(); if (!res.n || errs.length) process.exit(1);
})();
