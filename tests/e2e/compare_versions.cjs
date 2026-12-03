// Voor/na-vergelijking: draait identieke scenario's (route, trein, startstation, tijd, weer, camera) in een gegeven
// versie van de game en bewaart de screenshots. Gebruik:  node tests/e2e/compare_versions.cjs <game-map> <uitvoermap> [label]
// Voorbeeld: eerst met de uitgepakte 4.0-zip, dan met deze map; daarna liggen v4_xx.png en v5_xx.png naast elkaar.
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || '.'), LABEL = process.argv[4] || 'v';
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
const SC = [
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'drone', 'side']],
  ['hamburg-hannover', 'ice4', 'hamburg-hbf', ['cab', 'chase', 'drone', 'side']],
  ['brussel-koeln', 'ice406', 'brussel-zuid', ['cab', 'chase', 'drone', 'side']],
  ['antwerpen-rotterdam', 'ns_icng', 'antwerpen-centraal', ['cab', 'chase', 'drone']],
  ['garmisch-innsbruck', 'talent2', 'garmisch-partenkirchen', ['cab', 'chase']],
  ['albula', 'rhb_allegra', 'chur', ['cab', 'chase']],
  ['kobenhavn-odense', 'dsb_ic3', 'k-benhavn-h', ['chase']]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let n = 0; const log = [];
  const fs = require('fs'); const file = (k, route, cam) => `${LABEL}_${String(k).padStart(2, '0')}_${route}_${cam}.png`;
  for (const [route, train, from, cams] of SC) {
    if (cams.every((cam, i) => fs.existsSync(path.join(OUT, file(n + i + 1, route, cam))))) { n += cams.length; console.log('al aanwezig', route); continue; } // hervatbaar
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
    try { await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 }); } catch (e) { log.push({ route, error: 'start mislukt' }); await ctx.close(); n += cams.length; continue; }
    await p.waitForTimeout(4000); await p.evaluate(() => Promise.all([...(window.__game.stationViews?.values() || [])].map(v => v.assetsReady)));
    for (const cam of cams) { n++; await p.evaluate(c => window.__game.setCam(c), cam); await p.waitForTimeout(5000); const f = file(n, route, cam);
      let ok = false; for (let t = 0; t < 2 && !ok; t++) { try { await p.screenshot({ path: path.join(OUT, f), timeout: 240000 }); ok = true; } catch (e) { console.log('opname mislukt', f, e.message.split('\n')[0]); } }
      log.push(ok ? { n, route, train, cam, file: f } : { n, route, train, cam, error: 'screenshot time-out' }); }
    if (errs.length) log.push({ route, errors: errs.slice(0, 3) }); await ctx.close(); console.log('klaar', route);
  }
  fs.writeFileSync(path.join(OUT, LABEL + '_log.json'), JSON.stringify(log, null, 1)); await b.close();
})();
