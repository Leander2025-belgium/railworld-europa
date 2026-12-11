// 9.0 WebGPU-rooktest: start Oostende–Brussel met renderer=webgpu (SwiftShader via Dawn in headless Chromium) en controleert
// dat WebGPU echt actief is (geen stille terugval), dat er frames getekend worden zonder fouten, en dat de eigen shaders
// (fotoscans, landgebruik, bodemdetail, wind, gevels) naar node materials zijn omgezet. Maakt een screenshot.
// Gebruik: node webgpu90.cjs <uitvoermap> [renderer=webgpu] [scenario-json]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', rnd = process.argv[3] || 'webgpu', prof = process.argv[5] || 'high'; fs.mkdirSync(OUT, { recursive: true });
  const sc = Object.assign({ mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 10 * 3600 + 1800, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false }, JSON.parse(process.argv[4] || '{}'));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: r[1], renderer: r[0], lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false })), [rnd, prof]);
  const p = await ctx.newPage(); const errs = [], warns = []; p.on('pageerror', e => errs.push('page: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' '))); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); if (m.type() === 'warning') warns.push(m.text().slice(0, 200)); });
  const r = { renderer: rnd, profile: prof }; await ctx.exposeFunction('__lostAt', (m) => { r.lostAt = r.lostAt || m; });
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), sc);
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
    r.runningAt = await p.evaluate(() => ({ now: Math.round(performance.now()), lost: window.__backend?.lost, lostAt: window.__backend?.lostAt }));
    await p.waitForTimeout(8000);
    r.info = await p.evaluate(() => { const g = window.__game, R = g.r; return { sel: window.__backend, backend: R.backend, gpu: R.gpuName(), converted: R.conv?.count ?? null, convFailed: R.conv?.failed ?? null, stats: R.stats(), pipeline: !!R.pipe, gtao: !!R.post?.gtao, bloom: !!R.post?.bloom, frames: R.frameN ?? null }; });
    r.beforeShot = await p.evaluate(() => ({ now: Math.round(performance.now()), lost: window.__backend?.lost, lostAt: window.__backend?.lostAt, noise: window.__wgpuNoise?.n }));
    await shot(p, path.join(OUT, `webgpu90_${rnd}_cab.png`));
    await p.evaluate(() => { const g = window.__game; g.setCam('chase'); }); await p.waitForTimeout(5000); await shot(p, path.join(OUT, `webgpu90_${rnd}_chase.png`));
    r.info2 = await p.evaluate(() => ({ stats: window.__game.r.stats(), frames: window.__game.r.frameN ?? null }));
  } catch (e) { r.fail = e.message.slice(0, 400); }
  r.errors = errs; r.warnings = [...new Set(warns)].slice(0, 15);
  r.checks = { active: r.info?.backend === rnd || (rnd === 'auto'), drawn: (r.info2?.stats?.calls ?? 0) > 50, converted: rnd !== 'webgpu' || (r.info?.converted ?? 0) > 5, noConvFail: !r.info?.convFailed };
  r.pass = !r.fail && !errs.length && Object.values(r.checks).every(Boolean); console.log(JSON.stringify(r, null, 1)); await b.close(); process.exit(r.pass ? 0 : 1);
})();
