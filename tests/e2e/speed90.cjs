// E2E (9.0): wereldstreaming bij 300–350 km/u (LGV Sud-Est, TGV Duplex). De treinsnelheid wordt op 320 km/u gehouden; elke seconde
// meten we of de wereld rond de trein geladen is (readyAround ±1500 m), het aantal chunks (begrensd) en de JS-heap (geen lek).
// Let op: SwiftShader rendert ±1–3 fps; per frame is de simulatiestap begrensd, dus de afgelegde afstand is kleiner dan op echte hardware.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', SECS = +(process.argv[3] || 120); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 800, height: 450 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'paris-lyon', from: 'gare-de-lyon', dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', traffic: false, events: false }));
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  await p.evaluate(() => { const g = window.__game; g.timeScale = 8; const tr = g.playerTrain; tr.sFront = Math.max(tr.sFront, 20000); window.__keep = setInterval(() => { const t = g.playerTrain; if (t?.phys) t.phys.v = 320 / 3.6; }, 50); });
  const S = []; const t0 = Date.now();
  while (Date.now() - t0 < SECS * 1000) { await p.waitForTimeout(2000);
    S.push(await p.evaluate(() => { const g = window.__game, tr = g.playerTrain; return { s: Math.round(tr.sFront), kmh: Math.round((tr.phys?.v || 0) * 3.6), ready: g.world.readyAround(tr.sFront, 1500) ? 1 : 0, chunks: g.world.chunks.size, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; })); }
  await p.screenshot({ path: path.join(OUT, 'speed320_lgv.png') }).catch(() => { });
  const r = { samples: S.length, km: +((S.at(-1).s - S[0].s) / 1000).toFixed(1), kmh: S.at(-1).kmh, readyPct: Math.round(100 * S.reduce((a, x) => a + x.ready, 0) / S.length), maxChunks: Math.max(...S.map(x => x.chunks)),
    heapStart: S[1]?.heap, heapEnd: S.at(-1).heap, heapMax: Math.max(...S.map(x => x.heap || 0)), errors: errs };
  r.pass = !errs.length && r.km > 5 && r.readyPct >= 90 && r.maxChunks < 40;
  fs.writeFileSync(path.join(OUT, 'speed90.json'), JSON.stringify({ ...r, S }, null, 1)); console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();
