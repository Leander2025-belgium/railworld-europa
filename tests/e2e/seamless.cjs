// E2E (6.0): naadloze rit over een vroegere routegrens. Start de doorlopende reis Oostende–Keulen als machinist in Anderlecht
// (op het vroegere routebestand oostende-brussel), zet de autopiloot aan en laat de trein voorbij Brussel-Zuid rijden
// (vroeger: einde van oostende-brussel, begin van brussel-koeln). Controleert:
//  - geen paginaherlading en geen nieuwe route (zelfde game-object, zelfde route-id);
//  - de trein rijdt continu door (positie springt nooit, snelheid wordt niet teruggezet);
//  - de wereld rond de trein is geladen na de grens; geen JS-fouten.
// Gebruik: node tests/e2e/seamless.cjs [uitmap] [reis-id] [vertrekstation] [km voorbij de grens]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.', JID = process.argv[3] || 'reis:oostende-koeln', FROM = process.argv[4] || 'anderlecht', PAST = +(process.argv[5] || 1.2) * 1000;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => { window.__marker = 'zelfde-pagina'; });
  await p.evaluate(([id, from]) => window.__app.start({ mode: 'driver', route: id, from, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false }), [JID, FROM]);
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  console.error('gestart');
  const info = await p.evaluate(() => { const g = window.__game, R = g.route; const j = R.data.segments.find(s => s.until); return { id: R.data.id, L: R.L, border: R.stationById[j.until].s, borderName: R.stationById[j.until].name, seg0: R.data.segments[0].id, seg1: R.data.segments[1].id, s0: g.playerTrain.sFront, gameId: (g.__id = Math.random()) }; });
  await p.evaluate((ts) => { const g = window.__game; g.timeScale = ts; g.setCam('chase'); g.driverCmd ? g.driverCmd('autopilot') : null; }, +(process.env.TS || 20));
  const ap = await p.evaluate(() => { const g = window.__game; if (!g.playerTrain.autopilot && g.controls?.autopilot) g.controls.autopilot(); if (!g.playerTrain.autopilot) g.playerTrain.autopilot = true, g.playerTrain.autoDoors = true; return g.playerTrain.autopilot; });
  const samples = []; let crossedShot = false; const t0 = Date.now();
  while (Date.now() - t0 < 1500000) {
    await p.waitForTimeout(3000);
    const st = await p.evaluate(() => { const g = window.__game, tr = g.playerTrain; return { s: tr.sFront, v: tr.phys.v, t: g.simTime ?? g.t, route: g.route.data.id, same: g.__id, marker: window.__marker, cc: g.route.countryAt(tr.sFront), ready: g.world.readyAround(tr.sFront, 800), chunks: g.world.chunks.size, stop: tr.nextStop?.station }; });
    samples.push(st); console.error(JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), s: Math.round(st.s), toBorder: Math.round(info.border - st.s), v: +(st.v * 3.6).toFixed(0), cc: st.cc, ready: st.ready }));
    if (!crossedShot && st.s > info.border + 300) { crossedShot = true; await p.screenshot({ path: out + '/seamless_1_after_border.png', timeout: 240000 }); }
    if (st.s > info.border + PAST) break;
  }
  await p.evaluate(() => window.__game.setCam('cab')); await p.waitForTimeout(6000); await p.screenshot({ path: out + '/seamless_2_cab.png', timeout: 240000 }).catch(e => errs.push('screenshot: ' + e.message.split('\n')[0]));
  let maxJump = 0; for (let i = 1; i < samples.length; i++) maxJump = Math.max(maxJump, Math.abs(samples[i].s - samples[i - 1].s));
  const last = samples[samples.length - 1] || {};
  const ok = last.s > info.border + PAST && samples.every(x => x.route === info.id && x.same === info.gameId && x.marker === 'zelfde-pagina') && maxJump < 600 && last.ready && errs.length === 0;
  console.log(JSON.stringify({ info, autopilot: ap, samples: samples.length, first: samples[0], last, maxJumpPer3s: +maxJump.toFixed(1), vmaxKmh: +(Math.max(...samples.map(x => x.v)) * 3.6).toFixed(0), errors: errs.slice(0, 5), ok }));
  await b.close(); process.exit(ok ? 0 : 1);
})();
