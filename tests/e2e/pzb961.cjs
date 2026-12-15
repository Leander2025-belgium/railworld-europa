// 9.6.1 reproductie/regressie: een "speler" die exact de HUD volgt (toegestane snelheid, seinen, haltes) en Wachsam tijdig bedient,
// rijdt een Duitse route in moeilijkheid 'realistic'. Elke beveiligingsingreep wordt gelogd met HUD-limiet en PZB-toestand.
// Verwachting 9.6.1: 0 PZB-noodremmingen; de HUD-limiet is nooit hoger dan de PZB-bewakingssnelheid.
// Gebruik: NODE_PATH=... node tests/e2e/pzb961.cjs <uitmap> [route] [trein] [van] [minuten speltijd]
const { chromium } = require('playwright'); const { serve, BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', ROUTE = process.argv[3] || 'berlin-hannover', TRAIN = process.argv[4] || 'ice3', FROM = process.argv[5] || null, MIN = +(process.argv[6] || 20);
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true, hud: 'extended', difficulty: 'realistic' })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: ROUTE, trainId: TRAIN, from: FROM, dir: 1, time: 8 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'realistic', traffic: true, events: false });
  await p.waitForFunction(() => window.__game?.running && window.__game.hud, null, { timeout: 900000, polling: 1000 });
  await p.evaluate(() => {
    const g = window.__game, sim = g.playerTrain; sim.autopilot = true; sim.autoDoors = true; g.timeScale = 10; g.__log = []; g.__viol = []; g.__maxDiff = 0;
    const P = g.protection.pzb, orig = g.modeStep;
    // controle per beeldframe (zo ziet de speler de HUD): HUD-limiet ≤ actuele PZB-bewakingssnelheid
    const origF = g.modeFrame; g.modeFrame = (dt) => { const r = origF(dt); g.__chkF(); return r; };
    g.__chkF = () => { const H = g.hud; if (!H) return; const pl = typeof P.limit === 'function' ? P.limit() : Infinity; const hudLim = H.limit;
      if (g.atpSys === 'PZB' && Number.isFinite(pl) && hudLim > pl + 0.5) { g.__maxDiff = Math.max(g.__maxDiff, hudLim - pl); if (g.__viol.length < 20) g.__viol.push({ t: Math.round(g.time), s: Math.round(sim.sFront), hud: Math.round(hudLim), pzb: Math.round(pl), v: Math.round(H.v), restr: !!P.restrictive }); } };
    g.modeStep = (h) => {
      if (P.waitAck) g.driverAction('pzbWachsam');
      orig(h);
      const pl = typeof P.limit === 'function' ? P.limit() : Infinity, hudLim = g.hud ? g.hud.limit : 0;
      if (P.emergency && !g.__tripSeen) { g.__tripSeen = true; g.__log.push({ t: Math.round(g.time), s: Math.round(sim.sFront), reason: P.reason, hudLimit: Math.round(hudLim), v: Math.round(Math.abs(sim.phys.v) * 3.6), pzbLimit: Math.round(pl), restrictive: !!P.restrictive, m1000: !!P.m1000, m500: !!P.m500, lamps: P.lamps() }); }
      if (!P.emergency) g.__tripSeen = false;
      // bot herstelt na een noodremming zoals een speler: stilstand → Frei
      if (P.emergency && Math.abs(sim.phys.v) < 0.05) g.driverAction('pzbFrei');
    };
  });
  const t0 = await p.evaluate(() => window.__game.time);
  await p.waitForFunction(([t0, m]) => window.__game.time > t0 + m * 60 || window.__game.__log.length >= 6, [t0, MIN], { timeout: 3000000, polling: 2000 }).catch(() => {});
  const r = await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; return { gameMin: 0, km: +(sim.sFront / 1000).toFixed(1), trips: g.__log, hudAbovePzb: g.__viol, maxDiff: Math.round(g.__maxDiff), events: g.report.events.slice(-20), stops: g.report.stops?.length }; });
  r.gameMin = Math.round((await p.evaluate(() => window.__game.time) - t0) / 60);
  await shot(p, path.join(OUT, `pzb_${ROUTE}_${TRAIN}.png`));
  r.errors = errs; r.route = ROUTE; r.train = TRAIN; fs.writeFileSync(path.join(OUT, `pzb_${ROUTE}_${TRAIN}.json`), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1).slice(0, 3000));
  await b.close();
})();
