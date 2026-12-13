// 9.0 Real World Quality, WebGL2 en WebGPU apart:
//  1) KTX2: de gescande PBR-texturen worden als KTX2 (UASTC) geladen, zonder terugval of fouten; zelfde standpunt met KTX2 uit (JPG)
//     moet visueel vrijwel gelijk zijn (gemiddeld absoluut verschil per kanaal klein) – compressie mag het beeld niet veranderen.
//     Het beeld moet structuur hebben (detail = gemiddelde lokale gradiënt ×10), anders bewijst de vergelijking niets (bv. alleen lucht).
//  2) Wegverkeer: er rijden voertuigen op de echte OSM-wegen rond de camera, met eindige posities, en ze bewegen.
// Gebruik: node quality90.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  const run = async (rnd, ktx2, tag) => {
    const ctx = await b.newContext({ viewport: { width: 1024, height: 576 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript(([r, k]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', renderer: r, ktx2: k, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off', autoExposure: false })), [rnd, ktx2]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const R = { errors: errs };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: 'brussel-zuid', dir: -1, sandbox: true, difficulty: 'beginner', time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false }));
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend);
      R.scan = await p.evaluate(async () => { const m = await import('./src/rendering/scanned.js'); const i = m.scanInfo(); return { ktx2: i.ktx2, loaded: i.loaded.length, failed: i.failed }; });
      await p.evaluate(() => { const g = window.__game; g.timeScale = 0; g.setCam('chase'); g._blend = null; });
      await p.waitForTimeout(rnd === 'webgpu' ? 15000 : 7000);
      const f = path.join(OUT, `quality_${rnd}_${tag}.png`); await shot(p, f); R.shot = f;
      R.traffic = await p.evaluate(async () => { const g = window.__game, w = g.world; let n = 0, near = 0, bad = 0; const cs = (w.camS ?? 0);
        for (const ch of w.chunks.values()) { const r = ch.dyn?.road; if (!r) continue; n += r.V.length; if (Math.abs((ch.s0 + ch.s1) / 2 - cs) < 2500) near += r.V.length; for (const c of r.V) if (!Number.isFinite(c.d)) bad++; }
        // beweging: spelklok kort laten lopen
        const before = []; for (const ch of w.chunks.values()) if (ch.dyn?.road) for (const c of ch.dyn.road.V) before.push([c, c.d]);
        g.timeScale = 1; await new Promise(r => setTimeout(r, 4000)); g.timeScale = 0; const moved = before.filter(([c, d]) => Math.abs(c.d - d) > 0.5).length;
        return { total: n, near, bad, moved }; });
    } catch (e) { R.fail = e.message.slice(0, 300); }
    await ctx.close(); return R;
  };
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const A = await run(rnd, true, 'ktx2'), B = await run(rnd, false, 'jpg'); const R = res[rnd] = { renderer: rnd, ktx2: A, jpg: B };
    if (A.shot && B.shot) { const pg = await b.newPage(); R.diff = await pg.evaluate(async (imgs) => { const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
      const [X, Y] = await Promise.all(imgs.map(load)); const w = X.width, h = X.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(X, 0, 0); const a = x.getImageData(0, 0, w, h).data; x.drawImage(Y, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
      let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - d[i]) + Math.abs(a[i + 1] - d[i + 1]) + Math.abs(a[i + 2] - d[i + 2]); let g = 0; for (let y = 0; y < h - 1; y++) for (let x0 = 0; x0 < w - 1; x0++) { const i = (y * w + x0) * 4; g += Math.abs(a[i] - a[i + 4]) + Math.abs(a[i] - a[i + w * 4]); } return { meanAbs: +(s / (a.length / 4) / 3).toFixed(3), detail: +(g / (w * h) * 10).toFixed(2) }; }, [A.shot, B.shot].map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'))); await pg.close(); }
    R.checks = { active: A.active === rnd && B.active === rnd, ktx2Used: (A.scan?.ktx2?.used ?? 0) >= 30 && !A.scan?.ktx2?.fallback, jpgWhenOff: (B.scan?.ktx2?.used ?? 1) === 0 && B.scan?.loaded === A.scan?.loaded,
      samePicture: (R.diff?.meanAbs ?? 99) < 3 && (R.diff?.detail ?? 0) > 12, traffic: (A.traffic?.near ?? 0) > 10 && A.traffic?.bad === 0, trafficMoves: (A.traffic?.moved ?? 0) > 5, noErrors: !A.errors.length && !B.errors.length && !A.fail && !B.fail };
    R.pass = Object.values(R.checks).every(Boolean);
  }
  const pass = Object.values(res).every(r => r.pass); console.log(JSON.stringify(res, (k, v) => (k === 'shot' ? undefined : v), 1)); await b.close(); process.exit(pass ? 0 : 1);
})();
