// E2E 9.7.1: natuurlijke overgang. De autopiloot rijdt de ICE Köln→München de laatste 3 km Frankfurt (Main) Hbf binnen; na de halte
// (deuren, in-/uitstappen) gaat dezelfde trein automatisch over op het volgende deel (Frankfurt–Nürnberg–München), zonder hoofdmenu.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1000, height: 600 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, trainId: 'ice3', time: 9 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false }));
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 });
  const r0 = await p.evaluate(() => { const g = window.__game, s = g.playerTrain, n = s.run.stops.length; const last = s.run.stops[n - 1]; const tr = s.assign[last.station] || g.infra.stationById[last.station].tracks[0];
    // naar 3 km voor Frankfurt: alle eerdere haltes bediend, autopiloot
    for (let i = 0; i < n - 1; i++) s.served.add(i); s.stopIdx = n - 1; s.state = 'run'; s.doors = 0; s.doorTarget = 0; s.sFront = last.s - 3000; s.phys.v = 0; s.autopilot = true; s.autoDoors = true; g.timeScale = 8;
    return { last: last.name, s: s.sFront, stopS: last.s, n }; });
  let res = null; const t0 = Date.now();
  while (Date.now() - t0 < 480000) { await p.waitForTimeout(3000); res = await p.evaluate(() => { const g = window.__game; const s = g?.playerTrain; return { route: g?.route?.data?.id, legIdx: g?.through?.legIdx, s: s ? Math.round(s.sFront) : null, v: s ? +(s.phys.v * 3.6).toFixed(1) : null, state: s?.state, doors: s?.doors, stopIdx: s?.stopIdx, time: g?.time }; }); if (res.legIdx === 1) break; }
  await p.waitForTimeout(3000); await p.screenshot({ path: out + '/cjdrive.png' });
  const fin = await p.evaluate(() => ({ route: window.__game.route.data.id.slice(0, 40), train: window.__game.playerTrain?.id, dest: window.__game.playerTrain?.run.dest, menu: !document.getElementById('menu')?.hidden, report: window.__game.report?.stops?.map(x => x.name) }));
  const ok = res?.legIdx === 1 && fin.train === 'ICE 119' ? true : res?.legIdx === 1 && !!fin.train; const ok2 = ok && /M(ü|u)nchen/.test(fin.dest || '') && !fin.menu && errs.length === 0; console.log(JSON.stringify({ r0, res, fin, errs: errs.slice(0, 5), secs: Math.round((Date.now() - t0) / 1000), ok: ok2 })); await b.close(); process.exit(ok2 ? 0 : 1);
})();
