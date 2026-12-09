// E2E (9.0): nieuwe routes starten in de echte game (machinistmodus, standaardtrein), rijden ~20 s, geen JS-fouten, landgebruik geladen; één screenshot per route.
// Gebruik: node routes90.cjs <uitvoermap> route1,route2,...
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes, ids = (process.argv[3] || 'koeln-dortmund').split(','); const res = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const id of ids) { const ctx = await b.newContext({ viewport: { width: 800, height: 450 } }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, tutorialSeen: true })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const t0 = Date.now(); let r = { id };
    try { await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
      await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: IDX.find(x => x.id === id).start[0].id, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); r.loadS = Math.round((Date.now() - t0) / 1000);
      await p.evaluate(() => { const g = window.__game; const pl = g.driver?.phys || g.playerTrain?.phys; if (g.timeScale !== undefined) g.timeScale = 4; });
      await p.waitForTimeout(20000);
      Object.assign(r, await p.evaluate(() => { const g = window.__game, i = g.r.info(); const tr = g.focusTrain && g.focusTrain(); return { report: !!document.querySelector('.modal:not([hidden]), #report:not([hidden])')?.textContent.includes('Rijrapport'), sFront: tr ? Math.round(tr.sFront) : null, train: tr?.type || tr?.spec?.id || null, km: g.route ? +(g.route.L / 1000).toFixed(1) : null, stations: g.infra?.stations?.length, lc: g.world?.lcInfo?.tiles || 0, chunks: g.world?.chunks?.size, calls: i.render.calls, simTrains: g.traffic?.trains?.length }; }));
      await p.screenshot({ path: path.join(OUT, `route_${id}.png`), timeout: 240000 }).catch(() => errs.push('shot'));
    } catch (e) { r.fail = e.message.slice(0, 200); }
    r.errors = errs; r.pass = !r.fail && !errs.length && !r.report && r.stations > 1 && r.lc > 0; res.push(r); console.log(JSON.stringify(r)); await ctx.close(); }
  fs.writeFileSync(path.join(OUT, 'routes90.json'), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.every(r => r.pass) ? 0 : 1);
})();
