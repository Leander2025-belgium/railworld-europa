// E2E 9.7.1: PZB-uitleg met LIVE waarden. Restrictieve bewaking na 1000 Hz (45 km/h) en na 500 Hz (25 km/h, daarna 45 km/h):
// de Beginner-uitleg, de toegestane snelheid in de HUD en de herstelstappen na een dwangremming tonen dezelfde waarden als de
// PZB-toestand (Zugart, frequentie, resterende afstand). Vroeger stond er altijd '45 km/h', ook als 500 Hz 25 km/h oplegde.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, tutorialSeen: true, hud: 'extended' })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'berlin-hannover', trainId: 'ice3', from: 'berlin-hauptbahnhof', dir: 1, time: 8 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false }));
  await p.waitForFunction(() => window.__game?.running && window.__game.hud, null, { timeout: 300000, polling: 1000 });
  const read = () => p.evaluate(() => { const g = window.__game, P = g.protection.pzb; return { hint: document.querySelector('.dh-hint')?.hidden ? null : document.querySelector('.dh-hint')?.textContent, limit: Math.round(g.hud?.limit ?? -1), pzb: Math.round(P.limit()), zone: P.limitInfo().zone, za: P.zugart, diag: [...document.querySelectorAll('.dh-diag li')].map(li => li.textContent), td: g.tripDiag ? { open: g.tripDiag.open, sys: g.tripDiag.sys } : null, hd: (g.hud?.diag?.steps || []).map(x => x.code), em: !!g.playerTrain.phys.ctl.emergency, pe: P.emergency, paused: g.paused, t: g.time, ts: g.timeScale }; });
  await p.waitForTimeout(4000);
  // 1) restrictief na 1000 Hz: 300 m na de magneet
  await p.evaluate(() => { const g = window.__game, P = g.protection.pzb; g.paused = false; P.m1000 = { t: 30, dist: 300 }; P.m500 = null; P.restrictive = true; });
  await p.waitForTimeout(2500); const r1 = await read(); await p.screenshot({ path: out + '/pzb971_1000.png' });
  // 2) restrictief na 500 Hz: 100 m na de 500 Hz-magneet, 1000 Hz-bewaking nog 600 m
  await p.evaluate(() => { const P = window.__game.protection.pzb; P.m1000 = { t: 60, dist: 650 }; P.m500 = { dist: 100 }; P.restrictive = true; });
  await p.waitForTimeout(2500); const r2 = await read(); await p.screenshot({ path: out + '/pzb971_500.png' });
  // 3) dwangremming in restrictieve 500 Hz-bewaking: herstelstappen met dezelfde live waarden
  await p.evaluate(() => { const g = window.__game, P = g.protection.pzb; P.trip('test', 'pzb.tripOver', { v: 40, lim: 25 }); });
  await p.waitForTimeout(3000); const r3 = await read(); await p.screenshot({ path: out + '/pzb971_diag.png' });
  const checks = {
    r1000: /1000 Hz/.test(r1.hint || '') && /45 km\/h/.test(r1.hint) && /Zugart O/.test(r1.hint) && /nog 950 m/.test(r1.hint) && r1.limit === 45 && r1.pzb === 45,
    r500: /500 Hz/.test(r2.hint || '') && /25 km\/h/.test(r2.hint) && /nog 150 m/.test(r2.hint) && /daarna 45 km\/h/.test(r2.hint) && r2.limit === 25 && r2.pzb === 25,
    noStale45: !/Max\. 45 km\/h/.test(r2.hint || ''),
    diagLive: r3.diag.some(x => /500 Hz/.test(x) && /25 km\/h/.test(x)),
    noErrors: errs.length === 0,
  };
  const ok = Object.values(checks).every(Boolean); console.log(JSON.stringify({ checks, r1, r2, r3, errs: errs.slice(0, 4), ok })); await b.close(); process.exit(ok ? 0 : 1);
})();
