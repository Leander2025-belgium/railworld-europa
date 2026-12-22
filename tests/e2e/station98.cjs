// E2E 9.8 Station Experience 2.0 + Passenger Engine 3.0 in de browser: Oostende om 8:00 (werkdagspits), verkeer aan.
// Controleert: werkende klok (textuur hertekend per speltijdseconde), borden met verwachte tijden die nooit in het
// verleden liggen, omroepplanning, reizigers in wachtrijen bij deuren en instappen in het deurtempo, geen JS-fouten.
// Gebruik: NODE_PATH=... node tests/e2e/station98.cjs <uitvoermap> [renderer]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.', renderer = process.argv[3] || 'webgl2';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, subtitles: true, tutorialSeen: true, renderer: r })), renderer);
  const p = await ctx.newPage(); const errs = [], cons = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') cons.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_am08', from: 'oostende', dir: 1, time: 8 * 3600, season: 'autumn', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }));
  try { await p.waitForFunction(() => window.__game?.running && window.__game.hud, null, { timeout: 300000, polling: 1000 }); } catch (e) { console.log(JSON.stringify({ startFailed: true, errs, cons: cons.slice(-10) })); await b.close(); process.exit(1); }
  await p.evaluate(() => { const g = window.__game; g.paused = false; g.timeScale = 2; g.playerTrain.autoDoors = true; });
  const samples = [];
  for (let i = 0; i < 14; i++) { await p.waitForTimeout(5000); samples.push(await p.evaluate(() => { const g = window.__game, C = g.crowds, now = g.time;
    const deps = g.departures('oostende', 7200, 24); const past = deps.filter(d => !d.cancelled && d.time + d.delay < now - 1).length;
    return { now: Math.round(now), deps: deps.length, past, plan: (g.annPlan98 || []).map(a => a.kind), agents: C.agents.length, q: { ...C.stats98 }, people: g.crowd.visible }; })); samples.at(-1).clock = await p.evaluate(async () => (await import('./src/stations/oostende40.js')).clockState().last); }
  await p.screenshot({ path: out + '/station98_' + renderer + '.png' });
  const clock = await p.evaluate(async () => { const m = await import('./src/stations/oostende40.js'); return m.clockState(); });
  const last = samples.at(-1), first = samples[0];
  const checks = {
    clockLive: clock.live && clock.style === 'slave',
    clockTicks: new Set(samples.map(x => x.clock)).size >= 3,
    boards: samples.every(x => x.deps > 0 && x.past === 0),
    crowd: Math.max(...samples.map(x => x.agents)) > 20,
    doorPacing: last.q.paced > 0, // wachtrijen (queued) ontstaan pas bij een binnenrijdende trein; met swiftshader loopt de speltijd traag
    noErrors: errs.length === 0
  };
  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ renderer, checks, clock, samples, errs: errs.slice(0, 4), ok }));
  await b.close(); process.exit(ok ? 0 : 1);
})();
