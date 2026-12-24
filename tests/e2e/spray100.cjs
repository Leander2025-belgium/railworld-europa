// E2E (10.0): opspattend water van de eigen trein op nat spoor. Per renderer dezelfde stilstaande opname (spel gepauzeerd,
// neerslag bevroren, snelheid 160 km/h opgelegd) vanuit de zijcamera, met nevel aan, uit en weer aan.
// Controle (in de band van spoor tot halve treinhoogte): verschil aan↔uit > 0,4 grijswaarde gemiddeld én > 4 × de drift aan↔aan2; nevel zichtbaar (instanties > 0); geen fouten.
// Gebruik: node tests/e2e/spray100.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, BASE: B0, SECURE_BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
const OUT = path.resolve(process.argv[2] || '.'), WHICH = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
async function diff(p, a, b, rc) { return p.evaluate(async ([A, B, rc]) => { const L = (s) => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; }); const [ia, ib] = await Promise.all([L(A), L(B)]);
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'); g.drawImage(ia, 0, 0, 320, 180); const da = g.getImageData(0, 0, 320, 180).data; g.drawImage(ib, 0, 0, 320, 180); const db = g.getImageData(0, 0, 320, 180).data;
  const [x0, y0, x1, y1] = rc ? [Math.floor(rc[0] * 320), Math.floor(rc[1] * 180), Math.ceil(rc[2] * 320), Math.ceil(rc[3] * 180)] : [0, 0, 320, 180]; let s = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * 320 + x) * 4; s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); n++; } return n ? s / n / 3 : 0; },
  ['data:image/png;base64,' + fs.readFileSync(a).toString('base64'), 'data:image/png;base64,' + fs.readFileSync(b).toString('base64'), rc || null]); }
(async () => {
  const all = {};
  for (const rnd of WHICH === 'beide' ? ['webgl2', 'webgpu'] : [WHICH]) {
    const BASE = rnd === 'webgpu' ? SECURE_BASE : B0, R = { renderer: rnd }; all[rnd] = R;
    const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(rnd === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
    await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: 'high', renderer: rnd, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false, autoExposure: false });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
      await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 14 * 3600, season: 'autumn', weather: 'heavyRain', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
      await p.evaluate(() => { const g = window.__game, tr = g.playerTrain; tr.sFront = Math.max(tr.sFront, 9000); g.weather.wet = 0.95; g.setCam('side'); });
      await p.waitForTimeout(15000);
      await p.evaluate(() => { const g = window.__game; g.paused = true; g.playerTrain.phys.v = g.playerTrain.dir * 160 / 3.6; g.precip.freeze = true; g.weather.wet = 0.95; });
      R.active = await p.evaluate(() => window.__backend?.active); await p.waitForTimeout(8000);
      R.instances = await p.evaluate(() => window.__game.precip.spray.geometry.instanceCount); R.level = await p.evaluate(() => +window.__game.precip.sprayK.toFixed(2));
      const set = (v) => p.evaluate(async (v) => { (await import('/src/core/settings.js')).settings.spray = v; }, v);
      const A = path.join(OUT, `spray_${rnd}_aan.png`), U = path.join(OUT, `spray_${rnd}_uit.png`), A2 = path.join(OUT, `spray_${rnd}_aan2.png`);
      await shot(p, A); await set(false); await p.waitForTimeout(4000); await shot(p, U); await set(true); await p.waitForTimeout(4000); await shot(p, A2);
      R.rect = await p.evaluate(async () => { const g = window.__game, THREE = await import('three'), P = g.r.trainPts; g.camera.updateMatrixWorld(); let x0 = 1, y0 = 1, x1 = 0, y1 = 0; // band van spoor tot halve hoogte langs de trein
        for (let i = 0; i < 5; i++) for (const dy of [-2.3, 0]) { const q = new THREE.Vector3(P[3 * i], P[3 * i + 1] + dy, P[3 * i + 2]).project(g.camera); if (q.z > 1) continue; const sx = (q.x + 1) / 2, sy = (1 - q.y) / 2; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
        return [x0, y0, x1, y1].map(t => +Math.min(1, Math.max(0, t)).toFixed(3)); });
      R.diff = +(await diff(p, A, U, R.rect)).toFixed(3); R.drift = +(await diff(p, A, A2, R.rect)).toFixed(3); R.diffAll = +(await diff(p, A, U)).toFixed(3);
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.errors = errs.slice(0, 5); R.checks = { active: R.active === rnd, spray: (R.instances || 0) > 0, visible: R.diff > 0.4 && R.diff > 4 * R.drift, noErrors: R.errors.length === 0 && !R.fail };
    R.pass = Object.values(R.checks).every(Boolean); console.log(rnd, JSON.stringify(R)); await b.close();
  }
  fs.writeFileSync(path.join(OUT, 'spray100.json'), JSON.stringify(all, null, 1)); process.exit(Object.values(all).every(r => r.pass) ? 0 : 1);
})();
