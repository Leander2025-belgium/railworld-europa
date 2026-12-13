// 9.0 regressietest voorruit (regen op de ruit, ruitenwisser, regenspatten, geen regen in de cabine), WebGL2 en WebGPU apart.
// Zware regen, cabinecamera, stilstand. 1) wissers uit: druppels verzamelen zich op de ruit; 2) wissers aan: het veegvlak wordt
// leeggeveegd (aantal geveegde druppels stijgt, aantal op de ruit daalt); 3) geen regendeeltje binnen 2,2 m van de camera;
// 4) regenspatten aanwezig rond de camera; 5) geen fouten. Bewaart een beeld met en zonder wissen.
// Gebruik: node windshield90.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const ctx = await b.newContext({ viewport: { width: 1024, height: 576 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off' })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const R = res[rnd] = { renderer: rnd };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 12 * 3600, season: 'summer', weather: 'heavyRain', dynamicWeather: false, traffic: false, events: false, difficulty: 'beginner' }));
      await p.waitForFunction(() => window.__game?.running && window.__game.cab?.ws, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend);
      await p.evaluate(() => { const g = window.__game; g.setCam('cab'); g.D.wipers = 0; });
      // spelklok-tijd laten lopen tot er druppels zijn (SwiftShader haalt weinig fps; wacht op de toestand, niet op een vaste tijd)
      await p.waitForFunction(() => window.__game.cab.ws.drops.length > 60, null, { timeout: 240000, polling: 1000 }).catch(() => {});
      R.before = await p.evaluate(() => window.__game.cab.ws.stats());
      R.cabClear = await p.evaluate(() => { const g = window.__game, P = g.precip, c = g.camera.position, n = P.rain.geometry.instanceCount; let inside = 0, minD = 99;
        for (let i = 0; i < n; i++) { const k = i * 3, d = Math.hypot(P.pos[k] - c.x, P.pos[k + 2] - c.z); if (P.pos[k + 1] > -9000) { minD = Math.min(minD, d); if (d < 2.19) inside++; } } return { n, inside, minD: +minD.toFixed(2) }; });
      R.splashes = await p.evaluate(() => window.__game.precip.splash.geometry.instanceCount);
      await shot(p, path.join(OUT, `windshield_${rnd}_wet.png`));
      await p.evaluate(() => { window.__game.D.wipers = 2; });
      await p.waitForFunction(() => window.__game.cab.ws.wipes > 30, null, { timeout: 240000, polling: 1000 }).catch(() => {});
      R.after = await p.evaluate(() => window.__game.cab.ws.stats());
      await shot(p, path.join(OUT, `windshield_${rnd}_wiped.png`));
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.errors = errs.slice(0, 5);
    R.checks = { active: R.active === rnd, dropsCollect: (R.before?.drops ?? 0) > 60, wiperClears: (R.after?.wiped ?? 0) > 30, noRainInCab: R.cabClear?.n > 0 && R.cabClear?.inside === 0, splashes: (R.splashes ?? 0) > 20, noErrors: !errs.length && !R.fail };
    R.pass = Object.values(R.checks).every(Boolean); await ctx.close();
  }
  const pass = Object.values(res).every(r => r.pass); console.log(JSON.stringify(res, null, 1)); await b.close(); process.exit(pass ? 0 : 1);
})();
