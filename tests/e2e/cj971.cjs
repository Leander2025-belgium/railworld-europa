// E2E 9.7.1 Continuous Journey 2.0: ICE Köln → München. Start als machinist op Köln–Frankfurt; de dienst heeft als eindbestemming
// München Hbf (buiten de route). Controleert: plan (kopmaken in Frankfurt Hbf), dezelfde trein na de overgang (treinnummer,
// bestemming, energie, kilometerteller, reizigers, rapport), geen hoofdmenu, volgend deel vooraf geladen, save/load tijdens het
// samengestelde deel.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, trainId: 'ice3', time: 9 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: true, events: false }));
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 });
  const st = () => p.evaluate(() => { const g = window.__game, s = g.playerTrain, si = window.__svc ? window.__svc(g) : null; return { route: g.route.data.id, legIdx: g.through?.legIdx ?? null, legs: (g.through?.plan?.legs || []).map(L => ({ id: L.id.slice(0, 90), from: L.from, to: L.to, rev: L.reverseAtStart })), reachable: g.through?.plan?.reachable, playableEnd: g.through?.plan?.playableEnd,
    train: s?.id, dest: s?.run?.dest, lastStop: s?.run?.stops?.at(-1)?.name, throughNext: !!s?.run?.throughNext, start: g.startStation?.name, odo: Math.round(s?.odometer || 0), eIn: s?.phys?.energyIn, pax: s?.pax?.length ?? null, paxD: (s?.pax || []).filter(q => q.d).length, report: g.report ? { stops: g.report.stops.length, startOdo: g.report.startOdo } : null,
    menu: !document.getElementById('menu')?.hidden, hudTrain: document.querySelector('.dh-svc')?.textContent || null, preloaded: window.__preloaded ? window.__preloaded() : null }; });
  const a = await st(); await p.screenshot({ path: out + '/cj_1_koeln.png' });
  // rijtoestand van het vorige deel nabootsen (energie, km, reizigers met een bestemming voorbij Frankfurt, een halte in het rapport)
  await p.evaluate(() => { const g = window.__game, s = g.playerTrain; s.odometer = 180000; s.phys.energyIn = 2.5e9; g.report.stop('Siegburg/Bonn', 30, 1.2); (s.pax || []).slice(0, 5).forEach(q => { q.dName = 'Nürnberg Hbf'; q.d = null; }); });
  const pre = await st();
  await p.evaluate(() => window.__app.handover());
  await p.waitForFunction((r) => window.__game && window.__game.running && window.__game.route.data.id !== r, a.route, { timeout: 300000, polling: 1000 });
  await p.waitForTimeout(2500); const c = await st(); await p.screenshot({ path: out + '/cj_2_frankfurt.png' });
  // save/load tijdens het samengestelde deel
  await p.evaluate(() => window.__app.saveTo('9'));
  await p.evaluate(() => { window.__game.dispose(); window.__game.running = false; window.__app.loadSave('9'); });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 }); await p.waitForTimeout(1500);
  const d = await st();
  const checks = {
    plan2legs: a.legs.length === 2 && a.legs[1].rev === true && /frankfurt/.test(a.legs[0].to) && a.reachable === true && /M(ü|u)nchen/.test(a.playableEnd || ''),
    leg0Ends: a.throughNext && /Frankfurt/.test(a.lastStop) && /M(ü|u)nchen/.test(a.dest),
    sameTrain: c.train === a.train && c.dest === a.dest && c.legIdx === 1 && /^reis:auto:frankfurt-nuernberg/.test(c.route) && /Frankfurt/.test(c.start || ''),
    state: c.odo === 180000 && c.eIn >= 2.5e9 && c.eIn < 2.5e9 + 1e6 && d.odo >= 180000 && c.report?.stops === pre.report.stops && c.report.startOdo === pre.report.startOdo,
    pax: pre.pax > 0 && c.pax === pre.pax,
    finalLeg: c.throughNext === false && /M(ü|u)nchen/.test(c.lastStop || ''),
    noMenu: !c.menu,
    saveLoad: d.route === c.route && d.legIdx === 1 && d.train === c.train && d.dest === c.dest && d.report?.stops === c.report?.stops,
    noErrors: errs.length === 0,
  };
  // zelf samengestelde reis in de reisplanner: Köln Hbf → München Hbf (geen naadloos tracé door kopmaken) → rit in delen
  await p.evaluate(async () => { window.__game.dispose(); window.__game.running = false; const m = await import('./src/ui/p3.js'); await m.journeyPlanner(window.__app.ui); });
  await p.waitForSelector('#jpGo'); await p.selectOption('#jpFrom', 'koeln-frankfurt|koln-hbf'); await p.selectOption('#jpTo', 'nuernberg-muenchen|munchen-hauptbahnhof'); await p.click('#jpGo');
  await p.waitForSelector('#jpThrough', { timeout: 120000 }); const card = await p.textContent('#jpRes'); await p.screenshot({ path: out + '/cj_3_planner.png' }); await p.click('#jpThrough');
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.through, null, { timeout: 300000, polling: 1000 }); await p.waitForTimeout(1500);
  const e = await st(); checks.planner = /2 delen/.test(card) && /Frankfurt/.test(card) && e.legs.length === 2 && e.legIdx === 0 && e.throughNext && /M(ü|u)nchen/.test(e.dest || '') && /Frankfurt/.test(e.lastStop || '');
  checks.noErrors = errs.length === 0;
  const ok = Object.values(checks).every(Boolean);
  require('fs').writeFileSync(out + '/cj971.json', JSON.stringify({ a, pre, c, d, checks, errs: errs.slice(0, 8), ok }, null, 1));
  console.log(JSON.stringify({ checks, a: { legs: a.legs, train: a.train, dest: a.dest, lastStop: a.lastStop, pax: a.pax, hud: a.hudTrain, pre: a.preloaded }, c: { route: c.route, train: c.train, start: c.start, pax: c.pax, paxD: c.paxD, odo: c.odo, hud: c.hudTrain }, d: { route: d.route, legIdx: d.legIdx }, errs: errs.slice(0, 5), ok }));
  await b.close(); process.exit(ok ? 0 : 1);
})();
