// E2E/beeld (10.0): nachthemel. Oostende–Brussel, dag/tijd instelbaar (standaard 26 aug 2026 22:30, wassende maan).
// Opnames: 'hemel' (zuidelijke hemel, 35° omhoog), 'maan' (camera op de maan gericht, smal beeldveld 5°), 'horizon'.
// Controleert ook dat de maan in het beeld staat (helderste pixel in het midden) en dat er sterren zijn (heldere punten).
// Gebruik: node tests/e2e/night100.cjs <spelmap> <uitvoermap> <label> [webgl2|webgpu] [dag] [uur]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'); const { serve, BASE: B0, SECURE_BASE, shot } = require(path.join(ROOT, 'tests/e2e/serve.cjs')); const OUT = path.resolve(process.argv[3] || '.'), LABEL = process.argv[4] || 'v', rnd = process.argv[5] || 'webgl2'; fs.mkdirSync(OUT, { recursive: true });
const DAY = +(process.argv[6] || 238), HOUR = +(process.argv[7] || 22.5);
(async () => {
  const BASE = rnd === 'webgpu' ? SECURE_BASE : B0, R = { renderer: rnd, label: LABEL, day: DAY, hour: HOUR };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(rnd === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: 'high', renderer: rnd, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false, autoExposure: false });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: HOUR * 3600, dayOfYear: DAY, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }); await p.addStyleTag({ content: '#keyBar,#btnTransfer,#hud,.toast{display:none!important}' }).catch(() => {}); await p.waitForTimeout(6000);
    R.sky = await p.evaluate(() => { const g = window.__game, U = g.r.skyU; return { moon: U.moonDir?.value.toArray().map(v => +v.toFixed(3)), illum: +(U.moonIllum?.value ?? -1).toFixed(3), night: +U.night.value.toFixed(2) }; });
    for (const [k, mode] of [['hemel', 'sky'], ['maan', 'moon'], ['horizon', 'hor']]) {
      await p.evaluate((mode) => { const g = window.__game, U = g.r.skyU, sd = U.sunDir.value; const m = U.moonDir ? U.moonDir.value : sd.clone().set(-sd.x, Math.max(0.25, -sd.y), -sd.z).normalize(); /* 9.8: maan = gespiegelde zon */ g.paused = true; g.setCam('free'); g._blend = null;
        if (mode === 'moon') { g.cam.yaw = Math.atan2(m.z, m.x); g.cam.pitch = Math.asin(m.y); g.camera.fov = 5; }
        else { g.cam.yaw = Math.PI / 2; g.cam.pitch = mode === 'sky' ? 0.6 : 0.05; g.camera.fov = 60; } g.camera.updateProjectionMatrix(); }, mode);
      await p.waitForTimeout(rnd === 'webgpu' ? 12000 : 6000); const f = path.join(OUT, `${LABEL}_${rnd}_${k}.png`); await shot(p, f);
      R[k] = await p.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
        let pts = 0, max = 0, mx = 0, my = 0, sum = 0; for (let y = 0; y < c.height * 0.55; y++) for (let i = 0; i < c.width; i++) { const o = (y * c.width + i) * 4, l = (d[o] + d[o + 1] + d[o + 2]) / 3; sum += l; if (l > max) { max = l; mx = i; my = y; } if (l > 70) pts++; }
        return { meanTop: +(sum / (c.width * c.height * 0.55)).toFixed(1), max, maxAt: [mx / c.width, my / c.height].map(v => +v.toFixed(2)), bright: pts }; }, 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
    }
    R.checks = { moonUp: R.sky.moon[1] > 0, moonCentered: R.maan.max > 150 && Math.abs(R.maan.maxAt[0] - 0.5) < 0.2, stars: R.hemel.bright > 20 };
    R.pass = Object.values(R.checks).every(Boolean);
  } catch (e) { R.fail = e.message.slice(0, 300); }
  R.errors = errs.slice(0, 5); console.log(JSON.stringify(R)); await b.close(); process.exit(R.fail || !R.pass ? 1 : 0);
})();
