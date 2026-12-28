// 10.1 Seamless bij snelheid: per doorlopende reis (data/routes/journeys.json) de lijnsnelheid uit de snelheidsdata van het spel
// (route.lineLimit) op elke interne routegrens en ±1 km ervoor/erna. Bepaalt bij welke snelheden een overgang tijdens het rijden
// eerlijk getest kan worden (geen kunstmatige verhoging van snelheden). Uitvoer: seamlimits101.json
// Gebruik: node tests/e2e/seamlimits101.cjs <uitmap> [reis-id ...]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || 'out-seamlimits'; fs.mkdirSync(out, { recursive: true }); const F = path.join(out, 'seamlimits101.json');
  const res = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'verylow', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true })));
  const p = await ctx.newPage(); await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  const ids = process.argv.slice(3).length ? process.argv.slice(3) : await p.evaluate(() => window.__app.data.journeys.map(j => j.id));
  for (const id of ids) { if (res[id]) continue;
    try { await p.evaluate((id) => window.__app.start({ mode: 'driver', route: id, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false }), id);
      await p.waitForFunction((id) => window.__game && window.__game.running && window.__game.route.data.id === id, id, { timeout: 900000, polling: 1000 });
      res[id] = await p.evaluate(() => { const g = window.__game, R = g.route; const segs = (R.data.segments || []).filter(s => s.until);
        return { L: Math.round(R.L), borders: segs.map(s => { const B = R.stationById[s.until]; const lim = (d) => R.lineLimit(Math.max(0, Math.min(R.L, B.s + d)));
          const span = []; for (let d = -3000; d <= 3000; d += 250) span.push(lim(d));
          return { station: B.name, id: B.id, s: Math.round(B.s), limAt: lim(0), limMinus1k: lim(-1000), limPlus1k: lim(1000), minWithin3k: Math.min(...span), maxWithin3k: Math.max(...span), stops: (g.playerTrain.run.stops || []).some(st => Math.abs(st.s - B.s) < 400) }; }) }; });
    } catch (e) { res[id] = { error: String(e.message || e).slice(0, 200) }; }
    fs.writeFileSync(F, JSON.stringify(res, null, 1)); console.log(id, JSON.stringify(res[id]).slice(0, 400));
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(2); });
