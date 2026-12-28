// E2E RC2: nieuwe rit in dezelfde pagina (zoals overstap, keren, job vanuit de RailPhone of een save laden) mag de vorige rit niet
// vasthouden. Meet na gc: (1) oude Game vrijgegeven (WeakRef), (2) geen extra window-resize-luisteraars, (3) JS-heap na rit N
// niet hoger dan 1,10 × na rit 2 (rit 2 = caches opgewarmd), (4) geen JS-fouten. SwiftShader: geheugen is representatief, snelheid niet.
// Gebruik: NODE_PATH=... node tests/e2e/restart_rc2.cjs <uit.json> [route] [aantal ritten]
const fs = require('fs'); const { chromium } = require('playwright'); const { serve, BASE: B0, SECURE_BASE } = require('./serve.cjs');
const OUT = process.argv[2] || 'restart_rc2.json', ROUTE = process.argv[3] || 'oostende-brussel', N = Math.max(3, +(process.argv[4] || 4));
// 10.1: ook WebGPU (5e argument). De RC2-test dekte alleen WebGL2; zo bleef een lek van de hele vorige WebGPU-renderer onopgemerkt.
const RND = process.argv[5] || 'webgl2', BASE = RND === 'webgpu' ? SECURE_BASE : B0;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('console', m => { if (m.type() === 'error' && !/favicon|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); /* 10.1: zoals alle WebGPU-tests (SwiftShader breekt bij canvaspresentatie, zie GRAPHICS-RC2) */ await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
  const cdp = await ctx.newCDPSession(p);
  const resizeN = async () => { const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' }); const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: 0 }); return listeners.filter(l => l.type === 'resize').length; };
  const measure = async () => { await p.waitForTimeout(1500); return p.evaluate(async () => { for (let i = 0; i < 3; i++) { gc(); await new Promise(r => setTimeout(r, 300)); } return { heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), oldAlive: (window.__rcOld || []).filter(w => w.deref()).length }; }); };
  const rows = [];
  for (let i = 0; i < N; i++) {
    /* zoals de RailPhone-job: start zonder de lopende rit zelf op te ruimen (App.start moet dat doen) */
    await p.evaluate(() => { const g = window.__app.game; if (g) (window.__rcOld = window.__rcOld || []).push(new WeakRef(g)); });
    await p.evaluate(async (id) => { const app = window.__app; await app.selectRoute(id); return app.start({ mode: 'driver', route: id, dir: 1, time: 8 * 3600 + 9 * 60 + 40, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }); }, ROUTE);
    await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
    await p.evaluate(() => { const g = window.__game; g.timeScale = 8; g.playerTrain.autopilot = true; }); await p.waitForTimeout(30000);
    rows.push({ ride: i + 1, ...(await measure()), resize: await resizeN() });
  }
  const h2 = rows[1].heapMB, last = rows[rows.length - 1];
  const checks = { oudeRittenVrij: rows.every(r => r.oldAlive === 0), geenExtraLuisteraars: rows.every(r => r.resize === rows[0].resize), heapStabiel: rows.slice(2).every(r => r.heapMB <= h2 * 1.10), geenFouten: errs.length === 0 };
  const backend = await p.evaluate(() => window.__game?.r?.renderer?.isWebGPURenderer ? (window.__game.r.renderer.backend?.isWebGPUBackend ? 'webgpu' : 'webgpu-fallback-webgl') : 'webgl2'); checks.rendererKlopt = backend === RND;
  const res = { route: ROUTE, renderer: RND, backend, rides: N, rows, limit: { heapMaxMB: Math.round(h2 * 1.10), basis: 'rit 2' }, checks, errors: errs.slice(0, 10), pass: Object.values(checks).every(Boolean), note: 'SwiftShader (software); geheugenmeting na gc, geen prestatiemeting' };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); console.log(JSON.stringify({ pass: res.pass, checks, rows }));
  await b.close(); process.exit(res.pass ? 0 : 1);
})().catch(e => { console.log(JSON.stringify({ pass: false, error: e.message })); process.exit(1); });
