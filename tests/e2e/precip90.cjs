// 9.0 regressietest neerslag (regen, sneeuw), WebGL2 en WebGPU apart. Per renderer en weertype: rit starten, buitencamera, beeld met
// neerslag en hetzelfde beeld met verborgen neerslag. Controleert dat de neerslag zichtbaar is (aandeel gewijzigde pixels), dat
// de deeltjes niet 1 pixel groot zijn (sneeuw in WebGPU: punten hebben daar geen grootte) en dat er geen fouten zijn.
// Gebruik: node precip90.cjs <uitvoermap> [webgl2|webgpu|beide] [weertypes=heavyRain,snow]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide', types = (process.argv[4] || 'heavyRain,snow').split(','); fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) for (const wx of types) {
    const ctx = await b.newContext({ viewport: { width: 1024, height: 576 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: false, autoExposure: false })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const R = res[rnd + ':' + wx] = { renderer: rnd, weather: wx };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      await p.evaluate((w) => window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 12 * 3600, season: w === 'snow' ? 'winter' : 'summer', weather: w, dynamicWeather: false, traffic: false, events: false, difficulty: 'beginner' }), wx);
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend);
      await p.evaluate(() => { window.__game.setCam('chase'); });
      await p.waitForTimeout(rnd === 'webgpu' ? 12000 : 5000);
      R.state = await p.evaluate(() => { const g = window.__game, s = g.weather.s; return { rain: +(s.rain || 0).toFixed(2), snow: +(s.snow || 0).toFixed(2), drops: g.precip.max }; });
      // deeltjes bevriezen zodat beide beelden hetzelfde moment tonen (alleen de neerslag verschilt)
      const fa = path.join(OUT, `precip_${rnd}_${wx}_aan.png`), fu = path.join(OUT, `precip_${rnd}_${wx}_uit.png`);
      await p.evaluate(() => { const g = window.__game; g.timeScale = 0; g.precip.freeze = true; });
      await p.waitForTimeout(rnd === 'webgpu' ? 4000 : 1500); await shot(p, fa);
      await p.evaluate(() => { window.__game.precip.hidden = true; });
      await p.waitForTimeout(rnd === 'webgpu' ? 4000 : 1500); await shot(p, fu);
      await p.evaluate(() => { window.__game.precip.hidden = false; });
      R.diff = await p.evaluate(async (imgs) => { const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
        const [A, B] = await Promise.all(imgs.map(load)); const w = A.width, h = A.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d');
        x.drawImage(A, 0, 0); const a = x.getImageData(0, 0, w, h).data; x.drawImage(B, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
        const m = new Uint8Array(w * h); let n = 0; for (let i = 0, j = 0; i < a.length; i += 4, j++) { const dd = Math.abs(a[i] - d[i]) + Math.abs(a[i + 1] - d[i + 1]) + Math.abs(a[i + 2] - d[i + 2]); if (dd > 18) { m[j] = 1; n++; } }
        // gemiddelde grootte van een deeltje: gewijzigde pixels met minstens één gewijzigde buur / alle gewijzigde (1-pixelpunten → ~0)
        let nb = 0; for (let y = 1; y < h - 1; y++) for (let x2 = 1; x2 < w - 1; x2++) { const j = y * w + x2; if (m[j] && (m[j - 1] || m[j + 1] || m[j - w] || m[j + w])) nb++; }
        return { changedFrac: +(n / (w * h)).toFixed(4), clustered: n ? +(nb / n).toFixed(3) : 0 }; }, [fa, fu].map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')));
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.errors = errs.slice(0, 5);
    R.checks = { active: R.active === rnd, weatherOn: ((R.state?.rain ?? 0) + (R.state?.snow ?? 0)) > 0.3, visible: (R.diff?.changedFrac ?? 0) > 0.004, notPinpoints: (R.diff?.clustered ?? 0) > 0.5, noErrors: !errs.length && !R.fail };
    R.pass = Object.values(R.checks).every(Boolean); await ctx.close();
  }
  const pass = Object.values(res).every(r => r.pass); console.log(JSON.stringify(res, null, 1)); await b.close(); process.exit(pass ? 0 : 1);
})();
